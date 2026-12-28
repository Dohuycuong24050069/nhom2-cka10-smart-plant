import threading
import time
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

import cv2
import numpy as np

from database import insert_ai_event, insert_irrigation_spray_log

MODELS_DIR = Path(__file__).parent / "models"
CAPTURES_DIR = Path(__file__).parent / "captures"
CAPTURES_DIR.mkdir(parents=True, exist_ok=True)
MODELS_DIR.mkdir(parents=True, exist_ok=True)

HEALTHY_LABELS = {"red chili", "green chilli", "lacayotkhoe"}
DISEASE_LABELS = {"laotbenh"}

AI_COLOR_LEGEND = [
    {
        "key": "healthy_leaf",
        "color": "#22c55e",
        "name": "Khung xanh lá",
        "description": "Lá cây ớt khỏe (lacayotkhoe)",
    },
    {
        "key": "red_chili",
        "color": "#f97316",
        "name": "Khung cam",
        "description": "Quả ớt đỏ chín (Red Chili)",
    },
    {
        "key": "green_chili",
        "color": "#06b6d4",
        "name": "Khung xanh ngọc",
        "description": "Quả ớt xanh (Green Chilli)",
    },
    {
        "key": "pest",
        "color": "#eab308",
        "name": "Khung vàng",
        "description": "Côn trùng / Sâu bọ gây hại (ladybug)",
    },
    {
        "key": "disease",
        "color": "#ef4444",
        "name": "Khung đỏ",
        "description": "Lá ớt bị bệnh (laotbenh)",
    },
]


def classify_label_category(lbl: str) -> str:
    norm = lbl.strip().lower()
    if norm in HEALTHY_LABELS:
        return "healthy"
    if norm in DISEASE_LABELS or "benh" in norm:
        return "disease"
    return "pest"


def is_pest_label(lbl: str) -> bool:
    return classify_label_category(lbl) != "healthy"


class AIEngine:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._cam_lock = threading.Lock()
        self._cap: Optional[cv2.VideoCapture] = None
        self._camera_enabled = True
        self._camera_source: Any = 0  # Fix cung Camera USB ngoai (DSHOW index 0)
        self._fail_reads = 0
        self._latest_annotated: Optional[np.ndarray] = None
        self._latest_jpeg: Optional[bytes] = None
        self._crop = "OT"  # Chi su dung Cay Ot (Capsicum)
        # Mac dinh TAT tu dong phun khi moi mo web de khong tu xit bat ngo trong phong Lab;
        # khi bat len, AI thay sau bo se CHI dung May Bom Phun Thuoc (PUMP2 / PUMP3), KHONG dung Bom Tuoi Nuoc (PUMP).
        self._auto_ai_action = False
        self._cmd_bus: Any = None
        self._alert_mgr: Any = None
        self._spray_stop_timer: Optional[threading.Timer] = None
        self._last_auto_spray_ts: float = 0.0
        self._pest_config: Dict[str, Any] = {
            "auto_spray_enabled": False,
            "spray_target": "AUTO_BY_CLASS",  # "AUTO_BY_CLASS" | "PUMP2" | "PUMP3" | "BOTH" | "BY_LEVEL"
            "spray_pwm": 220,                 # Toc do phun thuoc (80..255)
            "spray_duration_sec": 5,          # Phun N giay roi tu dong ngat
            "cooldown_sec": 15,               # Thoi gian nghi giua 2 lan tu phun
            "alarm_on_high_pest": True,       # Bat coi khi mat do sau benh >= 70%
        }
        self._model = None
        self._model_name = ""
        self._model_classes: Dict[int, str] = {}
        self._model_status = "Chua co file best.pt/best.onnx (che do mo phong)"
        self._last_detections: List[Dict[str, Any]] = []
        self._last_infer_ts: float = 0.0
        self._cached_healthy_dets: List[Dict[str, Any]] = []
        self._cached_healthy_ts: float = 0.0
        self._cached_pest_dets: List[Dict[str, Any]] = []
        self._cached_pest_ts: float = 0.0
        self._last_ai_result: Dict[str, Any] = {
            "label": "Binh thuong",
            "confidence": 0.0,
            "density_pct": 0.0,
            "severity_level": 0,
            "action_taken": "Giam sat",
            "timestamp": "",
        }
        self._last_frame: Optional[np.ndarray] = None
        self._load_model()
        # 1 luong nen duy nhat doc Camera USB (CAP_DSHOW) de khong bao gio bi de/tranh chap voi Camera laptop
        self._cam_thread = threading.Thread(target=self._camera_loop, daemon=True)
        self._cam_thread.start()

    def _load_model(self) -> None:
        model_files = sorted(
            list(MODELS_DIR.glob("*.pt")) + list(MODELS_DIR.glob("*.onnx")),
            key=lambda p: p.stat().st_mtime,
            reverse=True,
        )
        weight_file = model_files[0] if model_files else None
        if not weight_file:
            return
        try:
            from ultralytics import YOLO  # type: ignore

            self._model = YOLO(str(weight_file))
            self._model_name = weight_file.name
            raw_names = getattr(self._model, "names", {}) or {}
            self._model_classes = {int(k): str(v) for k, v in raw_names.items()}
            self._model_status = f"Da nap mo hinh YOLOv11: {weight_file.name}"
        except Exception as e:
            self._model_status = f"Loi nap YOLO ({weight_file.name}): {e}"

    def reload_model(self) -> Dict[str, Any]:
        with self._lock:
            self._load_model()
            return {
                "model_name": self._model_name,
                "model_status": self._model_status,
                "classes": dict(self._model_classes),
            }

    def bind_command_bus(self, cmd_bus: Any) -> None:
        with self._lock:
            self._cmd_bus = cmd_bus

    def bind_alert_manager(self, alert_mgr: Any) -> None:
        with self._lock:
            self._alert_mgr = alert_mgr

    def get_pest_config(self) -> Dict[str, Any]:
        with self._lock:
            return dict(self._pest_config)

    def update_pest_config(self, updates: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock:
            if "auto_spray_enabled" in updates and updates["auto_spray_enabled"] is not None:
                enabled = bool(updates["auto_spray_enabled"])
                self._pest_config["auto_spray_enabled"] = enabled
                self._auto_ai_action = enabled
            if "spray_target" in updates and updates["spray_target"] in (
                "AUTO_BY_CLASS",
                "PUMP2",
                "PUMP3",
                "BOTH",
                "BY_LEVEL",
            ):
                self._pest_config["spray_target"] = str(updates["spray_target"])
            if "spray_pwm" in updates and updates["spray_pwm"] is not None:
                self._pest_config["spray_pwm"] = max(80, min(255, int(updates["spray_pwm"])))
            if "spray_duration_sec" in updates and updates["spray_duration_sec"] is not None:
                self._pest_config["spray_duration_sec"] = max(1, min(60, int(updates["spray_duration_sec"])))
            if "cooldown_sec" in updates and updates["cooldown_sec"] is not None:
                self._pest_config["cooldown_sec"] = max(3, min(300, int(updates["cooldown_sec"])))
            if "alarm_on_high_pest" in updates and updates["alarm_on_high_pest"] is not None:
                self._pest_config["alarm_on_high_pest"] = bool(updates["alarm_on_high_pest"])
            cfg = dict(self._pest_config)

        # Neu nguoi dung vua TAT tu dong phun -> ngat ngay may bom phun thuoc neu dang phun do AI
        if not cfg["auto_spray_enabled"] and self._cmd_bus is not None:
            self._cancel_spray_timer()
            self._cmd_bus.send_command("PUMP2:0", source="AI_CONFIG")
            self._cmd_bus.send_command("PUMP3:0", source="AI_CONFIG")
        return cfg

    def _cancel_spray_timer(self) -> None:
        with self._lock:
            t = self._spray_stop_timer
            self._spray_stop_timer = None
        if t is not None:
            t.cancel()

    def _execute_pest_spray(self, cmd_target: Any, decision: Dict[str, Any], cfg: Dict[str, Any], source: str = "AI_PEST") -> None:
        if cmd_target is None or not decision.get("commands"):
            return
        self._cancel_spray_timer()
        for cmd in decision["commands"]:
            cmd_target.send_command(cmd, source=source)

        dur = max(1, int(cfg.get("spray_duration_sec", 5)))
        stop_buzzer = "BUZZER:1" in decision["commands"]

        def _auto_stop() -> None:
            try:
                cmd_target.send_command("PUMP2:0", source="AI_AUTO_STOP")
                cmd_target.send_command("PUMP3:0", source="AI_AUTO_STOP")
                if stop_buzzer:
                    cmd_target.send_command("BUZZER:0", source="AI_AUTO_STOP")
            except Exception:
                pass

        timer = threading.Timer(float(dur), _auto_stop)
        timer.daemon = True
        with self._lock:
            self._spray_stop_timer = timer
        timer.start()

        try:
            insert_irrigation_spray_log(
                action_type="PHUN_THUOC",
                pump_name=decision.get("pump_code", "BOM_2"),
                crop="OT",
                pwm_value=int(cfg.get("spray_pwm", 220)),
                duration_sec=dur,
                source=source,
                note=decision.get("action", "Phun thuoc tri sau bo"),
            )
        except Exception:
            pass

    def trigger_test_spray(self, cmd_target: Any) -> Dict[str, Any]:
        cfg = self.get_pest_config()
        dec = self.fuzzy_decision("OT", 25.0, cfg)
        self._execute_pest_spray(cmd_target, dec, cfg, source="WEB_TEST_SPRAY")
        return dec

    def set_crop(self, crop: str) -> None:
        with self._lock:
            self._crop = "OT"

    def get_crop(self) -> str:
        with self._lock:
            return self._crop

    def set_camera_enabled(self, enabled: bool) -> None:
        with self._cam_lock:
            with self._lock:
                self._camera_enabled = enabled
            if not enabled and self._cap is not None:
                self._cap.release()
                self._cap = None

    def set_camera_index(self, index: int) -> None:
        self.set_camera_source(str(index))

    def set_camera_source(self, source: str) -> None:
        parsed: Any = int(source) if source.strip().isdigit() else source.strip()
        with self._cam_lock:
            with self._lock:
                changed = parsed != self._camera_source
                self._camera_source = parsed
            if changed and self._cap is not None:
                self._cap.release()
                self._cap = None

    def list_usb_cameras(self, max_idx: int = 3) -> List[int]:
        with self._lock:
            active_src = self._camera_source
        found: List[int] = []
        for idx in range(max_idx):
            # Khong mo trung vao index dang stream de tranh lam ngat/de hinh camera
            if isinstance(active_src, int) and idx == active_src:
                found.append(idx)
                continue
            cap = cv2.VideoCapture(idx, cv2.CAP_DSHOW)
            if cap.isOpened():
                found.append(idx)
            cap.release()
        return found

    def _open_camera_locked(self) -> Optional[cv2.VideoCapture]:
        if self._cap is not None and self._cap.isOpened():
            return self._cap
        with self._lock:
            src = self._camera_source
        cap = None
        if isinstance(src, int):
            # CHI dung CAP_DSHOW cho USB Camera (KHONG fallback sang CAP_MSMF vi MSMF dao nguoc index 0 thanh Camera Laptop HP)
            c = cv2.VideoCapture(src, cv2.CAP_DSHOW)
            if c.isOpened():
                c.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
                c.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
                c.set(cv2.CAP_PROP_BUFFERSIZE, 1)
                ok = False
                for _ in range(5):
                    ok, _ = c.read()
                    if ok:
                        break
                    time.sleep(0.05)
                if ok:
                    cap = c
                else:
                    c.release()
            else:
                c.release()
        else:
            c = cv2.VideoCapture(src)
            if c.isOpened():
                cap = c
        if cap is not None and cap.isOpened():
            self._cap = cap
            self._fail_reads = 0
            return cap
        return None

    def _placeholder_frame(self, text: str) -> np.ndarray:
        img = np.zeros((480, 640, 3), dtype=np.uint8)
        img[:] = (30, 41, 59)
        cv2.putText(img, "SmartGarden AI Camera", (150, 210), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (56, 189, 248), 2)
        cv2.putText(img, text, (125, 255), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (203, 213, 225), 1)
        return img

    @staticmethod
    def _box_iou(a: List[int], b: List[int]) -> float:
        xA = max(a[0], b[0])
        yA = max(a[1], b[1])
        xB = min(a[2], b[2])
        yB = min(a[3], b[3])
        inter = max(0, xB - xA) * max(0, yB - yA)
        if inter <= 0:
            return 0.0
        areaA = max(1, (a[2] - a[0]) * (a[3] - a[1]))
        areaB = max(1, (b[2] - b[0]) * (b[3] - b[1]))
        return inter / float(areaA + areaB - inter)

    @staticmethod
    def _analyze_leaf_box(
        frame: np.ndarray, box: List[int]
    ) -> Optional[Dict[str, float]]:
        H, W = frame.shape[:2]
        x1 = max(0, min(W - 1, box[0]))
        y1 = max(0, min(H - 1, box[1]))
        x2 = max(x1 + 1, min(W, box[2]))
        y2 = max(y1 + 1, min(H, box[3]))
        area_ratio = ((x2 - x1) * (y2 - y1)) / float(max(1, W * H))

        crop = frame[y1:y2, x1:x2]
        if crop.size == 0:
            return None
        hsv = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV)
        h_ch, s_ch, v_ch = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]

        # Tach rieng mang la xanh (bao gom la xanh dam) de khong tinh nham tay nguoi / ong day ben ngoai la
        green_mask = ((h_ch >= 28) & (h_ch <= 96) & (s_ch >= 28) & (v_ch >= 20)).astype(np.uint8) * 255
        green_in_box = float(np.mean(green_mask > 0))

        # Dong kin cac cham benh / cham but muc nam BEN TRONG than la xanh, co vao 1 chut de bo vien nen
        k_close = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (21, 21))
        closed = cv2.morphologyEx(green_mask, cv2.MORPH_CLOSE, k_close)
        k_erode = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
        interior = cv2.erode(closed, k_erode)
        int_px = int(np.sum(interior > 0))

        dot_count = 0
        dot_ratio = 0.0
        if int_px >= 40:
            leaf_v_med = float(np.median(v_ch[interior > 0]))
            # Bo qua phan quang trang bong cua anh den (s < 35 & v > 155) tren la xanh khoe
            gloss_glare = (s_ch < 35) & (v_ch > 155)
            # Cham but muc (den/xam dam/do/nau/vang) hoac dom benh nam ben trong than la
            dark_ink = (interior > 0) & (v_ch < min(60.0, leaf_v_med * 0.58))
            colored_spot = (interior > 0) & (green_mask == 0) & (~gloss_glare)
            spot_mask = (dark_ink | colored_spot).astype(np.uint8) * 255
            num_labels, _, stats, _ = cv2.connectedComponentsWithStats(spot_mask, connectivity=8)
            dot_area = 0
            for i in range(1, num_labels):
                a = int(stats[i, cv2.CC_STAT_AREA])
                if a >= 6:
                    dot_count += 1
                    dot_area += a
            dot_ratio = float(dot_area) / float(int_px)

        not_bg = ~((s_ch < 32) & (v_ch > 145)) & (v_ch >= 20)
        yellow_brown = float(np.mean((h_ch[not_bg] >= 8) & (h_ch[not_bg] < 33) & (s_ch[not_bg] >= 38) & (v_ch[not_bg] >= 35))) if float(np.mean(not_bg)) >= 0.08 else 0.0

        return {
            "area_ratio": area_ratio,
            "green_in_box": green_in_box,
            "yellow_brown": yellow_brown,
            "dot_count": float(dot_count),
            "dot_ratio": dot_ratio,
            "int_px": float(int_px),
        }

    def _refine_detection(
        self, frame: np.ndarray, box: List[int], lbl: str, cat: str, conf: float
    ) -> Optional[Dict[str, Any]]:
        H, W = frame.shape[:2]
        x1 = max(0, min(W - 1, box[0]))
        y1 = max(0, min(H - 1, box[1]))
        x2 = max(x1 + 1, min(W, box[2]))
        y2 = max(y1 + 1, min(H, box[3]))
        area_ratio = ((x2 - x1) * (y2 - y1)) / float(max(1, W * H))

        crop = frame[y1:y2, x1:x2]
        if crop.size == 0:
            return None
        hsv = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV)
        h_ch, s_ch, v_ch = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]

        if cat == "pest":
            # Chan tuyet doi dau nguoi / vat the qua lon, nhung bat nhay bo rua do (ke ca khi camera dat xa)
            if area_ratio > 0.16:
                return None
            vivid_red = float(np.mean((((h_ch <= 10) | (h_ch >= 163)) & (s_ch >= 110) & (v_ch >= 50))))
            if area_ratio > 0.08 and (conf < 0.45 or vivid_red < 0.05):
                return None
            if (
                (vivid_red >= 0.08 and area_ratio <= 0.03 and conf >= 0.06)
                or (vivid_red >= 0.03 and conf >= 0.12)
                or (vivid_red >= 0.015 and conf >= 0.25)
            ):
                return {"label": lbl, "category": "pest", "conf": conf, "is_pest": True, "box": box}
            return None

        norm = lbl.strip().lower()
        if "red" in norm:
            if conf < 0.14:
                return None
            red_tone = float(np.mean((((h_ch <= 12) | (h_ch >= 160)) & (s_ch >= 90) & (v_ch >= 45))))
            if red_tone < 0.04:
                return None
            return {"label": lbl, "category": "healthy", "conf": conf, "is_pest": False, "box": box}

        # Qua ot xanh (Green Chilli):
        if "chilli" in norm:
            if conf < 0.14:
                return None
            green_tone = float(np.mean((h_ch >= 30) & (h_ch <= 92) & (s_ch >= 32) & (v_ch >= 25)))
            return (
                {"label": lbl, "category": "healthy", "conf": conf, "is_pest": False, "box": box}
                if green_tone >= 0.04
                else None
            )

        # La ot (lacayotkhoe / laotbenh):
        # Tin tuong dung lop model best (4).pt da train (khong tu y dao nguoc laotbenh <-> lacayotkhoe),
        # chi loc bo khung qua lon dinh tay/nen (>38% khung hinh) hoac khong co mang xanh la.
        if area_ratio > 0.45 or conf < 0.14:
            return None
        stats = self._analyze_leaf_box(frame, box)
        if not stats:
            return None
        if stats["green_in_box"] < 0.06 and stats["yellow_brown"] < 0.06:
            return None

        if cat == "disease":
            # Loai bo khung rac qua to dinh tay nguoi + ong day (>38% man hinh)
            if area_ratio > 0.38 or conf < 0.18:
                return None
            return {"label": "laotbenh", "category": "disease", "conf": conf, "is_pest": True, "box": box}

        if self._has_white_pen_dot(frame, box):
            return {"label": "laotbenh", "category": "disease", "conf": max(conf, 0.72), "is_pest": True, "box": box}
        return {"label": "lacayotkhoe", "category": "healthy", "conf": conf, "is_pest": False, "box": box}

    @staticmethod
    def _has_white_pen_dot(frame: np.ndarray, box: List[int]) -> bool:
        """
        Phat hien dau cham trang (but xoa / dom trang benh) nam bao quanh boi nen la xanh.
        Phan biet ro voi phan quang bong cua den (s >= 37, v ~ 160-170) va nen nap trang ben ngoai la.
        """
        H, W = frame.shape[:2]
        x1 = max(0, min(W - 1, box[0]))
        y1 = max(0, min(H - 1, box[1]))
        x2 = max(x1 + 1, min(W, box[2]))
        y2 = max(y1 + 1, min(H, box[3]))
        crop = frame[y1:y2, x1:x2]
        if crop.size == 0:
            return False

        hsv = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV)
        h_ch, s_ch, v_ch = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]
        green = ((h_ch >= 34) & (h_ch <= 92) & (s_ch >= 40) & (v_ch >= 22) & (v_ch <= 210)).astype(np.uint8)
        green_v = v_ch[green > 0]
        if green_v.size < 50:
            return False
        leaf_v_med = float(np.median(green_v))

        white = ((green == 0) & (s_ch <= 55) & (v_ch >= max(150.0, leaf_v_med + 45.0))).astype(np.uint8) * 255
        num, labels, stats, _ = cv2.connectedComponentsWithStats(white, connectivity=8)
        k_dil = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
        crop_h, crop_w = crop.shape[:2]
        for i in range(1, num):
            bx = int(stats[i, cv2.CC_STAT_LEFT])
            by = int(stats[i, cv2.CC_STAT_TOP])
            a = int(stats[i, cv2.CC_STAT_AREA])
            w = int(stats[i, cv2.CC_STAT_WIDTH])
            bh = int(stats[i, cv2.CC_STAT_HEIGHT])
            if a < 18 or a > 4000:
                continue
            # Bo qua mang trang cham mep ngoai bounding box (nen dia trang / nap nhua trang)
            if bx <= 1 or by <= 1 or (bx + w) >= (crop_w - 1) or (by + bh) >= (crop_h - 1):
                continue
            if max(w, bh) / float(max(1, min(w, bh))) > 4.0:
                continue
            blob_mask = (labels == i).astype(np.uint8)
            ring = cv2.dilate(blob_mask, k_dil) - blob_mask
            ring_px = int(np.sum(ring > 0))
            if ring_px == 0:
                continue
            green_surround = float(np.sum((ring > 0) & (green > 0))) / float(ring_px)
            if green_surround < 0.55:
                continue
            mean_v = float(np.mean(v_ch[blob_mask > 0]))
            mean_s = float(np.mean(s_ch[blob_mask > 0]))
            if mean_s <= 36.0 and (
                mean_v >= 185.0 or (green_surround >= 0.80 and mean_v >= leaf_v_med + 70.0)
            ):
                return True
        return False

    def _detect_green_leaf_fallback(
        self, frame: np.ndarray, existing_leaf_boxes: List[List[int]]
    ) -> List[Dict[str, Any]]:
        """
        Bo tro bat la ot khi camera dat xa / anh sang manh lam YOLO bo sot.
        Chi dung dai mau xanh la thuan (H 38..88) nen loai bo 100% ong day vang, go, da tay.
        Neu phat hien dau cham trang (but xoa / dom benh) nam tren mat la -> gan nhan laotbenh (khung do).
        """
        H, W = frame.shape[:2]
        hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
        h_ch, s_ch, v_ch = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]
        mask = ((h_ch >= 38) & (h_ch <= 88) & (s_ch >= 55) & (v_ch >= 28) & (v_ch <= 215)).astype(np.uint8) * 255
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

        extras: List[Dict[str, Any]] = []
        for cnt in contours:
            area = cv2.contourArea(cnt)
            if area < 1200:
                continue
            x, y, w, bh = cv2.boundingRect(cnt)
            ar = (w * bh) / float(max(1, W * H))
            if ar > 0.35 or w < 28 or bh < 22:
                continue
            aspect = w / float(max(1, bh))
            if aspect < 0.25 or aspect > 4.0:
                continue
            hull_area = max(1.0, cv2.contourArea(cv2.convexHull(cnt)))
            if (area / hull_area) < 0.45:
                continue
            box = [max(0, x - 4), max(0, y - 4), min(W, x + w + 4), min(H, y + bh + 4)]
            if any(self._box_iou(box, eb) >= 0.25 for eb in existing_leaf_boxes):
                continue
            if self._has_white_pen_dot(frame, box):
                extras.append({"label": "laotbenh", "category": "disease", "conf": 0.72, "is_pest": True, "box": box})
            else:
                extras.append({"label": "lacayotkhoe", "category": "healthy", "conf": 0.65, "is_pest": False, "box": box})
        return extras

    def _deduplicate_leaf_boxes(self, items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        # Chong trung lap giua khung xanh la (lacayotkhoe) va khung do (laotbenh) tren cung 1 chiec la
        non_leaf: List[Dict[str, Any]] = []
        leaves: List[Dict[str, Any]] = []
        for it in items:
            norm = (it.get("label") or "").strip().lower()
            if norm in ("lacayotkhoe", "laotbenh"):
                leaves.append(it)
            else:
                non_leaf.append(it)

        leaves.sort(key=lambda x: x.get("conf", 0.0), reverse=True)
        kept_leaves: List[Dict[str, Any]] = []
        for cand in leaves:
            if any(self._box_iou(cand["box"], prev["box"]) >= 0.35 for prev in kept_leaves):
                continue
            kept_leaves.append(cand)
        return non_leaf + kept_leaves

    def _predict_boxes(self, frame: np.ndarray, use_temporal_hold: bool = True) -> List[Dict[str, Any]]:
        if self._model is None:
            return []
        # Quet tu conf=0.06 o imgsz=640 de khong bo sot bo rua nho khi camera dat xa (loc chat bang mau do tuoi HSV)
        results = self._model.predict(frame, conf=0.06, iou=0.45, imgsz=640, verbose=False)
        raw_items: List[Dict[str, Any]] = []
        if results and len(results[0].boxes) > 0:
            boxes = results[0].boxes
            names = results[0].names
            confs = boxes.conf.cpu().numpy().tolist()
            clss = boxes.cls.cpu().numpy().tolist()
            xyxys = boxes.xyxy.cpu().numpy().tolist()
            for b, c, cl in zip(xyxys, confs, clss):
                lbl = str(names[int(cl)])
                cat = classify_label_category(lbl)
                box_int = [int(v) for v in b]
                refined = self._refine_detection(frame, box_int, lbl, cat, float(c))
                if refined is not None:
                    raw_items.append(refined)

        raw_items = self._deduplicate_leaf_boxes(raw_items)
        existing_leaf_boxes = [
            d["box"] for d in raw_items if (d.get("label") or "").strip().lower() in ("lacayotkhoe", "laotbenh")
        ]
        raw_items.extend(self._detect_green_leaf_fallback(frame, existing_leaf_boxes))

        now = time.time()
        healthy_now = [d for d in raw_items if not d["is_pest"]]
        pest_now = [d for d in raw_items if d["is_pest"]]

        if use_temporal_hold:
            # Giu on dinh khung sau bo / la benh trong 0.8s de khong bi nhap nhay khi camera hoi mo
            if pest_now:
                if (now - self._cached_pest_ts) < 0.8 and self._cached_pest_dets:
                    for old_p in self._cached_pest_dets:
                        if all(self._box_iou(old_p["box"], cur["box"]) < 0.35 for cur in pest_now):
                            pest_now.append(old_p)
                self._cached_pest_dets = list(pest_now[:12])
                self._cached_pest_ts = now
            elif (now - self._cached_pest_ts) < 0.8:
                pest_now = list(self._cached_pest_dets)

            all_now = healthy_now + pest_now
            if healthy_now:
                # Giu them cac box la xanh o frame truoc neu vua bi hut 1-2 frame (chong nhap nhay),
                # nhung KHONG de chong len khung la benh (do) hien tai
                if (now - self._cached_healthy_ts) < 1.2 and self._cached_healthy_dets:
                    for old_h in self._cached_healthy_dets:
                        if all(self._box_iou(old_h["box"], cur["box"]) < 0.35 for cur in all_now):
                            healthy_now.append(old_h)
                self._cached_healthy_dets = list(healthy_now[:18])
                self._cached_healthy_ts = now
            elif (now - self._cached_healthy_ts) < 1.2:
                healthy_now = [
                    old_h
                    for old_h in self._cached_healthy_dets
                    if all(self._box_iou(old_h["box"], p["box"]) < 0.35 for p in pest_now)
                ]

        merged = pest_now + healthy_now
        density_pct = min(100.0, len(pest_now) * 25.0)
        for item in merged:
            item["density"] = density_pct
        return merged

    @staticmethod
    def _summarize_counts(dets: List[Dict[str, Any]]) -> Dict[str, Any]:
        by_label: Dict[str, int] = {}
        healthy = 0
        healthy_leaf = 0
        red_chili = 0
        green_chili = 0
        pest = 0
        disease = 0
        for d in dets:
            lbl = d.get("label", "")
            norm = lbl.strip().lower()
            by_label[lbl] = by_label.get(lbl, 0) + 1
            cat = d.get("category") or classify_label_category(lbl)
            if cat == "healthy":
                healthy += 1
                if "red" in norm:
                    red_chili += 1
                elif "chilli" in norm or "chili" in norm:
                    green_chili += 1
                else:
                    healthy_leaf += 1
            elif cat == "disease":
                disease += 1
            else:
                pest += 1
        return {
            "healthy": healthy,
            "healthy_leaf": healthy_leaf,
            "red_chili": red_chili,
            "green_chili": green_chili,
            "pest": pest,
            "disease": disease,
            "harmful_total": pest + disease,
            "by_label": by_label,
        }

    @staticmethod
    def _draw_detections(frame: np.ndarray, dets: List[Dict[str, Any]]) -> None:
        # Chi ve khung chu nhat thuan (khong ve chu de len anh):
        # - Xanh la   : la ot khoe (lacayotkhoe)
        # - Cam       : qua ot do (Red Chili)
        # - Xanh ngoc : qua ot xanh (Green Chilli)
        # - Vang      : con trung / sau bo (ladybug)
        # - Do        : la ot bi benh (laotbenh)
        for d in dets:
            x1, y1, x2, y2 = d["box"]
            lbl = d.get("label", "")
            norm = lbl.strip().lower()
            cat = d.get("category") or classify_label_category(lbl)
            if cat == "healthy":
                if "red" in norm:
                    color = (22, 115, 249)   # Cam (#f97316) - Qua ot do
                elif "chilli" in norm or "chili" in norm:
                    color = (212, 182, 6)    # Xanh ngoc (#06b6d4) - Qua ot xanh
                else:
                    color = (0, 220, 0)      # Xanh la (#22c55e) - La ot khoe
            elif cat == "disease":
                color = (45, 45, 240)        # Do (#ef4444) - La ot benh
            else:
                color = (0, 220, 255)        # Vang (#eab308) - Sau bo / Bo rua
            cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)

    def _capture_once(self) -> np.ndarray:
        with self._lock:
            enabled = self._camera_enabled
            dets = list(self._last_detections)
            crop = self._crop
            last_infer = self._last_infer_ts
            src = self._camera_source

        if not enabled:
            return self._placeholder_frame("Camera dang tat")

        cap = None
        frame = None
        with self._cam_lock:
            cap = self._open_camera_locked()
            if cap is None:
                frame = self._placeholder_frame(f"Khong tim thay Camera USB ({src})")
            else:
                ok, raw_frame = cap.read()
                if not ok or raw_frame is None:
                    self._fail_reads += 1
                    if self._fail_reads >= 8:
                        try:
                            self._cap.release()
                        except Exception:
                            pass
                        self._cap = None
                        self._fail_reads = 0
                    frame = self._placeholder_frame("Mat tin hieu Camera USB")
                else:
                    self._fail_reads = 0
                    frame = raw_frame

        with self._lock:
            self._last_frame = frame.copy()
            if self._latest_jpeg is None:
                ok_init, buf_init = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
                self._latest_annotated = frame.copy()
                if ok_init:
                    self._latest_jpeg = buf_init.tobytes()

        # Nhan dien thoi gian thuc (chu ky ~0.22s de video muot & khong bi tre)
        now = time.time()
        if self._model is not None and cap is not None and self._fail_reads == 0 and (now - last_infer) >= 0.22:
            try:
                live_dets = self._predict_boxes(frame, use_temporal_hold=True)
                dets = live_dets
                counts = self._summarize_counts(live_dets)
                should_spray_live = False
                dec_to_run: Optional[Dict[str, Any]] = None
                cfg_snap: Dict[str, Any] = {}
                bus_ref: Any = None
                alert_ref: Any = None
                pest_items_live: List[Dict[str, Any]] = []
                with self._lock:
                    self._last_infer_ts = now
                    self._last_detections = live_dets
                    cfg_snap = dict(self._pest_config)
                    bus_ref = self._cmd_bus
                    alert_ref = self._alert_mgr
                    if live_dets:
                        pest_items = [d for d in live_dets if d.get("is_pest")]
                        pest_items_live = pest_items
                        primary = pest_items[0] if pest_items else live_dets[0]
                        pest_density = primary["density"] if pest_items else 0.0
                        harmful_labels = [d.get("label", "") for d in pest_items]
                        dec = self.fuzzy_decision(crop, pest_density, cfg_snap, harmful_labels)
                        self._last_ai_result = {
                            "crop": crop,
                            "label": primary["label"],
                            "confidence": round(primary["conf"], 2),
                            "density_pct": pest_density,
                            "severity_level": dec["level"],
                            "action_taken": dec["action"],
                            "counts": counts,
                            "legend": AI_COLOR_LEGEND,
                            "detections": live_dets,
                            "model_status": self._model_status,
                            "timestamp": datetime.now().strftime("%H:%M:%S"),
                        }
                        if (
                            pest_items
                            and cfg_snap.get("auto_spray_enabled", False)
                            and bus_ref is not None
                            and (now - self._last_auto_spray_ts) >= float(cfg_snap.get("cooldown_sec", 15))
                        ):
                            self._last_auto_spray_ts = now
                            should_spray_live = True
                            dec_to_run = dec
                    else:
                        self._last_ai_result["counts"] = counts
                        self._last_ai_result["legend"] = AI_COLOR_LEGEND
                if should_spray_live and dec_to_run is not None:
                    self._execute_pest_spray(bus_ref, dec_to_run, cfg_snap, source="AI_LIVE_SPRAY")
                if alert_ref is not None:
                    snap_frame = frame.copy()
                    self._draw_detections(snap_frame, live_dets)
                    first_pest = pest_items_live[0]["label"] if pest_items_live else ""
                    alert_ref.observe(detected=bool(pest_items_live), label=first_pest, frame=snap_frame)
            except Exception:
                pass

        # Chi ve khung chu nhat xanh la, vang & do
        self._draw_detections(frame, dets)
        return frame

    def _camera_loop(self) -> None:
        while True:
            try:
                frame = self._capture_once()
                ok, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
                with self._lock:
                    self._latest_annotated = frame
                    if ok:
                        self._latest_jpeg = buf.tobytes()
            except Exception:
                time.sleep(0.2)
            time.sleep(0.05)

    def get_frame(self) -> np.ndarray:
        with self._lock:
            if self._latest_annotated is not None:
                return self._latest_annotated.copy()
        return self._placeholder_frame("Dang khoi dong Camera USB...")

    def mjpeg_generator(self):
        while True:
            with self._lock:
                jpg = self._latest_jpeg
            if jpg is None:
                frame = self.get_frame()
                ok, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
                jpg = buf.tobytes() if ok else None
            if jpg is not None:
                yield (
                    b"--frame\r\n"
                    b"Content-Type: image/jpeg\r\n\r\n" + jpg + b"\r\n"
                )
            time.sleep(0.06)

    @staticmethod
    def fuzzy_decision(
        crop: str,
        density_pct: float,
        pest_cfg: Optional[Dict[str, Any]] = None,
        harmful_labels: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """
        Co che xu ly sau bo & la ot benh cho Cay Ot (CK-A10):
        TUYET DOI KHONG bat Bom Tuoi Nuoc (PUMP) khi thay sau bo / la benh!
        Chi su dung May Bom Phun Thuoc (PUMP2 = Phun thuoc 1, PUMP3 = Phun thuoc 2).
        """
        if density_pct <= 0:
            return {"level": 0, "action": "Khong phat hien sau benh", "commands": [], "pump_code": ""}

        cfg = pest_cfg or {}
        target = str(cfg.get("spray_target", "AUTO_BY_CLASS"))
        pwm = max(80, min(255, int(cfg.get("spray_pwm", 220))))
        dur = max(1, int(cfg.get("spray_duration_sec", 5)))
        alarm_high = bool(cfg.get("alarm_on_high_pest", True))

        cats = {classify_label_category(l) for l in (harmful_labels or []) if l}
        has_bug = "pest" in cats
        has_disease = "disease" in cats

        if target == "AUTO_BY_CLASS":
            if has_bug and has_disease:
                p2, p3, desc, pcode = pwm, pwm, "Ca 2 May Bom Phun Thuoc (Sau bo + La benh)", "BOM_2"
            elif has_disease:
                p2, p3, desc, pcode = 0, pwm, "May Bom 2 (Phun thuoc 2 tri la ot benh)", "BOM_3"
            else:
                p2, p3, desc, pcode = pwm, 0, "May Bom 1 (Phun thuoc 1 tri sau bo)", "BOM_2"
        elif target == "PUMP3":
            p2, p3, desc, pcode = 0, pwm, "May Bom 2 (Phun thuoc 2)", "BOM_3"
        elif target == "BOTH":
            p2, p3, desc, pcode = pwm, pwm, "Ca 2 May Bom Phun Thuoc (1 & 2)", "BOM_2"
        elif target == "BY_LEVEL":
            if density_pct < 40:
                p2, p3, desc, pcode = pwm, 0, "May Bom 1 (Phun thuoc 1)", "BOM_2"
            else:
                p2, p3, desc, pcode = pwm, pwm, "Ca 2 May Bom Phun Thuoc (1 & 2)", "BOM_2"
        else:
            p2, p3, desc, pcode = pwm, 0, "May Bom 1 (Phun thuoc 1)", "BOM_2"

        # Luon dam bao PUMP:0 (TAT Bom Tuoi Nuoc) khi phun thuoc tru sau benh
        base_cmds = ["PUMP:0", f"PUMP2:{p2}", f"PUMP3:{p3}"]
        issue_txt = "sau bo & la benh" if (has_bug and has_disease) else ("la ot benh" if has_disease else "sau bo")

        if density_pct < 40:
            return {
                "level": 1,
                "action": f"Cap 1 (<40%): Phat hien {issue_txt} -> Phun thuoc bang {desc} ({dur}s)",
                "commands": base_cmds + ["BUZZER:0"],
                "pump_code": pcode,
            }
        if density_pct < 70:
            return {
                "level": 2,
                "action": f"Cap 2 (40-69%): {issue_txt.capitalize()} trung binh -> Phun thuoc bang {desc} ({dur}s)",
                "commands": base_cmds + ["BUZZER:0"],
                "pump_code": pcode,
            }
        cmds_lv3 = base_cmds + (["BUZZER:1"] if alarm_high else ["BUZZER:0"])
        alarm_txt = " + Bat Coi bao dong!" if alarm_high else ""
        return {
            "level": 3,
            "action": f"Cap 3 (>=70%): Bung phat {issue_txt} -> Phun thuoc {desc} ({dur}s){alarm_txt}",
            "commands": cmds_lv3,
            "pump_code": pcode,
        }

    def detect_uploaded_image(self, image_bytes: bytes, serial_mgr) -> Dict[str, Any]:
        arr = np.frombuffer(image_bytes, np.uint8)
        frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if frame is None:
            return {"ok": False, "message": "File anh khong hop le"}
        with self._lock:
            self._last_frame = frame
        return self.run_detection(serial_mgr)

    def run_detection(
        self,
        serial_mgr,
        simulate_label: Optional[str] = None,
        simulate_density: Optional[float] = None,
    ) -> Dict[str, Any]:
        with self._lock:
            crop = self._crop
            cfg_snap = dict(self._pest_config)
            frame = self._last_frame.copy() if self._last_frame is not None else self.get_frame()

        detections: List[Dict[str, Any]] = []
        label = "Binh thuong"
        conf = 0.0
        density_pct = 0.0

        if simulate_label is not None and simulate_density is not None:
            label = simulate_label
            density_pct = float(simulate_density)
            conf = 0.92
            detections.append({"label": label, "conf": conf, "is_pest": True, "density": density_pct, "box": (140, 100, 480, 360)})
        elif self._model is not None:
            detections = self._predict_boxes(frame, use_temporal_hold=False)
            if detections:
                pest_items = [d for d in detections if d.get("is_pest")]
                primary = pest_items[0] if pest_items else detections[0]
                label = primary["label"]
                conf = primary["conf"]
                density_pct = primary["density"] if pest_items else 0.0
        else:
            # Khong co file weights -> giu nguyen trang thai an toan
            label = "Chua nap weights YOLO (dung nut Mo phong de test)"

        harmful_labels = [d.get("label", "") for d in detections if d.get("is_pest")]
        decision = self.fuzzy_decision(crop, density_pct, cfg_snap, harmful_labels)
        is_manual_sim = simulate_label is not None and simulate_density is not None
        if (cfg_snap.get("auto_spray_enabled", False) or is_manual_sim) and decision["commands"]:
            self._execute_pest_spray(serial_mgr, decision, cfg_snap, source="AI_SIMULATE" if is_manual_sim else "AI_DETECT")

        annotated = frame.copy()
        self._draw_detections(annotated, detections)
        img_name = f"ai_{datetime.now().strftime('%Y%m%d_%H%M%S')}.jpg"
        img_path = CAPTURES_DIR / img_name
        cv2.imwrite(str(img_path), annotated)

        if density_pct > 0:
            insert_ai_event(
                crop=crop,
                label=label,
                confidence=conf,
                density_pct=density_pct,
                severity_level=decision["level"],
                action_taken=decision["action"],
                image_path=f"/captures/{img_name}",
            )

        counts = self._summarize_counts(detections)
        result = {
            "crop": crop,
            "label": label,
            "confidence": round(conf, 2),
            "density_pct": density_pct,
            "severity_level": decision["level"],
            "action_taken": decision["action"],
            "counts": counts,
            "legend": AI_COLOR_LEGEND,
            "detections": detections,
            "image_url": f"/captures/{img_name}",
            "model_status": self._model_status,
            "timestamp": datetime.now().strftime("%H:%M:%S"),
        }
        with self._lock:
            self._last_detections = detections
            self._last_ai_result = result
        return result

    def status(self) -> Dict[str, Any]:
        with self._lock:
            return {
                "crop": self._crop,
                "camera_enabled": self._camera_enabled,
                "camera_index": self._camera_source if isinstance(self._camera_source, int) else -1,
                "camera_source": str(self._camera_source),
                "model_name": self._model_name,
                "model_classes": dict(self._model_classes),
                "model_status": self._model_status,
                "legend": AI_COLOR_LEGEND,
                "counts": self._summarize_counts(self._last_detections),
                "pest_config": dict(self._pest_config),
                "last_result": self._last_ai_result,
            }
