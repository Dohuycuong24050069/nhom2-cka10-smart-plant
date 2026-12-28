import queue
import threading
import time
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

import cv2
import numpy as np

from database import (
    get_alert_notifications,
    insert_alert_notification,
    list_push_devices,
    update_incident_alert_status,
)


class AlertEscalationManager:
    """
    Bo quan ly kich ban gui Push Notification leo thang cho App Mobile & Frontend:
    - Do tre xac nhan (5-10s, mac dinh 8s) chong bao gia do bong cay / vat bay qua.
    - Lan 1 (0 phut): Phat hien tuc thi -> Canh bao thuong + Anh chup nhanh.
    - Lan 2 (+5 phut): Nhac nho lan dau -> Can chu y.
    - Lan 3 (+15 phut tu Lan 2 = 20 phut): Canh bao leo thang -> Khan cap (rung manh, am bao lon).
    - Cac lan tiep theo (moi 30 phut): Duy tri giam sat den khi het hoac bam Da xu ly.
    - Cooldown (2-3 phut, mac dinh 150s): Roi khung hinh 10-20s quay lai gop vao su kien cu, chi reset khi trong >= 150s.
    - Acknowledge / Snooze: Tam dung nhac 15-30 phut hoac ket thuc su kien ngay.
    """

    def __init__(self, captures_dir: Path) -> None:
        self._lock = threading.Lock()
        self._captures_dir = captures_dir
        self._captures_dir.mkdir(parents=True, exist_ok=True)

        self._config: Dict[str, Any] = {
            "enabled": True,
            "zone_name": "Vườn Cây Ớt - Khu A",
            "camera_name": "Camera 01",
            "confirm_delay_sec": 8,       # 5-10s xac nhan lien tuc tranh bao gia
            "level2_delay_sec": 180,      # 3 phut sau Lan 1
            "level3_delay_sec": 120,      # 2 phut sau Lan 2 (tong 5 phut)
            "repeat_interval_sec": 600,   # 10 phut/lan cho Lan 4+
            "clear_reset_sec": 150,       # 2.5 phut (120-180s) trong hoan toan moi reset su kien
            "default_ack_snooze_min": 3,  # Tam dung 3 phut khi bam Da tiep nhan
            "security_phone": "0900000000",
        }

        # Trang thai may trang thai
        self._state: str = "IDLE"  # "IDLE" | "CONFIRMING" | "ACTIVE"
        self._pending_since: float = 0.0
        self._pending_last_seen: float = 0.0
        self._incident_id: str = ""
        self._incident_started_at: float = 0.0
        self._last_seen_at: float = 0.0
        self._last_alert_at: float = 0.0
        self._alert_level: int = 0
        self._snoozed_until: float = 0.0
        self._current_label: str = ""
        self._current_snapshot_url: str = ""
        self._latest_frame: Optional[np.ndarray] = None
        self._latest_notification: Optional[Dict[str, Any]] = None
        self._subscribers: List[queue.Queue] = []

        self._ticker = threading.Thread(target=self._tick_loop, daemon=True)
        self._ticker.start()

    def get_config(self) -> Dict[str, Any]:
        with self._lock:
            return dict(self._config)

    def update_config(self, updates: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock:
            if "enabled" in updates and updates["enabled"] is not None:
                self._config["enabled"] = bool(updates["enabled"])
            if "zone_name" in updates and updates["zone_name"]:
                self._config["zone_name"] = str(updates["zone_name"]).strip()
            if "camera_name" in updates and updates["camera_name"]:
                self._config["camera_name"] = str(updates["camera_name"]).strip()
            if "confirm_delay_sec" in updates and updates["confirm_delay_sec"] is not None:
                self._config["confirm_delay_sec"] = max(1, min(60, int(updates["confirm_delay_sec"])))
            if "level2_delay_sec" in updates and updates["level2_delay_sec"] is not None:
                self._config["level2_delay_sec"] = max(10, min(3600, int(updates["level2_delay_sec"])))
            if "level3_delay_sec" in updates and updates["level3_delay_sec"] is not None:
                self._config["level3_delay_sec"] = max(10, min(7200, int(updates["level3_delay_sec"])))
            if "repeat_interval_sec" in updates and updates["repeat_interval_sec"] is not None:
                self._config["repeat_interval_sec"] = max(10, min(14400, int(updates["repeat_interval_sec"])))
            if "clear_reset_sec" in updates and updates["clear_reset_sec"] is not None:
                self._config["clear_reset_sec"] = max(30, min(600, int(updates["clear_reset_sec"])))
            if "default_ack_snooze_min" in updates and updates["default_ack_snooze_min"] is not None:
                self._config["default_ack_snooze_min"] = max(1, min(120, int(updates["default_ack_snooze_min"])))
            if "security_phone" in updates and updates["security_phone"] is not None:
                self._config["security_phone"] = str(updates["security_phone"]).strip()
            return dict(self._config)

    def subscribe(self) -> queue.Queue:
        q: queue.Queue = queue.Queue(maxsize=50)
        with self._lock:
            self._subscribers.append(q)
        return q

    def unsubscribe(self, q: queue.Queue) -> None:
        with self._lock:
            if q in self._subscribers:
                self._subscribers.remove(q)

    def _broadcast(self, payload: Dict[str, Any]) -> None:
        with self._lock:
            subs = list(self._subscribers)
        for q in subs:
            try:
                q.put_nowait(payload)
            except queue.Full:
                try:
                    q.get_nowait()
                    q.put_nowait(payload)
                except Exception:
                    pass

    def _save_snapshot(self, frame: Optional[np.ndarray]) -> str:
        img = frame
        if img is None:
            return self._current_snapshot_url
        fname = f"alert_{datetime.now().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:4]}.jpg"
        fpath = self._captures_dir / fname
        try:
            cv2.imwrite(str(fpath), img)
            return f"/captures/{fname}"
        except Exception:
            return self._current_snapshot_url

    def _build_notification(self, level: int, now_ts: float, snapshot_url: str, elapsed_sec: float) -> Dict[str, Any]:
        cfg = self._config
        zone = cfg["zone_name"]
        cam = cfg["camera_name"]
        dt = datetime.fromtimestamp(now_ts)
        hhmm = dt.strftime("%H:%M")
        created_str = dt.strftime("%Y-%m-%d %H:%M:%S")
        elapsed_min = max(0, int(round(elapsed_sec / 60.0)))

        cam_label = cam if cam.lower().startswith("camera") else f"Camera {cam}"

        if level == 1:
            severity = "normal"
            sound = "default"
            vibration = "normal"
            priority = "high"
            title = f"⚠️ Phát hiện động vật tại {zone}"
            body = f"{cam_label} vừa ghi nhận có động vật xuất hiện lúc {hhmm}. Chạm để xem trực tiếp."
            actions = [
                {"id": "view_camera", "label": "Xem Camera"},
                {"id": "resolved", "label": "Đã xử lý"},
            ]
        elif level == 2:
            severity = "attention"
            sound = "default"
            vibration = "medium"
            priority = "high"
            mins_txt = max(3, elapsed_min)
            title = f"🕒 Nhắc lại: Động vật vẫn ở {zone}"
            body = f"Đã {mins_txt} phút trôi qua nhưng động vật vẫn chưa rời khỏi khu vực {zone}. Vui lòng kiểm tra."
            actions = [
                {"id": "view_camera", "label": "Xem Camera"},
                {"id": "snooze_5m", "label": "Tắt nhắc 5p"},
                {"id": "snooze_10m", "label": "Tắt nhắc 10p"},
            ]
        else:
            severity = "critical"
            sound = "alarm"
            vibration = "heavy"
            priority = "max"
            mins_txt = max(5, elapsed_min)
            title = f"🚨 CẢNH BÁO: Động vật ở {zone} quá {mins_txt} phút!"
            body = f"Sự việc chưa được xử lý. Động vật vẫn đang hoạt động tại {zone}. Cần can thiệp ngay."
            actions = [
                {"id": "call_security", "label": "Gọi bảo vệ"},
                {"id": "resolved", "label": "Đã xử lý"},
            ]

        return {
            "event_type": "ANIMAL_PEST_ALERT",
            "notification_id": uuid.uuid4().hex[:12],
            "incident_id": self._incident_id,
            "level": level,
            "severity": severity,
            "sound": sound,
            "vibration": vibration,
            "priority": priority,
            "title": title,
            "body": body,
            "actions": actions,
            "zone_name": zone,
            "camera_name": cam,
            "label": self._current_label or "ladybug",
            "snapshot_url": snapshot_url,
            "security_phone": cfg["security_phone"],
            "elapsed_minutes": elapsed_min,
            "time_hhmm": hhmm,
            "created_at": created_str,
            "status": "SENT",
        }

    def _emit_alert_locked(self, level: int, now_ts: float, frame_for_snap: Optional[np.ndarray]) -> Dict[str, Any]:
        snap_url = self._save_snapshot(frame_for_snap if frame_for_snap is not None else self._latest_frame)
        self._current_snapshot_url = snap_url
        elapsed_sec = max(0.0, now_ts - self._incident_started_at)
        payload = self._build_notification(level, now_ts, snap_url, elapsed_sec)
        self._alert_level = level
        self._last_alert_at = now_ts
        self._latest_notification = payload
        return payload

    def observe(self, detected: bool, label: str = "", frame: Optional[np.ndarray] = None) -> None:
        now = time.time()
        to_emit: Optional[Dict[str, Any]] = None

        with self._lock:
            if frame is not None:
                self._latest_frame = frame.copy()
            if not self._config["enabled"]:
                return

            if detected:
                if label:
                    self._current_label = label

                if self._state == "IDLE":
                    self._state = "CONFIRMING"
                    self._pending_since = now
                    self._pending_last_seen = now
                elif self._state == "CONFIRMING":
                    self._pending_last_seen = now
                    if (now - self._pending_since) >= float(self._config["confirm_delay_sec"]):
                        # Da xac nhan lien tuc qua nguong 5-10s -> mo su kien & ban Lan 1
                        self._state = "ACTIVE"
                        self._incident_id = f"INC_{datetime.fromtimestamp(now).strftime('%Y%m%d_%H%M%S')}"
                        self._incident_started_at = now
                        self._last_seen_at = now
                        self._snoozed_until = 0.0
                        to_emit = self._emit_alert_locked(1, now, frame)
                elif self._state == "ACTIVE":
                    # Van dang co trong khung hinh hoac quay lai trong thoi gian Cooldown
                    self._last_seen_at = now
            else:
                if self._state == "CONFIRMING":
                    # Cho phep nhap nhay toi da 2 giay trong luc xac nhan; mat lau hon thi huy bo dem gia
                    if (now - self._pending_last_seen) > 2.0:
                        self._state = "IDLE"
                        self._pending_since = 0.0
                elif self._state == "ACTIVE":
                    # Chi reset su kien khi khu vuc trong hoan toan >= clear_reset_sec (2-3 phut)
                    if (now - self._last_seen_at) >= float(self._config["clear_reset_sec"]):
                        inc_id = self._incident_id
                        self._reset_incident_locked()
                        if inc_id:
                            threading.Thread(
                                target=update_incident_alert_status,
                                args=(inc_id, "AUTO_RESOLVED", "ZONE_CLEAR"),
                                daemon=True,
                            ).start()

        if to_emit is not None:
            self._persist_and_dispatch(to_emit)

    def _reset_incident_locked(self) -> None:
        self._state = "IDLE"
        self._pending_since = 0.0
        self._pending_last_seen = 0.0
        self._incident_id = ""
        self._incident_started_at = 0.0
        self._last_seen_at = 0.0
        self._last_alert_at = 0.0
        self._alert_level = 0
        self._snoozed_until = 0.0
        self._current_label = ""

    def _persist_and_dispatch(self, payload: Dict[str, Any]) -> None:
        db_id = insert_alert_notification(payload)
        if db_id:
            payload["id"] = db_id
        self._broadcast(payload)

    def _tick_loop(self) -> None:
        while True:
            time.sleep(1.0)
            now = time.time()
            to_emit: Optional[Dict[str, Any]] = None
            auto_resolved_id = ""

            with self._lock:
                if not self._config["enabled"] or self._state != "ACTIVE":
                    continue

                # 1. Kiem tra Cooldown reset neu khu vuc da trong >= 2-3 phut
                if (now - self._last_seen_at) >= float(self._config["clear_reset_sec"]):
                    auto_resolved_id = self._incident_id
                    self._reset_incident_locked()
                # 2. Kiem tra co dang duoc quan ly Snooze / Acknowledge khong
                elif now < self._snoozed_until:
                    continue
                else:
                    since_last_alert = now - self._last_alert_at
                    if self._alert_level == 1 and since_last_alert >= float(self._config["level2_delay_sec"]):
                        to_emit = self._emit_alert_locked(2, now, None)
                    elif self._alert_level == 2 and since_last_alert >= float(self._config["level3_delay_sec"]):
                        to_emit = self._emit_alert_locked(3, now, None)
                    elif self._alert_level >= 3 and since_last_alert >= float(self._config["repeat_interval_sec"]):
                        to_emit = self._emit_alert_locked(self._alert_level + 1, now, None)

            if auto_resolved_id:
                update_incident_alert_status(auto_resolved_id, "AUTO_RESOLVED", "ZONE_CLEAR")
            if to_emit is not None:
                self._persist_and_dispatch(to_emit)

    def acknowledge(self, action: str = "ack", snooze_minutes: Optional[int] = None) -> Dict[str, Any]:
        now = time.time()
        act = (action or "ack").strip().lower()

        with self._lock:
            inc_id = self._incident_id
            if act in ("resolved", "da_xu_ly", "ignore", "bo_qua", "dismiss"):
                self._reset_incident_locked()
                if inc_id:
                    threading.Thread(
                        target=update_incident_alert_status,
                        args=(inc_id, "RESOLVED", act),
                        daemon=True,
                    ).start()
                if self._latest_notification and self._latest_notification.get("incident_id") == inc_id:
                    self._latest_notification["status"] = "RESOLVED"
                return {
                    "ok": True,
                    "action": act,
                    "incident_id": inc_id,
                    "message": "Da xac nhan xu ly xong su kien va reset bo dem canh bao.",
                    "state": self._state_snapshot_locked(now),
                }

            if act in ("snooze_5m", "snooze5", "tat_nhac_5p"):
                mins = 5
            elif act in ("snooze_10m", "snooze10", "tat_nhac_10p"):
                mins = 10
            elif act in ("snooze_30m", "snooze30", "tat_nhac_30p"):
                mins = 30
            elif act in ("ack", "acknowledged", "da_tiep_nhan", "snooze"):
                mins = int(snooze_minutes) if snooze_minutes is not None else int(self._config["default_ack_snooze_min"])
                mins = max(1, min(120, mins))
            else:
                mins = int(snooze_minutes) if snooze_minutes is not None else int(self._config["default_ack_snooze_min"])

            if self._state == "ACTIVE":
                self._snoozed_until = now + mins * 60.0
                if inc_id:
                    threading.Thread(
                        target=update_incident_alert_status,
                        args=(inc_id, "SNOOZED", f"{act}:{mins}m"),
                        daemon=True,
                    ).start()
                if self._latest_notification and self._latest_notification.get("incident_id") == inc_id:
                    self._latest_notification["status"] = "SNOOZED"
                return {
                    "ok": True,
                    "action": act,
                    "snooze_minutes": mins,
                    "incident_id": inc_id,
                    "message": f"Da tam dung nhac lai trong {mins} phut de ban xu ly hien truong.",
                    "state": self._state_snapshot_locked(now),
                }

            return {
                "ok": True,
                "action": act,
                "incident_id": "",
                "message": "Hien khong co su kien canh bao nao dang kich hoat.",
                "state": self._state_snapshot_locked(now),
            }

    def simulate_level(self, level: int = 1, label: str = "ladybug", frame: Optional[np.ndarray] = None) -> Dict[str, Any]:
        now = time.time()
        lvl = max(1, min(10, int(level)))
        with self._lock:
            if not self._incident_id:
                self._incident_id = f"SIM_{datetime.fromtimestamp(now).strftime('%Y%m%d_%H%M%S')}"
            if lvl == 1:
                self._incident_started_at = now
            elif lvl == 2:
                self._incident_started_at = now - 180.0
            else:
                self._incident_started_at = now - 300.0
            self._state = "ACTIVE"
            self._last_seen_at = now
            self._snoozed_until = 0.0
            self._current_label = label or "ladybug"
            payload = self._emit_alert_locked(lvl, now, frame)
        self._persist_and_dispatch(payload)
        return payload

    def _state_snapshot_locked(self, now: float) -> Dict[str, Any]:
        confirm_progress = 0
        if self._state == "CONFIRMING":
            confirm_progress = int(max(0.0, now - self._pending_since))
        snooze_remaining = int(max(0.0, self._snoozed_until - now)) if self._snoozed_until > now else 0
        cooldown_remaining = 0
        if self._state == "ACTIVE" and (now - self._last_seen_at) > 2.0:
            cooldown_remaining = int(max(0.0, self._config["clear_reset_sec"] - (now - self._last_seen_at)))

        next_alert_in = None
        if self._state == "ACTIVE":
            if snooze_remaining > 0:
                next_alert_in = snooze_remaining
            elif self._alert_level == 1:
                next_alert_in = int(max(0.0, self._config["level2_delay_sec"] - (now - self._last_alert_at)))
            elif self._alert_level == 2:
                next_alert_in = int(max(0.0, self._config["level3_delay_sec"] - (now - self._last_alert_at)))
            elif self._alert_level >= 3:
                next_alert_in = int(max(0.0, self._config["repeat_interval_sec"] - (now - self._last_alert_at)))

        return {
            "state": self._state,
            "incident_id": self._incident_id,
            "alert_level": self._alert_level,
            "current_label": self._current_label,
            "confirm_elapsed_sec": confirm_progress,
            "confirm_delay_sec": self._config["confirm_delay_sec"],
            "elapsed_sec": int(max(0.0, now - self._incident_started_at)) if self._state == "ACTIVE" else 0,
            "snooze_remaining_sec": snooze_remaining,
            "cooldown_reset_remaining_sec": cooldown_remaining,
            "next_alert_in_sec": next_alert_in,
            "snapshot_url": self._current_snapshot_url,
            "latest_notification": dict(self._latest_notification) if self._latest_notification else None,
        }

    def get_state(self) -> Dict[str, Any]:
        now = time.time()
        with self._lock:
            snap = self._state_snapshot_locked(now)
            snap["config"] = dict(self._config)
        snap["registered_devices_count"] = len(list_push_devices())
        return snap

    @staticmethod
    def get_history(limit: int = 30) -> List[Dict[str, Any]]:
        return get_alert_notifications(limit)
