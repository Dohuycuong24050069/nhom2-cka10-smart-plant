# Hệ Thống Nhận Diện Bệnh Cây Và Hỗ Trợ Chăm Sóc Thông Minh (CK-A10)

- **Lớp:** `27TH02` | **Nhóm:** `Nhóm 2` | **Mã đề:** `CK-A10`
- **Giảng viên:** ThS. Dương Anh Tuấn | **Mentor:** Nguyễn Hợp Phố, Lê Quang Nhân
- **Thời gian thực hiện:** 6 tuần / 3 Sprint (`25/11/2026 – 05/01/2027`)

---

## 1. Thành viên & Phân công vai trò (Agile / Scrum)

| STT | MSSV | Họ và tên | Vai trò | Phụ trách chính |
|---:|:---:|---|---|---|
| 1 | `24050069` | **Đỗ Huy Cường** | Scrum Master / AI & Fuzzy | Quản lý Jira & Sprint; Dataset & YOLOv8-nano (INT8); Bộ suy luận mờ Fuzzy Logic 3 cấp độ |
| 2 | `24050068` | **Vương Đạt Kiến Phong** | BE & IoT | Phần cứng & Firmware ESP32-S3 (cảm biến, L298N, Relay, Buzzer, nút BOOT); Backend API, DB & WebSocket/FCM |
| 3 | `24050049` | **Hoàng Bá Bảo Tân** | FE / Mobile / HMI & QA | OLED SSD1306; Web Dashboard; Mobile App Flutter; chủ trì 5 ca kiểm thử `T01–T05` |

---

## 2. Cấu trúc thư mục dự án

```text
nhom2-cka10-smart-plant/
├── ai_fuzzy/               # YOLOv8-nano, INT8 ONNX/TFLite, Fuzzy Logic Engine, Camera service (Cường)
├── firmware_esp32/         # Firmware ESP32-S3 đọc AHT20, BH1750, đất GPIO7, điều khiển Quạt/3 Bơm/Buzzer (Phong)
├── backend_api/            # FastAPI / Node.js, PostgreSQL / SQLite, Serial Bridge, WebSocket, FCM (Phong)
├── web_dashboard/          # Web Dashboard hiển thị biểu đồ, camera bounding-box, điều khiển & lịch sử (Tân)
├── mobile_flutter/         # App Mobile Flutter giám sát từ xa, Push Notification & điều khiển (Tân)
├── docs/                   # Tài liệu nhãn AI, luật Fuzzy, Test Plan T01–T05, file CSV import Jira
└── .github/                # Pull Request template
```

---

## 3. Sơ đồ chân phần cứng ESP32-S3 (Tham chiếu chung)

| Thiết bị | Giao tiếp / Chân ESP32-S3 | Ghi chú |
|---|---|---|
| **AHT20 / DHT20** | I2C (`0x38`) — `SDA: GPIO8`, `SCL: GPIO9` | Nhiệt độ & độ ẩm không khí (`1s/lần`) |
| **BH1750** | I2C (`0x23`) — `SDA: GPIO8`, `SCL: GPIO9` | Cường độ ánh sáng (lux) |
| **OLED SSD1306 (128x64)** | I2C (`0x3C`) — `SDA: GPIO8`, `SCL: GPIO9` | Hiển thị chế độ Auto/Manual, cây Ớt/Giá đỗ, số đo, tải |
| **Cảm biến ẩm đất** | Analog ADC — `GPIO7` | Độ ẩm đất/giá thể |
| **Quạt DC 5V (L298N Kênh A)** | `ENA: GPIO17 (PWM)`, `IN1: GPIO16`, `IN2: GPIO15` | Làm mát, hong khô, đối lưu buồng giá đỗ |
| **Bơm 1 DC 5V (L298N Kênh B)** | `ENB: GPIO4 (PWM)`, `IN3: GPIO6`, `IN4: GPIO5` | Tưới ẩm & xịt nước xua đuổi côn trùng (**Cấp 1**) |
| **Bơm 2 DC 5V (Relay)** | `GPIO10` | Phun chế phẩm sinh học cây **Ớt** (**Cấp 2**) |
| **Bơm 3 DC 5V (Relay)** | `GPIO11` | Phun dung dịch nano bạc cây **Giá đỗ** (**Cấp 2**) |
| **Còi Buzzer 5V** | `GPIO12` | Báo động tại vườn khi mật độ sâu hại `≥ 70%` (**Cấp 3**) |
| **Nút BOOT** | `GPIO0` | Ngắt khẩn cấp cơ học (`ALL OFF ≤ 0.1s`) |

---

## 4. Quy ước Git & Jira

- **Nhánh chính:**
  - `main`: Phiên bản ổn định dùng để demo/nộp bài.
  - `dev`: Nhánh tích hợp chung của cả nhóm.
- **Nhánh tính năng:** `feat/<IssueKey>-<mo-ta-ngan>` (VD: `feat/CKA10-14-train-yolov8`).
- **Nhánh sửa lỗi:** `fix/<IssueKey>-<mo-ta-ngan>` (VD: `fix/CKA10-28-serial-reconnect`).
- **Commit message:** `[<IssueKey>] <Nội dung ngắn gọn>` (VD: `[CKA10-10] Doc AHT20 va BH1750 chu ky 1s`).
- **Pull Request:** Merge từ `feat/...` vào `dev`, gắn link Jira Issue và đính kèm ảnh/log test trước khi kéo thẻ sang `Done`.
