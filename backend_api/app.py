import asyncio
import secrets
import threading
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, HTTPException, Request, Response, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from ai_engine import CAPTURES_DIR, AIEngine
from alert_manager import AlertEscalationManager
from database import (
    create_user,
    delete_user,
    get_recent_action_logs,
    get_recent_ai_events,
    get_recent_sensor_logs,
    humanize_command,
    init_db,
    insert_action_log,
    insert_irrigation_spray_log,
    insert_sensor_log,
    list_push_devices,
    list_users,
    query_irrigation_spray_logs,
    update_user_role,
    upsert_push_device,
    verify_user,
)
from serial_manager import SerialManager

STATIC_DIR = Path(__file__).parent / "static"
STATIC_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="SmartGarden CK-A10 Backend", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

init_db()
serial_mgr = SerialManager()
serial_mgr.auto_connect()
ai_engine = AIEngine()

# Trang thai IoT nhan qua HTTP (Wi-Fi) & hang doi lenh cho ESP32-S3
http_lock = threading.Lock()
http_iot_state: Dict[str, Any] = {}
http_last_seen = 0.0
http_last_db_log = 0.0
http_rx_count = 0
http_allow_auto = False
pending_commands: List[str] = []


class CommandBus:
    """Gui lenh qua ca USB Serial (neu cam) va hang doi HTTP (neu dung Wi-Fi)."""

    def send_command(self, cmd: str, source: str = "WEB_HMI"):
        global http_allow_auto
        clean = cmd.strip()
        if not clean:
            return False, "Lenh rong"

        upper = clean.upper()
        ok_serial, _ = serial_mgr.send_command(clean, source=source)
        with http_lock:
            wifi_active = (time.time() - http_last_seen) < 10.0
            if upper == "AUTO":
                http_allow_auto = True
            elif upper in ("MANUAL", "ALL_OFF") or upper.startswith(
                ("PUMP:", "PUMP2:", "PUMP3:", "M1:", "M2:", "FAN:", "BUZZER:")
            ):
                http_allow_auto = False
            # Luon day vao hang doi Wi-Fi HTTP khi Wi-Fi dang song (cac lenh PUMP/FAN/BUZZER deu idempotent)
            # de dam bao may bom LUON nhan duoc lenh ngay ca khi cong USB COM bi treo/nghen!
            if wifi_active or not ok_serial:
                pending_commands.append(clean)

        if not ok_serial:
            insert_action_log(source, clean)

        human_desc = humanize_command(clean)
        if ok_serial and wifi_active:
            return True, f"Đã gửi: {human_desc}"
        if ok_serial:
            return True, f"Đã gửi qua USB: {human_desc}"
        if wifi_active:
            return True, f"Đã gửi qua Wi-Fi: {human_desc}"
        return False, "Chưa kết nối mạch điều khiển (USB hoặc Wi-Fi)"


cmd_bus = CommandBus()
ai_engine.bind_command_bus(cmd_bus)
alert_mgr = AlertEscalationManager(CAPTURES_DIR)
ai_engine.bind_alert_manager(alert_mgr)


def get_current_iot_snapshot() -> Dict[str, Any]:
    ser_snap = serial_mgr.snapshot()
    ser_connected = bool(ser_snap.get("connected"))
    ser_fresh = bool(ser_snap.get("serial_fresh"))
    ser_port = str(ser_snap.get("port") or "")
    ser_rx = int(ser_snap.get("rx_count") or 0)
    ser_err = str(ser_snap.get("error") or "")

    with http_lock:
        wifi_active = (time.time() - http_last_seen) < 10.0
        wifi_snap = dict(http_iot_state) if (wifi_active and http_iot_state) else None
        wifi_rx = http_rx_count

    if ser_connected and ser_fresh and ser_rx > 0:
        snap = dict(ser_snap)
    elif wifi_snap is not None:
        snap = dict(wifi_snap)
    else:
        snap = dict(ser_snap)

    snap["serial_connected"] = ser_connected
    snap["serial_port"] = ser_port
    snap["serial_rx_count"] = ser_rx
    snap["serial_error"] = ser_err
    snap["wifi_connected"] = wifi_active
    snap["wifi_rx_count"] = wifi_rx
    snap["wifi_ip"] = str((wifi_snap or ser_snap).get("wifi_ip") or "")

    if ser_connected and wifi_active:
        snap["connected"] = True
        snap["port"] = f"{ser_port} + WIFI"
        snap["rx_count"] = ser_rx if ser_rx > 0 else wifi_rx
        snap["error"] = ser_err
    elif ser_connected:
        snap["connected"] = True
        snap["port"] = ser_port
        snap["rx_count"] = ser_rx
        snap["error"] = ser_err
    elif wifi_active and wifi_snap is not None:
        snap["connected"] = True
        snap["port"] = "WIFI-HTTP"
        snap["rx_count"] = wifi_rx
        snap["error"] = ser_err
    else:
        snap["connected"] = False
        snap["port"] = ""
        snap["rx_count"] = ser_rx
        snap["error"] = ser_err
    return snap

app.mount("/captures", StaticFiles(directory=str(CAPTURES_DIR)), name="captures")


class ConnectReq(BaseModel):
    port: str


class CommandReq(BaseModel):
    cmd: str


class CropReq(BaseModel):
    crop: str


class CameraReq(BaseModel):
    enabled: bool


class CameraSelectReq(BaseModel):
    index: int


class CameraSourceReq(BaseModel):
    source: str


class LoginReq(BaseModel):
    username: str
    password: str


active_tokens: Dict[str, Dict[str, Any]] = {}


def get_role_permissions(role: str) -> Dict[str, bool]:
    r = (role or "VIEWER").upper()
    if r == "ADMIN":
        return {"can_view": True, "can_control": True, "can_settings": True, "can_manage_users": True}
    if r == "USER":
        return {"can_view": True, "can_control": True, "can_settings": False, "can_manage_users": False}
    return {"can_view": True, "can_control": False, "can_settings": False, "can_manage_users": False}


@app.post("/api/auth/login")
def login(req: LoginReq):
    user = verify_user(req.username, req.password)
    if not user:
        return {"ok": False, "message": "Sai tai khoan hoac mat khau"}
    token = secrets.token_hex(24)
    active_tokens[token] = user
    return {
        "ok": True,
        "token": token,
        "user": user,
        "permissions": get_role_permissions(user.get("role", "VIEWER")),
    }


@app.post("/api/auth/logout")
def logout(token: str = ""):
    active_tokens.pop(token, None)
    return {"ok": True}


class SimulateAIReq(BaseModel):
    label: str = "ladybug"
    density_pct: float = 25.0


class PestConfigReq(BaseModel):
    auto_spray_enabled: Optional[bool] = None
    spray_target: Optional[str] = None       # "AUTO_BY_CLASS" | "PUMP2" | "PUMP3" | "BOTH" | "BY_LEVEL"
    spray_pwm: Optional[int] = None          # 80..255
    spray_duration_sec: Optional[int] = None # 1..60
    cooldown_sec: Optional[int] = None       # 3..300
    alarm_on_high_pest: Optional[bool] = None


class TelemetryReq(BaseModel):
    mode: str = "OFFLINE"
    crop: str = "OT"
    temp: float = 0.0
    humid: float = 0.0
    lux: float = 0.0
    soil_adc: int = 0
    soil_pct: int = 0
    fan_pwm: int = 0
    pump_pwm: int = 0
    pump2: int = 0
    pump3: int = 0
    buzzer: int = 0
    wifi_ip: str = ""


@app.post("/api/iot/telemetry")
def receive_iot_telemetry(req: TelemetryReq):
    global http_last_seen, http_last_db_log, http_rx_count
    data = req.model_dump()
    now = time.time()
    should_log = False
    with http_lock:
        http_iot_state.clear()
        http_iot_state.update(data)
        http_last_seen = now
        http_rx_count += 1
        cmds = list(pending_commands)
        pending_commands.clear()
        if data.get("mode") == "OFFLINE" and not http_allow_auto:
            cmds = ["MANUAL", "PUMP:0", "FAN:0"] + cmds
        if now - http_last_db_log >= 5.0:
            http_last_db_log = now
            should_log = True

    if should_log:
        insert_sensor_log(data)

    return {"ok": True, "commands": cmds}


@app.get("/")
def serve_dashboard():
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/status")
def get_status():
    return {
        "iot": get_current_iot_snapshot(),
        "ai": ai_engine.status(),
        "alert": alert_mgr.get_state(),
    }


@app.get("/api/ports")
def get_ports():
    return {"ports": serial_mgr.list_ports()}


@app.post("/api/connect")
def connect_port(req: ConnectReq):
    ok, msg = serial_mgr.connect(req.port)
    return {"ok": ok, "message": msg}


@app.post("/api/disconnect")
def disconnect_port():
    serial_mgr.disconnect()
    return {"ok": True, "message": "Da ngat ket noi"}


@app.post("/api/command")
def send_command(req: CommandReq):
    ok, msg = cmd_bus.send_command(req.cmd, source="WEB_HMI")
    return {"ok": ok, "message": msg}


@app.post("/api/crop")
def set_crop(req: CropReq):
    ai_engine.set_crop("OT")
    cmd_bus.send_command("CROP:OT", source="WEB_HMI")
    return {"ok": True, "crop": "OT"}


@app.post("/api/camera/toggle")
def toggle_camera(req: CameraReq):
    ai_engine.set_camera_enabled(req.enabled)
    return {"ok": True, "camera_enabled": req.enabled}


@app.post("/api/camera/select")
def select_camera(req: CameraSelectReq):
    ai_engine.set_camera_index(req.index)
    return {"ok": True, "camera_index": req.index}


@app.get("/api/camera/list")
def list_cameras():
    return {"cameras": ai_engine.list_usb_cameras()}


@app.post("/api/camera/source")
def set_camera_source(req: CameraSourceReq):
    ai_engine.set_camera_source(req.source)
    return {"ok": True, "source": req.source}


@app.get("/api/video_feed")
def video_feed():
    return StreamingResponse(
        ai_engine.mjpeg_generator(),
        media_type="multipart/x-mixed-replace; boundary=frame",
    )


@app.get("/api/camera/snapshot")
def camera_snapshot():
    import cv2

    frame = ai_engine.get_frame()
    ok, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 85])
    if not ok:
        return Response(status_code=500, content=b"Khong the ma hoa anh")
    return Response(content=buf.tobytes(), media_type="image/jpeg")


@app.get("/api/summary")
def get_summary():
    ai_items = get_recent_ai_events(5)
    action_items = get_recent_action_logs(5)
    return {
        "iot": get_current_iot_snapshot(),
        "ai": ai_engine.status(),
        "recent_ai_events": ai_items,
        "recent_actions": action_items,
    }


@app.get("/api/harvest/advice")
def harvest_advice():
    iot = get_current_iot_snapshot()
    crop = "OT"
    temp = float(iot.get("temp", 0.0))
    humid = float(iot.get("humid", 0.0))
    lux = float(iot.get("lux", 0.0))
    soil_pct = int(iot.get("soil_pct", 0))

    score = 100
    notes = []

    if not (24.0 <= temp <= 32.0):
        score -= 25
        notes.append(f"Nhiet do ({temp:.1f}C) ngoai nguong toi uu 24-32C")
    if humid > 82.0:
        score -= 25
        notes.append(f"Do am KK cao ({humid:.1f}% > 82%), de phat sinh nam moc")
    if soil_pct < 35:
        score -= 25
        notes.append(f"Do am dat thap ({soil_pct}% < 35%), can tuoi nuoc")
    if lux < 200:
        score -= 15
        notes.append(f"Anh sang hoi thap ({lux:.0f} lux) cho cay Ot")

    score = max(0, score)
    ready = score >= 75
    return {
        "crop": crop,
        "ready_to_harvest": ready,
        "environment_score": score,
        "status": "DAT_CHUAN" if ready else "CAN_DIEU_CHINH",
        "advice": "Moi truong dat chuan, san sang thu hoach!" if not notes else "; ".join(notes),
        "metrics": {"temp": temp, "humid": humid, "lux": lux, "soil_pct": soil_pct},
    }


@app.post("/api/ai/detect")
def ai_detect():
    result = ai_engine.run_detection(cmd_bus)
    return {"ok": True, "result": result}


@app.post("/api/ai/detect-image")
async def ai_detect_image(file: UploadFile = File(...)):
    data = await file.read()
    result = ai_engine.detect_uploaded_image(data, cmd_bus)
    return {"ok": True, "result": result}


@app.post("/api/ai/simulate")
def ai_simulate(req: SimulateAIReq):
    result = ai_engine.run_detection(
        cmd_bus,
        simulate_label=req.label,
        simulate_density=req.density_pct,
    )
    return {"ok": True, "result": result}


@app.get("/api/ai/pest-config")
def get_ai_pest_config():
    return {"ok": True, "config": ai_engine.get_pest_config()}


@app.post("/api/ai/pest-config")
def update_ai_pest_config(req: PestConfigReq):
    cfg = ai_engine.update_pest_config(req.model_dump(exclude_none=True))
    return {"ok": True, "message": "Da cap nhat cau hinh phun thuoc khi thay sau bo", "config": cfg}


@app.post("/api/ai/pest-spray-test")
def test_ai_pest_spray():
    dec = ai_engine.trigger_test_spray(cmd_bus)
    return {"ok": True, "message": dec["action"], "decision": dec}


@app.post("/api/ai/reload-model")
def reload_ai_model():
    info = ai_engine.reload_model()
    return {"ok": True, **info}


# ============================================================
# MOBILE PUSH NOTIFICATION & CANH BAO LEO THANG (L1 -> L2 -> L3)
# ============================================================
class AlertConfigReq(BaseModel):
    enabled: Optional[bool] = None
    zone_name: Optional[str] = None
    camera_name: Optional[str] = None
    confirm_delay_sec: Optional[int] = None
    level2_delay_sec: Optional[int] = None
    level3_delay_sec: Optional[int] = None
    repeat_interval_sec: Optional[int] = None
    clear_reset_sec: Optional[int] = None
    default_ack_snooze_min: Optional[int] = None
    security_phone: Optional[str] = None


class AlertAckReq(BaseModel):
    action: str = "ack"  # "ack" | "snooze_30m" | "resolved" | "ignore" | "call_security"
    snooze_minutes: Optional[int] = None


class RegisterPushDeviceReq(BaseModel):
    device_token: str
    platform: str = "android"  # "android" | "ios" | "web"
    user_name: str = ""


class AlertSimulateReq(BaseModel):
    level: int = 1
    label: str = "ladybug"


@app.get("/api/alerts/state")
def get_alerts_state():
    return {"ok": True, **alert_mgr.get_state()}


@app.get("/api/alerts/history")
def get_alerts_history(limit: int = 30):
    return {"items": alert_mgr.get_history(limit)}


@app.get("/api/alerts/config")
def get_alerts_config():
    return {"ok": True, "config": alert_mgr.get_config()}


@app.post("/api/alerts/config")
def update_alerts_config(req: AlertConfigReq):
    cfg = alert_mgr.update_config(req.model_dump(exclude_none=True))
    return {"ok": True, "message": "Da cap nhat cau hinh canh bao leo thang", "config": cfg}


@app.post("/api/alerts/acknowledge")
def acknowledge_alert(req: AlertAckReq):
    return alert_mgr.acknowledge(action=req.action, snooze_minutes=req.snooze_minutes)


@app.post("/api/alerts/register-device")
def register_push_device(req: RegisterPushDeviceReq):
    return upsert_push_device(req.device_token, req.platform, req.user_name)


@app.get("/api/alerts/devices")
def get_registered_push_devices():
    return {"items": list_push_devices()}


@app.post("/api/alerts/simulate")
def simulate_alert(req: AlertSimulateReq):
    frame = ai_engine._last_frame.copy() if ai_engine._last_frame is not None else None
    payload = alert_mgr.simulate_level(level=req.level, label=req.label, frame=frame)
    return {"ok": True, "notification": payload, "state": alert_mgr.get_state()}


@app.get("/api/history/sensors")
def history_sensors(limit: int = 30):
    return {"items": get_recent_sensor_logs(limit)}


@app.get("/api/history/ai")
def history_ai(limit: int = 20):
    return {"items": get_recent_ai_events(limit)}


@app.get("/api/history/actions")
def history_actions(limit: int = 20):
    return {"items": get_recent_action_logs(limit)}


class SprayWaterLogReq(BaseModel):
    action_type: str  # "TUOI_NUOC" | "PHUN_THUOC" | "XIT_DUOI"
    pump_name: str    # "BOM_1" | "BOM_2" | "BOM_3"
    crop: str = "OT"  # Chi su dung Cay Ot (OT)
    pwm_value: int = 200
    duration_sec: int = 10
    source: str = "WEB_HMI"
    note: str = ""


@app.post("/api/spray-water/logs")
def create_spray_water_log(req: SprayWaterLogReq):
    new_id = insert_irrigation_spray_log(
        action_type=req.action_type,
        pump_name=req.pump_name,
        crop=req.crop,
        pwm_value=req.pwm_value,
        duration_sec=req.duration_sec,
        source=req.source,
        note=req.note,
    )
    return {"ok": new_id > 0, "id": new_id}


@app.get("/api/spray-water/logs")
def list_spray_water_logs(
    page: int = 1,
    page_size: int = 10,
    action_type: Optional[str] = None,
    pump_name: Optional[str] = None,
    crop: Optional[str] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
):
    return query_irrigation_spray_logs(
        page=page,
        page_size=page_size,
        action_type=action_type,
        pump_name=pump_name,
        crop=crop,
        from_date=from_date,
        to_date=to_date,
    )


class CreateUserReq(BaseModel):
    username: str
    password: str
    full_name: str
    email: str
    phone: str = ""
    role: str = "USER"  # "ADMIN" | "USER" | "VIEWER"


class UpdateRoleReq(BaseModel):
    role: str
    full_name: Optional[str] = None


def require_admin(request: Request) -> Dict[str, Any]:
    auth = request.headers.get("Authorization", "")
    token = auth.replace("Bearer ", "").strip() if auth.startswith("Bearer ") else request.query_params.get("token", "")
    user = active_tokens.get(token)
    if not user or user.get("role") != "ADMIN":
        raise HTTPException(status_code=403, detail="Yeu cau quyen ADMIN (gui kem token tu /api/auth/login)")
    return user


@app.get("/api/admin/users")
def admin_list_users(request: Request):
    require_admin(request)
    return {"items": list_users()}


@app.post("/api/admin/users")
def admin_create_user(req: CreateUserReq, request: Request):
    require_admin(request)
    return create_user(req.username, req.password, req.full_name, req.email, req.phone, req.role)


@app.put("/api/admin/users/{user_id}/role")
def admin_update_role(user_id: int, req: UpdateRoleReq, request: Request):
    require_admin(request)
    return update_user_role(user_id, req.role, req.full_name)


@app.delete("/api/admin/users/{user_id}")
def admin_delete_user(user_id: int, request: Request):
    require_admin(request)
    return delete_user(user_id)


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await ws.accept()
    try:
        while True:
            await ws.send_json(
                {
                    "iot": get_current_iot_snapshot(),
                    "ai": ai_engine.status(),
                    "alert": alert_mgr.get_state(),
                }
            )
            await asyncio.sleep(0.5)
    except WebSocketDisconnect:
        pass


@app.websocket("/ws/alerts")
async def websocket_alerts(ws: WebSocket):
    await ws.accept()
    q = alert_mgr.subscribe()
    try:
        # Gui trang thai hien tai ngay khi App Mobile ket noi
        await ws.send_json({"event_type": "ALERT_STATE_SYNC", "state": alert_mgr.get_state()})
        while True:
            try:
                payload = await asyncio.to_thread(q.get, True, 20.0)
                await ws.send_json(payload)
            except Exception:
                # Heartbeat giu ket noi WebSocket on dinh tren Mobile
                await ws.send_json({"event_type": "HEARTBEAT", "state": alert_mgr.get_state()})
    except WebSocketDisconnect:
        pass
    finally:
        alert_mgr.unsubscribe(q)


@app.websocket("/ws/camera")
async def websocket_camera(ws: WebSocket):
    import base64
    import cv2

    await ws.accept()
    try:
        while True:
            frame = ai_engine.get_frame()
            ok, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 75])
            if ok:
                b64 = base64.b64encode(buf.tobytes()).decode("ascii")
                await ws.send_json({"image": f"data:image/jpeg;base64,{b64}"})
            await asyncio.sleep(0.08)
    except WebSocketDisconnect:
        pass
