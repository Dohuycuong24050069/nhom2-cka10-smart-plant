# Hợp đồng API & WebSocket — Hệ thống nhận diện bệnh cây và hỗ trợ chăm sóc thông minh (CK-A10)

> Tài liệu này định nghĩa chuẩn giao tiếp giữa **Frontend Web Dashboard (React)** và **Backend Server** (FastAPI / Node.js / MQTT Bridge). Khi `VITE_USE_MOCK=false`, Frontend sẽ gọi đúng các endpoint và lắng nghe các sự kiện WebSocket dưới đây.

## 1. Cấu trúc dữ liệu (Data Models)

### 1.1. Telemetry
```json
{
  "time": "2026-12-05T08:10:00.000Z",
  "temperature": 29.4,
  "humidity": 76.2,
  "lux": 640,
  "soil": 48.5,
  "fan": false,
  "pump1": false,
  "pump2": false,
  "pump3": false,
  "mode": "AUTO",
  "plant": "chili",
  "estop": false
}
```

### 1.2. Detection
```json
{
  "id": "det-1733129100",
  "time": "2026-12-05T08:10:00.000Z",
  "plant": "chili",
  "label": "than_thu",
  "confidence": 0.89,
  "bbox": [0.22, 0.30, 0.58, 0.72],
  "imageUrl": "https://...",
  "density": "medium"
}
```

### 1.3. SprayLog
```json
{
  "id": "log-1733129105",
  "time": "2026-12-05T08:10:05.000Z",
  "pump": 2,
  "seconds": 6,
  "reason": "Phát hiện Thán thư (89%) - Suy luận mờ Fuzzy",
  "mode": "AUTO",
  "triggeredBy": "Hệ thống Fuzzy AI",
  "latencyMs": 420
}
```

### 1.4. Alert
```json
{
  "id": "alt-1733129101",
  "time": "2026-12-05T08:10:01.000Z",
  "level": "danger",
  "message": "Phát hiện Thán thư trên cây ớt (độ tin cậy 89%)"
}
```

## 2. REST API Endpoints
- `POST /api/auth/login`
- `GET /api/telemetry?from=&to=`
- `GET /api/detections?plant=&label=&from=&to=`
- `GET /api/spray-logs?from=&to=`
- `GET /api/alerts`
- `GET / PUT /api/settings`
- `POST /api/control/pump` `{ id, on, sec }`
- `POST /api/control/fan` `{ on }`
- `POST /api/control/mode` `{ value }`
- `POST /api/control/plant` `{ value }`
- `POST /api/control/alloff` `{ estop }`

## 3. WebSocket `/ws`
Các sự kiện: `"telemetry"`, `"detection"`, `"alert"`, `"control_state"`.
