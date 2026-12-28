# Tài liệu Tiểu luận Phần Frontend — Đề tài CK-A10 (Nhóm 2, Lớp 27TH02)

## 1. Sơ đồ luồng màn hình (Screen Flow)

```mermaid
flowchart LR
    Login["/login (Đăng nhập)"] -->|Thành công| Dash["/ (Tổng quan)"]
    Dash --> Ctrl["/control (Điều khiển)"]
    Dash --> Det["/detections (Nhận diện bệnh)"]
    Dash --> Spray["/spray-logs (Lịch sử phun)"]
    Dash --> Sens["/sensors (Cảm biến)"]
    Dash --> Rep["/reports (Báo cáo Excel/PDF)"]
    Dash --> Set["/settings (Cài đặt & User)"]
```

## 2. Sơ đồ tuần tự: Điều khiển bơm & Nhận cảnh báo AI

```mermaid
sequenceDiagram
    actor User as Người vận hành
    participant UI as Web Dashboard (React)
    participant API as REST / MockEngine
    participant WS as WebSocket /ws

    User->>UI: Nhấn Bật Bơm 2 (6s)
    UI->>User: Hiển thị ConfirmDialog xác nhận phun thuốc
    User->>UI: Xác nhận "Bắt đầu phun"
    UI->>API: POST /api/control/pump {id: 2, on: true, sec: 6}
    API-->>WS: Phát sự kiện control_state (pump2=true, remaining=6)
    WS-->>UI: Cập nhật DeviceCard, OLED 128x64 & hiện Toast
```

## 3. Bảng kiểm thử nghiệm thu giao diện (T01 – T05)

| Mã ca | Tên kịch bản | Các bước thực hiện trên Web | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| **T01** | Cập nhật cảm biến realtime & OLED | Đăng nhập -> Vào trang Tổng quan, quan sát 5 giây | Nhiệt độ, độ ẩm, lux, độ ẩm đất cập nhật mỗi 1s và khớp với widget OLED 128x64 | Đạt (trên Mock) |
| **T02** | Tưới tự động khi đất khô | Bấm `Mô phỏng sự cố` -> `T02: Đất khô (<35%)` | Độ ẩm đất giảm xuống 26.5%, Bơm 1 tự bật trong 5s rồi tự tắt, ghi 1 dòng vào Lịch sử phun | Đạt (trên Mock) |
| **T03** | Phát hiện bệnh trên cây ớt | Bấm `Mô phỏng sự cố` -> `T03: Bệnh thán thư ớt` | Camera hiện bounding-box màu đỏ + nhãn `Bệnh thán thư`, Toast cảnh báo, chỉ Bơm 2 chạy, log ghi độ trễ (ms) | Đạt (trên Mock) |
| **T04** | Nấm mốc giá đỗ & Khóa chéo | Bấm `Mô phỏng sự cố` -> `T04: Nấm mốc giá đỗ` | Chỉ Bơm 3 chạy + Quạt bật; vào trang Điều khiển thấy Bơm 2 bị khóa chéo | Đạt (trên Mock) |
| **T05** | Dừng khẩn cấp (E-STOP) | Nhấn nút đỏ `DỪNG KHẨN CẤP` trên thanh công cụ | Toàn bộ bơm và quạt tắt ngay lập tức, mọi nút điều khiển bị khóa cho đến khi bấm `GIẢI PHÓNG E-STOP` và xác nhận | Đạt (trên Mock) |
