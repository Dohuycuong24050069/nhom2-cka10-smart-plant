import json
import threading
import time
from typing import Any, Dict, List, Tuple

import serial
import serial.tools.list_ports

from database import insert_action_log, insert_sensor_log

BAUD_RATE = 115200
DB_LOG_INTERVAL_SEC = 5.0


class SerialManager:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._ser = None
        self._connected = False
        self._port = ""
        self._target_port = ""
        self._want_connected = False
        self._last_reconnect_try = 0.0
        self._last_db_log = 0.0
        self._allow_esp_auto = False
        self._last_auto_suppress = 0.0
        self.latest: Dict[str, Any] = {
            "mode": "UART",
            "crop": "OT",
            "temp": 0.0,
            "humid": 0.0,
            "lux": 0.0,
            "soil_adc": 0,
            "soil_pct": 0,
            "fan_pwm": 0,
            "pump_pwm": 0,
            "pump2": 0,
            "pump3": 0,
            "buzzer": 0,
            "connected": False,
            "port": "",
            "rx_count": 0,
            "error": "",
        }
        self._thread = threading.Thread(target=self._reader_loop, daemon=True)
        self._thread.start()

    @staticmethod
    def list_ports() -> List[Dict[str, str]]:
        return [
            {"device": p.device, "description": p.description}
            for p in serial.tools.list_ports.comports()
        ]

    def auto_connect(self) -> Tuple[bool, str]:
        ports = list(serial.tools.list_ports.comports())
        if not ports:
            return False, "Khong tim thay cong COM nao"
        preferred = [
            p.device
            for p in ports
            if any(k in (p.description or "").upper() for k in ("CH343", "CH340", "USB", "ESP32", "UART"))
        ]
        target = preferred[0] if preferred else ports[0].device
        return self.connect(target)

    def _open_port_internal(self, port_name: str, is_reconnect: bool = False) -> Tuple[bool, str]:
        try:
            new_ser = serial.Serial()
            new_ser.port = port_name
            new_ser.baudrate = BAUD_RATE
            new_ser.timeout = 0.2
            new_ser.rtscts = False
            new_ser.dsrdtr = False
            # Giu DTR=False, RTS=False de khong kich hoat reset chip ESP32-S3 USB-Serial/JTAG khi mo cong COM
            new_ser.dtr = False
            new_ser.rts = False
            new_ser.open()
            # Chuyen ve che do MANUAL an toan ngay khi ket noi COM (khong reset trang thai bom/quat dang chay)
            try:
                new_ser.write(b"MANUAL\n")
            except Exception:
                pass
            with self._lock:
                self._ser = new_ser
                self._connected = True
                self._port = port_name
                self._target_port = port_name
                self._want_connected = True
                self._allow_esp_auto = False
                self._last_auto_suppress = time.time()
                self._last_rx_ts = 0.0
                self._opened_at = time.time()
                self.latest["connected"] = True
                self.latest["port"] = port_name
                if not is_reconnect:
                    self.latest["rx_count"] = 0
                self.latest["error"] = ""
            return True, f"Da ket noi {port_name}"
        except Exception as e:
            with self._lock:
                self._connected = False
                self.latest["connected"] = False
                self.latest["error"] = f"Chua mo duoc cong USB {port_name}: {e}"
            return False, str(e)

    def connect(self, port_name: str) -> Tuple[bool, str]:
        self.disconnect()
        with self._lock:
            self._target_port = port_name
            self._want_connected = True
        return self._open_port_internal(port_name, is_reconnect=False)

    def disconnect(self) -> None:
        with self._lock:
            cur = self._ser
            self._ser = None
            self._connected = False
            self._want_connected = False
            self._target_port = ""
            self.latest["connected"] = False
            self.latest["port"] = ""
            self.latest["error"] = ""
        if cur:
            try:
                cur.close()
            except Exception:
                pass

    def send_command(self, cmd: str, source: str = "WEB") -> Tuple[bool, str]:
        with self._lock:
            cur = self._ser
            is_conn = self._connected
        if not cur or not is_conn:
            return False, "Chua ket noi cong COM"
        try:
            clean = cmd.strip()
            upper = clean.upper()
            with self._lock:
                if upper == "AUTO":
                    self._allow_esp_auto = True
                elif upper in ("MANUAL", "ALL_OFF") or upper.startswith(
                    ("PUMP:", "PUMP2:", "PUMP3:", "M1:", "M2:", "FAN:", "BUZZER:")
                ):
                    self._allow_esp_auto = False
            cur.write((clean + "\n").encode("utf-8"))
            insert_action_log(source, clean)
            return True, f"Da gui: {clean}"
        except Exception as e:
            return False, str(e)

    def snapshot(self) -> Dict[str, Any]:
        with self._lock:
            snap = dict(self.latest)
            last_rx = getattr(self, "_last_rx_ts", 0.0)
            snap["serial_fresh"] = bool(self._connected and (time.time() - last_rx) < 5.0)
            return snap

    def _reader_loop(self) -> None:
        while True:
            with self._lock:
                cur = self._ser
                is_conn = self._connected

            if cur and is_conn:
                try:
                    raw = cur.readline()
                    if raw:
                        line = raw.decode("utf-8", errors="ignore").strip()
                        if line.startswith("{") and line.endswith("}"):
                            payload = json.loads(line)
                            now = time.time()
                            need_suppress_auto = False
                            with self._lock:
                                if (
                                    payload.get("mode") == "OFFLINE"
                                    and not self._allow_esp_auto
                                    and (now - self._last_auto_suppress) >= 1.5
                                ):
                                    self._last_auto_suppress = now
                                    need_suppress_auto = True
                                for k in (
                                    "mode",
                                    "crop",
                                    "temp",
                                    "humid",
                                    "lux",
                                    "soil_adc",
                                    "soil_pct",
                                    "fan_pwm",
                                    "pump_pwm",
                                    "pump2",
                                    "pump3",
                                    "buzzer",
                                    "wifi_ip",
                                ):
                                    if k in payload:
                                        self.latest[k] = payload[k]
                                self.latest["rx_count"] += 1
                                self.latest["error"] = ""
                                self._last_rx_ts = now
                                snap = dict(self.latest)
                            if need_suppress_auto:
                                try:
                                    cur.write(b"MANUAL\nPUMP:0\nFAN:0\n")
                                except Exception:
                                    pass
                            if now - self._last_db_log >= DB_LOG_INTERVAL_SEC:
                                self._last_db_log = now
                                insert_sensor_log(snap)
                    else:
                        # Neu cong COM bi treo/im lang > 8 giay khong nhan duoc du lieu -> tu dong dong va mo lai
                        with self._lock:
                            ref_ts = max(getattr(self, "_last_rx_ts", 0.0), getattr(self, "_opened_at", 0.0))
                            stale = (time.time() - ref_ts) > 8.0
                        if stale:
                            raise RuntimeError("Serial RX timeout (>8s)")
                except Exception:
                    with self._lock:
                        lost_port = self._port or self._target_port or "COM"
                        self._connected = False
                        self.latest["connected"] = False
                        self.latest["error"] = f"Mat tin hieu cap USB ({lost_port}) — Dang tu dong ket noi lai..."
                    try:
                        cur.close()
                    except Exception:
                        pass
                    with self._lock:
                        self._ser = None
            else:
                with self._lock:
                    want = self._want_connected
                    target = self._target_port
                    last_try = self._last_reconnect_try
                now = time.time()
                if want and target and (now - last_try) >= 2.0:
                    with self._lock:
                        self._last_reconnect_try = now
                    available = [p.device for p in serial.tools.list_ports.comports()]
                    if target in available:
                        self._open_port_internal(target, is_reconnect=True)
                time.sleep(0.15)
