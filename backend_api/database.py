import hashlib
import os
from datetime import datetime
from typing import Any, Dict, List, Optional

import pymysql
from pymysql.cursors import DictCursor

MYSQL_HOST = os.getenv("MYSQL_HOST", "127.0.0.1")
MYSQL_PORT = int(os.getenv("MYSQL_PORT", "3306"))
MYSQL_USER = os.getenv("MYSQL_USER", "smartgarden")
MYSQL_PASSWORD = os.getenv("MYSQL_PASSWORD", "P@123456")
MYSQL_DATABASE = os.getenv("MYSQL_DATABASE", "smartgarden")


def get_conn(use_db: bool = True):
    kwargs: Dict[str, Any] = {
        "host": MYSQL_HOST,
        "port": MYSQL_PORT,
        "user": MYSQL_USER,
        "password": MYSQL_PASSWORD,
        "charset": "utf8mb4",
        "cursorclass": DictCursor,
        "autocommit": True,
        "connect_timeout": 3,
    }
    if use_db:
        kwargs["database"] = MYSQL_DATABASE
    return pymysql.connect(**kwargs)


def init_db() -> None:
    try:
        conn = get_conn(use_db=False)
        with conn.cursor() as cur:
            cur.execute(
                f"CREATE DATABASE IF NOT EXISTS `{MYSQL_DATABASE}` "
                "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
            )
        conn.close()

        conn = get_conn(use_db=True)
        with conn.cursor() as cur:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS sensor_logs (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    created_at DATETIME NOT NULL,
                    mode VARCHAR(32),
                    crop VARCHAR(32),
                    temp FLOAT,
                    humid FLOAT,
                    lux FLOAT,
                    soil_adc INT,
                    soil_pct INT,
                    fan_pwm INT,
                    pump_pwm INT,
                    pump2 INT DEFAULT 0,
                    pump3 INT DEFAULT 0,
                    buzzer TINYINT DEFAULT 0
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                """
            )
            for col_sql in (
                "ALTER TABLE sensor_logs MODIFY COLUMN pump2 INT DEFAULT 0",
                "ALTER TABLE sensor_logs MODIFY COLUMN pump3 INT DEFAULT 0",
            ):
                try:
                    cur.execute(col_sql)
                except Exception:
                    pass
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS ai_events (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    created_at DATETIME NOT NULL,
                    crop VARCHAR(32) NOT NULL,
                    label VARCHAR(128) NOT NULL,
                    confidence FLOAT NOT NULL,
                    density_pct FLOAT NOT NULL,
                    severity_level INT NOT NULL,
                    action_taken VARCHAR(255) NOT NULL,
                    image_path VARCHAR(255)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS action_logs (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    created_at DATETIME NOT NULL,
                    source VARCHAR(64) NOT NULL,
                    command VARCHAR(128) NOT NULL,
                    detail VARCHAR(255)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    username VARCHAR(64) NOT NULL UNIQUE,
                    password_hash VARCHAR(128) NOT NULL,
                    full_name VARCHAR(128) NOT NULL,
                    email VARCHAR(128) DEFAULT '',
                    phone VARCHAR(32) DEFAULT '',
                    role VARCHAR(32) NOT NULL DEFAULT 'USER',
                    created_at DATETIME NOT NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                """
            )
            for col_sql in (
                "ALTER TABLE users ADD COLUMN email VARCHAR(128) DEFAULT ''",
                "ALTER TABLE users ADD COLUMN phone VARCHAR(32) DEFAULT ''",
            ):
                try:
                    cur.execute(col_sql)
                except Exception:
                    pass
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS irrigation_spray_logs (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    created_at DATETIME NOT NULL,
                    action_type VARCHAR(32) NOT NULL,
                    pump_name VARCHAR(32) NOT NULL,
                    crop VARCHAR(32) NOT NULL,
                    pwm_value INT NOT NULL DEFAULT 0,
                    duration_sec INT NOT NULL DEFAULT 0,
                    source VARCHAR(64) NOT NULL DEFAULT 'WEB_HMI',
                    note VARCHAR(255)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS alert_notifications (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    created_at DATETIME NOT NULL,
                    incident_id VARCHAR(64) NOT NULL,
                    alert_level INT NOT NULL,
                    severity VARCHAR(32) NOT NULL,
                    title VARCHAR(255) NOT NULL,
                    body TEXT NOT NULL,
                    label VARCHAR(128) DEFAULT '',
                    zone_name VARCHAR(128) DEFAULT '',
                    camera_name VARCHAR(128) DEFAULT '',
                    snapshot_url VARCHAR(255) DEFAULT '',
                    actions_json VARCHAR(512) DEFAULT '[]',
                    status VARCHAR(32) NOT NULL DEFAULT 'SENT',
                    ack_action VARCHAR(64) DEFAULT ''
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS push_devices (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    created_at DATETIME NOT NULL,
                    updated_at DATETIME NOT NULL,
                    device_token VARCHAR(512) NOT NULL UNIQUE,
                    platform VARCHAR(32) NOT NULL DEFAULT 'android',
                    user_name VARCHAR(128) DEFAULT ''
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                """
            )
            cur.execute("SELECT COUNT(*) AS cnt FROM users")
            if cur.fetchone()["cnt"] == 0:
                pw_hash = hashlib.sha256("123456".encode("utf-8")).hexdigest()
                cur.execute(
                    "INSERT INTO users (username, password_hash, full_name, role, created_at) VALUES (%s, %s, %s, %s, %s)",
                    ("admin", pw_hash, "Quan tri vien", "ADMIN", datetime.now().strftime("%Y-%m-%d %H:%M:%S")),
                )
        conn.close()
        print(f"[MySQL] Da ket noi va khoi tao CSDL `{MYSQL_DATABASE}` tai {MYSQL_HOST}:{MYSQL_PORT}")
    except Exception as e:
        print(f"[MySQL] Canh bao chua ket noi duoc MySQL ({MYSQL_HOST}:{MYSQL_PORT}): {e}")


def insert_sensor_log(data: Dict[str, Any]) -> None:
    try:
        conn = get_conn()
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO sensor_logs
                (created_at, mode, crop, temp, humid, lux, soil_adc, soil_pct, fan_pwm, pump_pwm, pump2, pump3, buzzer)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                    data.get("mode", "OFFLINE"),
                    data.get("crop", "OT"),
                    float(data.get("temp", 0.0)),
                    float(data.get("humid", 0.0)),
                    float(data.get("lux", 0.0)),
                    int(data.get("soil_adc", 0)),
                    int(data.get("soil_pct", 0)),
                    int(data.get("fan_pwm", 0)),
                    int(data.get("pump_pwm", 0)),
                    int(data.get("pump2", 0)),
                    int(data.get("pump3", 0)),
                    int(data.get("buzzer", 0)),
                ),
            )
        conn.close()
    except Exception as e:
        print(f"[MySQL] Loi insert_sensor_log: {e}")


def insert_ai_event(
    crop: str,
    label: str,
    confidence: float,
    density_pct: float,
    severity_level: int,
    action_taken: str,
    image_path: Optional[str] = None,
) -> int:
    try:
        conn = get_conn()
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO ai_events
                (created_at, crop, label, confidence, density_pct, severity_level, action_taken, image_path)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                    crop,
                    label,
                    float(confidence),
                    float(density_pct),
                    int(severity_level),
                    action_taken,
                    image_path or "",
                ),
            )
            last_id = cur.lastrowid
        conn.close()
        return last_id
    except Exception as e:
        print(f"[MySQL] Loi insert_ai_event: {e}")
        return 0


_SOURCE_LABELS = {
    "WEB_HMI": "Điều khiển trên Web/App",
    "WEB": "Điều khiển trên Web/App",
    "MOBILE": "Điều khiển trên App",
    "APP": "Điều khiển trên App",
    "AI_LIVE_SPRAY": "AI tự động phun thuốc",
    "AI_PEST": "AI tự động phun thuốc",
    "AI_DETECT": "AI phát hiện & xử lý",
    "AI_FUZZY": "AI tự động xử lý",
    "AI_AUTO_STOP": "Hệ thống tự tắt sau khi phun",
    "AI_CONFIG": "Cập nhật cài đặt AI",
    "AI_SIMULATE": "Kiểm tra hệ thống AI",
    "WEB_TEST_SPRAY": "Chạy thử phun thuốc",
    "SYSTEM": "Hệ thống tự động",
}


def humanize_source(source: str) -> str:
    key = (source or "").strip().upper()
    return _SOURCE_LABELS.get(key, source or "Hệ thống")


def _pwm_percent_text(arg: str) -> Optional[int]:
    val = (arg or "").strip().upper()
    if val in ("OFF", "0"):
        return 0
    if val in ("ON", "1"):
        return 100
    try:
        n = max(0, min(255, int(val)))
        return 0 if n == 0 else max(1, round((n / 255.0) * 100))
    except Exception:
        return None


def humanize_command(command: str) -> str:
    raw = (command or "").strip()
    upper = raw.upper()
    if not upper:
        return "Không có lệnh"

    if upper == "ALL_OFF":
        return "Dừng khẩn cấp (Tắt tất cả máy bơm, quạt và còi)"
    if upper == "AUTO":
        return "Bật chế độ Tự động (tự tưới khi đất khô)"
    if upper == "MANUAL":
        return "Chuyển sang điều khiển thủ công (bật/tắt bằng tay)"
    if upper.startswith("CROP:"):
        return "Chọn cây trồng: Cây Ớt"

    motor_prefixes = (
        ("FAN:", "Quạt làm mát"),
        ("PUMP:", "Máy bơm tưới nước"),
        ("PUMP2:", "Máy bơm phun thuốc 1"),
        ("M1:", "Máy bơm phun thuốc 1"),
        ("PUMP3:", "Máy bơm phun thuốc 2"),
        ("M2:", "Máy bơm phun thuốc 2"),
    )
    for prefix, device_name in motor_prefixes:
        if upper.startswith(prefix):
            arg = upper[len(prefix):]
            pct = _pwm_percent_text(arg)
            if pct == 0:
                return f"Tắt {device_name}"
            if pct == 100:
                return f"Bật {device_name} (Công suất 100%)"
            if pct is not None:
                return f"Bật {device_name} (Tốc độ {pct}%)"
            return f"Điều chỉnh {device_name}"

    if upper.startswith("BUZZER:"):
        b_arg = upper[7:].strip()
        if b_arg in ("0", "OFF"):
            return "Tắt Còi báo động"
        if b_arg in ("DC", "ACTIVE"):
            return "Bật Còi báo động (Chế độ liên tục)"
        if b_arg in ("PIEZO", "4000"):
            return "Bật Còi báo động (Âm thanh cao)"
        return "Bật Còi báo động"

    return raw


def insert_action_log(source: str, command: str, detail: str = "") -> None:
    try:
        human_detail = detail or humanize_command(command)
        conn = get_conn()
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO action_logs (created_at, source, command, detail) VALUES (%s, %s, %s, %s)",
                (datetime.now().strftime("%Y-%m-%d %H:%M:%S"), source, command, human_detail),
            )
        conn.close()
    except Exception as e:
        print(f"[MySQL] Loi insert_action_log: {e}")


def _format_rows(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    for r in rows:
        if isinstance(r.get("created_at"), datetime):
            r["created_at"] = r["created_at"].strftime("%Y-%m-%d %H:%M:%S")
    return rows


def get_recent_sensor_logs(limit: int = 50) -> List[Dict[str, Any]]:
    try:
        conn = get_conn()
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM sensor_logs ORDER BY id DESC LIMIT %s", (int(limit),))
            rows = cur.fetchall()
        conn.close()
        return _format_rows(list(rows))
    except Exception:
        return []


def get_recent_ai_events(limit: int = 30) -> List[Dict[str, Any]]:
    try:
        conn = get_conn()
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM ai_events ORDER BY id DESC LIMIT %s", (int(limit),))
            rows = cur.fetchall()
        conn.close()
        return _format_rows(list(rows))
    except Exception:
        return []


def get_recent_action_logs(limit: int = 30) -> List[Dict[str, Any]]:
    try:
        conn = get_conn()
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM action_logs ORDER BY id DESC LIMIT %s", (int(limit),))
            rows = cur.fetchall()
        conn.close()
        formatted = _format_rows(list(rows))
        for r in formatted:
            raw_src = str(r.get("source") or "")
            raw_cmd = str(r.get("command") or "")
            r["raw_source"] = raw_src
            r["raw_command"] = raw_cmd
            r["source"] = humanize_source(raw_src)
            r["command"] = humanize_command(raw_cmd)
            if not r.get("detail"):
                r["detail"] = r["command"]
        return formatted
    except Exception:
        return []


def verify_user(username: str, password: str) -> Optional[Dict[str, Any]]:
    pw_hash = hashlib.sha256(password.encode("utf-8")).hexdigest()
    try:
        conn = get_conn()
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, username, full_name, role FROM users WHERE username=%s AND password_hash=%s LIMIT 1",
                (username.strip(), pw_hash),
            )
            row = cur.fetchone()
        conn.close()
        return dict(row) if row else None
    except Exception:
        # Fallback neu chua ket noi duoc MySQL
        if username.strip() == "admin" and password == "123456":
            return {"id": 1, "username": "admin", "full_name": "Quan tri vien", "role": "ADMIN"}
        return None


def insert_irrigation_spray_log(
    action_type: str,
    pump_name: str,
    crop: str = "OT",
    pwm_value: int = 0,
    duration_sec: int = 0,
    source: str = "WEB_HMI",
    note: str = "",
) -> int:
    try:
        conn = get_conn()
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO irrigation_spray_logs
                (created_at, action_type, pump_name, crop, pwm_value, duration_sec, source, note)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                    action_type,
                    pump_name,
                    crop,
                    int(pwm_value),
                    int(duration_sec),
                    source,
                    note,
                ),
            )
            last_id = cur.lastrowid
        conn.close()
        return last_id
    except Exception as e:
        print(f"[MySQL] Loi insert_irrigation_spray_log: {e}")
        return 0


def query_irrigation_spray_logs(
    page: int = 1,
    page_size: int = 10,
    action_type: Optional[str] = None,
    pump_name: Optional[str] = None,
    crop: Optional[str] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
) -> Dict[str, Any]:
    page = max(1, page)
    page_size = max(1, min(100, page_size))
    offset = (page - 1) * page_size

    conditions: List[str] = []
    params: List[Any] = []
    if action_type:
        conditions.append("action_type = %s")
        params.append(action_type)
    if pump_name:
        conditions.append("pump_name = %s")
        params.append(pump_name)
    if crop:
        conditions.append("crop = %s")
        params.append(crop)
    if from_date:
        conditions.append("created_at >= %s")
        params.append(f"{from_date} 00:00:00")
    if to_date:
        conditions.append("created_at <= %s")
        params.append(f"{to_date} 23:59:59")

    where_sql = ("WHERE " + " AND ".join(conditions)) if conditions else ""

    try:
        conn = get_conn()
        with conn.cursor() as cur:
            cur.execute(f"SELECT COUNT(*) AS total FROM irrigation_spray_logs {where_sql}", tuple(params))
            total = int(cur.fetchone()["total"])

            cur.execute(
                f"SELECT * FROM irrigation_spray_logs {where_sql} ORDER BY id DESC LIMIT %s OFFSET %s",
                tuple(params + [page_size, offset]),
            )
            rows = cur.fetchall()
        conn.close()
        total_pages = (total + page_size - 1) // page_size if total > 0 else 1
        return {
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": total_pages,
            "items": _format_rows(list(rows)),
        }
    except Exception as e:
        return {"total": 0, "page": page, "page_size": page_size, "total_pages": 1, "items": [], "error": str(e)}


def list_users() -> List[Dict[str, Any]]:
    try:
        conn = get_conn()
        with conn.cursor() as cur:
            cur.execute("SELECT id, username, full_name, email, phone, role, created_at FROM users ORDER BY id ASC")
            rows = cur.fetchall()
        conn.close()
        return _format_rows(list(rows))
    except Exception:
        return []


def create_user(
    username: str,
    password: str,
    full_name: str,
    email: str,
    phone: str = "",
    role: str = "USER",
) -> Dict[str, Any]:
    if not all([username.strip(), password.strip(), full_name.strip(), email.strip()]):
        return {"ok": False, "message": "Vui long nhap day du: username, password, full_name, email"}
    if len(password) < 6:
        return {"ok": False, "message": "Mat khau phai co it nhat 6 ky tu"}
    pw_hash = hashlib.sha256(password.encode("utf-8")).hexdigest()
    try:
        conn = get_conn()
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO users (username, password_hash, full_name, email, phone, role, created_at) "
                "VALUES (%s, %s, %s, %s, %s, %s, %s)",
                (
                    username.strip(),
                    pw_hash,
                    full_name.strip(),
                    email.strip(),
                    phone.strip(),
                    role.strip().upper(),
                    datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                ),
            )
            new_id = cur.lastrowid
        conn.close()
        return {"ok": True, "id": new_id}
    except Exception as e:
        return {"ok": False, "message": str(e)}


def update_user_role(user_id: int, role: str, full_name: Optional[str] = None) -> Dict[str, Any]:
    try:
        conn = get_conn()
        with conn.cursor() as cur:
            if full_name is not None:
                cur.execute(
                    "UPDATE users SET role=%s, full_name=%s WHERE id=%s",
                    (role.strip().upper(), full_name.strip(), int(user_id)),
                )
            else:
                cur.execute(
                    "UPDATE users SET role=%s WHERE id=%s",
                    (role.strip().upper(), int(user_id)),
                )
            affected = cur.rowcount
        conn.close()
        return {"ok": affected > 0, "updated": affected}
    except Exception as e:
        return {"ok": False, "message": str(e)}


def delete_user(user_id: int) -> Dict[str, Any]:
    try:
        conn = get_conn()
        with conn.cursor() as cur:
            cur.execute("DELETE FROM users WHERE id=%s", (int(user_id),))
            affected = cur.rowcount
        conn.close()
        return {"ok": affected > 0, "deleted": affected}
    except Exception as e:
        return {"ok": False, "message": str(e)}


def insert_alert_notification(payload: Dict[str, Any]) -> int:
    import json

    try:
        conn = get_conn()
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO alert_notifications
                (created_at, incident_id, alert_level, severity, title, body, label,
                 zone_name, camera_name, snapshot_url, actions_json, status, ack_action)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    payload.get("created_at") or datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                    str(payload.get("incident_id", "")),
                    int(payload.get("level", 1)),
                    str(payload.get("severity", "normal")),
                    str(payload.get("title", "")),
                    str(payload.get("body", "")),
                    str(payload.get("label", "")),
                    str(payload.get("zone_name", "")),
                    str(payload.get("camera_name", "")),
                    str(payload.get("snapshot_url", "")),
                    json.dumps(payload.get("actions", []), ensure_ascii=False),
                    str(payload.get("status", "SENT")),
                    "",
                ),
            )
            new_id = cur.lastrowid
        conn.close()
        return int(new_id)
    except Exception as e:
        print(f"[MySQL] Loi insert_alert_notification: {e}")
        return 0


def update_incident_alert_status(incident_id: str, status: str, ack_action: str = "") -> None:
    try:
        conn = get_conn()
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE alert_notifications SET status=%s, ack_action=%s WHERE incident_id=%s",
                (status, ack_action, incident_id),
            )
        conn.close()
    except Exception as e:
        print(f"[MySQL] Loi update_incident_alert_status: {e}")


def get_alert_notifications(limit: int = 30) -> List[Dict[str, Any]]:
    import json

    try:
        conn = get_conn()
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM alert_notifications ORDER BY id DESC LIMIT %s", (int(limit),))
            rows = list(cur.fetchall())
        conn.close()
        for r in rows:
            if isinstance(r.get("created_at"), datetime):
                r["created_at"] = r["created_at"].strftime("%Y-%m-%d %H:%M:%S")
            try:
                r["actions"] = json.loads(r.get("actions_json") or "[]")
            except Exception:
                r["actions"] = []
        return rows
    except Exception:
        return []


def upsert_push_device(device_token: str, platform: str = "android", user_name: str = "") -> Dict[str, Any]:
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    clean_tok = device_token.strip()
    if not clean_tok:
        return {"ok": False, "message": "device_token khong duoc rong"}
    try:
        conn = get_conn()
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO push_devices (created_at, updated_at, device_token, platform, user_name)
                VALUES (%s, %s, %s, %s, %s)
                ON DUPLICATE KEY UPDATE updated_at=%s, platform=%s, user_name=%s
                """,
                (
                    now_str,
                    now_str,
                    clean_tok[:512],
                    platform.strip().lower() or "android",
                    user_name.strip(),
                    now_str,
                    platform.strip().lower() or "android",
                    user_name.strip(),
                ),
            )
        conn.close()
        return {"ok": True, "device_token": clean_tok}
    except Exception as e:
        return {"ok": False, "message": str(e)}


def list_push_devices() -> List[Dict[str, Any]]:
    try:
        conn = get_conn()
        with conn.cursor() as cur:
            cur.execute("SELECT id, platform, user_name, updated_at, LEFT(device_token, 24) AS token_preview FROM push_devices ORDER BY id DESC")
            rows = list(cur.fetchall())
        conn.close()
        for r in rows:
            if isinstance(r.get("updated_at"), datetime):
                r["updated_at"] = r["updated_at"].strftime("%Y-%m-%d %H:%M:%S")
        return rows
    except Exception:
        return []
