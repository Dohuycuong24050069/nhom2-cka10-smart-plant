# Hướng dẫn tích hợp API Nhận diện AI YOLOv11 (`best (6).pt`) cho Frontend

## 1. Chuẩn bị ở Backend
- Mô hình **YOLOv11n** mới nhất đã được đặt tại: `d:\SmartGarden1\backend\models\best (6).pt` (Backend tự động ưu tiên nạp file `.pt` mới nhất theo thời gian cập nhật).
- **5 lớp nhận diện trong `best (6).pt`**:
  - `0: Red Chili` (Quả ớt chín đỏ — khỏe)
  - `1: Green Chilli` (Quả ớt xanh — khỏe)
  - `2: ladybug` (Côn trùng / Sâu bọ gây hại)
  - `3: lacayotkhoe` (Lá cây ớt khỏe)
  - `4: laotbenh` (Lá ớt bị bệnh — **Lớp mới**)
- Đảm bảo đã cài thư viện `ultralytics`:
  ```powershell
  pip install ultralytics
  ```
- Chạy Backend:
  ```powershell
  cd d:\SmartGarden1\backend
  python -m uvicorn app:app --host 0.0.0.0 --port 8080
  ```

---

## 2. Các API nhận diện AI dành cho Frontend
*(Thay `127.0.0.1` bằng IP LAN của máy Backend, ví dụ `192.168.69.189`, nếu Frontend chạy ở máy khác.)*

> **Lưu ý thiết bị vườn (Chỉ sử dụng Cây Ớt — KHÔNG dùng Giá đỗ):**
> - **Bơm 1 (`PUMP` / `BOM_1`)**: Tưới nước sạch cho cây ớt.
> - **Bơm 2 (`PUMP2` / `BOM_2`)**: Phun thuốc sinh học diệt sâu bọ / trị bệnh cho cây ớt.
> - **Quạt đối lưu (`FAN`)**: Làm mát, giảm ẩm vườn cây ớt.
> - **Xóa bỏ hoàn toàn thẻ `Bơm 3 - Phun trị nấm/thối (Giá đỗ)`** trên Frontend vì dự án chỉ triển khai cho **Cây Ớt**.

### A. Nhận diện trực tiếp từ Camera đang stream
- **Endpoint**: `POST http://127.0.0.1:8080/api/ai/detect`
- **Body**: Không cần gửi gì.
- **Chức năng**: Chụp frame hiện tại từ Camera, chạy YOLOv11n (`best (6).pt`), vẽ bounding-box lên `/api/video_feed`, lưu ảnh bằng chứng vào `/captures/...`, ghi nhật ký vào bảng MySQL `ai_events`.

### B. Upload 1 ảnh từ máy tính/điện thoại để nhận diện
- **Endpoint**: `POST http://127.0.0.1:8080/api/ai/detect-image`
- **Body**: `multipart/form-data` với field `file` (ảnh `.jpg` / `.png`).

### C. Xem luồng Camera có vẽ sẵn khung nhận diện (Bounding Box)
- **MJPEG Stream**: `<img src="http://127.0.0.1:8080/api/video_feed" />`
- **Lịch sử AI đã lưu trong MySQL**: `GET http://127.0.0.1:8080/api/history/ai?limit=20`

---

## 3. Quy ước màu khung trên luồng Camera & Chú thích cho Frontend (Legend)
Trên luồng ảnh `/api/video_feed`, `/api/camera/snapshot` và ảnh lưu tại `/captures/...`, Backend **chỉ vẽ khung chữ nhật thuần (không vẽ chữ đè lên ảnh)** với **5 màu tách riêng cho 5 lớp**:
- **Khung xanh lá (`#22c55e`)**: Lá cây ớt khỏe (`lacayotkhoe`) — `counts.healthy_leaf`.
- **Khung cam (`#f97316`)**: Quả ớt đỏ chín (`Red Chili`) — `counts.red_chili`.
- **Khung xanh ngọc (`#06b6d4`)**: Quả ớt xanh (`Green Chilli`) — `counts.green_chili`.
- **Khung vàng (`#eab308`)**: Côn trùng / Sâu bọ gây hại (`ladybug`) — `counts.pest`.
- **Khung đỏ (`#ef4444`)**: Lá ớt bị bệnh (`laotbenh`) — `counts.disease`.

Trong cả WebSocket `WS /ws` (`data.ai.legend`, `data.ai.counts`) lẫn API `GET /api/status` và `POST /api/ai/detect`, Backend đều trả kèm `legend` và `counts` để Frontend hiển thị thanh chú thích bên dưới khung Camera:

```json
{
  "ok": true,
  "result": {
    "crop": "OT",
    "label": "ladybug",
    "confidence": 0.80,
    "density_pct": 25.0,
    "severity_level": 1,
    "action_taken": "Cap 1: Bat Bom 1 xit nuoc duoi con trung",
    "counts": {
      "healthy": 14,
      "pest": 1,
      "by_label": { "lacayotkhoe": 13, "Green Chilli": 1, "ladybug": 1 }
    },
    "legend": [
      {
        "key": "healthy",
        "color": "#22c55e",
        "name": "Khung xanh lá",
        "description": "Lá cây ớt khỏe & quả ớt (lacayotkhoe, Green Chilli, Red Chili)"
      },
      {
        "key": "pest",
        "color": "#eab308",
        "name": "Khung vàng",
        "description": "Côn trùng / Sâu bọ gây hại (ladybug)"
      }
    ],
    "image_url": "/captures/ai_20261209_104600.jpg",
    "model_status": "Da nap mo hinh YOLOv11: best (2) (1).pt",
    "timestamp": "10:46:00"
  }
}
```

### Đoạn JSX mẫu thanh Chú thích đặt dưới khung Camera cho Frontend (React):
```jsx
<div style={{ display: "flex", gap: 16, marginTop: 10, fontSize: 13 }}>
  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
    <span style={{ width: 14, height: 14, border: "2.5px solid #22c55e", borderRadius: 3, display: "inline-block" }} />
    <span><b>Khung xanh lá:</b> Lá khỏe &amp; Quả ớt ({ai?.counts?.healthy ?? 0})</span>
  </div>
  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
    <span style={{ width: 14, height: 14, border: "2.5px solid #eab308", borderRadius: 3, display: "inline-block" }} />
    <span><b>Khung vàng:</b> Côn trùng / Sâu bọ ({ai?.counts?.pest ?? 0})</span>
  </div>
</div>
```

---

## 4. Code mẫu cho Frontend (React / JavaScript)

### Gọi nhận diện từ Camera:
```javascript
async function detectFromCamera() {
  const res = await fetch("http://192.168.69.97:8080/api/ai/detect", {
    method: "POST",
  });
  const data = await res.json();
  if (data.ok) {
    console.log("Bệnh/Sâu:", data.result.label);
    console.log("Độ tin cậy:", data.result.confidence);
    console.log("Cấp độ:", data.result.severity_level);
    console.log("Hành động:", data.result.action_taken);
    console.log("Ảnh kết quả:", "http://192.168.69.97:8080" + data.result.image_url);
  }
}
```

### Gọi nhận diện bằng Upload file ảnh:
```javascript
async function detectUploadedImage(file) {
  const form = new FormData();
  form.append("file", file);

  const res = await fetch("http://192.168.69.97:8080/api/ai/detect-image", {
    method: "POST",
    body: form,
  });
  const data = await res.json();
  return data.result;
}
```

---

## 5. Kịch bản Thông báo Leo thang cho App Mobile & Frontend (0p → 3p → 5p → 10p)

Backend đã cài đặt sẵn state-machine cảnh báo tại `alert_manager.py` với đầy đủ độ trễ xác nhận, Cooldown, Acknowledge và nội dung Push Notification chuẩn kèm `snapshot_url`:

### A. Kịch bản thời gian & Cooldown đã cài đặt
1. **Xác nhận chống báo giả (`confirm_delay_sec = 8s`):** Phải thấy liên tục `5–10 giây` mới phát **Lần 1** (bỏ qua bóng cây, vật bay ngang).
2. **Lần 1 (0 phút — `severity: "normal"`):** Báo ngay kèm ảnh `snapshot_url`, nút `Xem Camera` | `Đã xử lý`.
3. **Lần 2 (Sau 3 phút — `severity: "attention"`):** Nếu chưa xử lý & đối tượng vẫn còn, nhắc lại kèm nút `Xem Camera` | `Tắt nhắc 5p` | `Tắt nhắc 10p`.
4. **Lần 3 (Sau 2 phút từ Lần 2 = 5 phút — `severity: "critical"`, `sound: "alarm"`, `vibration: "heavy"`):** Cảnh báo khẩn cấp, nút `Gọi bảo vệ` | `Đã xử lý`.
5. **Lần 4+ (Mỗi 10 phút):** Nhắc định kỳ đến khi khu vực trống hẳn hoặc quản lý xác nhận.
6. **Cơ chế Cooldown (`clear_reset_sec = 150s` = 2.5 phút):** Nếu đối tượng rời khung hình 10–20 giây rồi quay lại, hệ thống **gộp chung sự kiện cũ**, chỉ reset về `IDLE` khi trống hoàn toàn ít nhất `2–3 phút`.

### B. API & WebSocket dành cho App Mobile / Frontend
- **WebSocket realtime Push Notification:** `ws://192.168.69.189:8080/ws/alerts`
- **Lấy trạng thái hiện tại:** `GET /api/alerts/state`
- **Lịch sử thông báo đã gửi:** `GET /api/alerts/history?limit=30`
- **Xác nhận / Tạm dừng nhắc (Acknowledge / Snooze):** `POST /api/alerts/acknowledge`
  - **Đã tiếp nhận (3p):** `{"action": "ack", "snooze_minutes": 3}`
  - **Tắt nhắc 5p:** `{"action": "snooze_5m", "snooze_minutes": 5}`
  - **Tắt nhắc 10p:** `{"action": "snooze_10m", "snooze_minutes": 10}`
  - **Đã xử lý / Bỏ qua:** `{"action": "resolved"}`
- **Đăng ký token thiết bị Mobile:** `POST /api/alerts/register-device`
- **Test nhanh 3 cấp độ thông báo:** `POST /api/alerts/simulate` với `{"level": 1}` (0p), `{"level": 2}` (3p), `{"level": 3}` (5p)

### C. Cấu trúc JSON Push Notification mẫu trả về từ `/ws/alerts` & `/api/alerts/simulate`
```json
{
  "event_type": "ANIMAL_PEST_ALERT",
  "incident_id": "INC_20261226_083000",
  "level": 3,
  "severity": "critical",
  "sound": "alarm",
  "vibration": "heavy",
  "priority": "max",
  "title": "🚨 CẢNH BÁO: Động vật ở Vườn Cây Ớt - Khu A quá 5 phút!",
  "body": "Sự việc chưa được xử lý. Động vật vẫn đang hoạt động tại Vườn Cây Ớt - Khu A. Cần can thiệp ngay.",
  "actions": [
    { "id": "call_security", "label": "Gọi bảo vệ" },
    { "id": "resolved", "label": "Đã xử lý" }
  ],
  "snapshot_url": "/captures/alert_20261226_083000_a1b2.jpg",
  "elapsed_minutes": 5,
  "time_hhmm": "08:30"
}
```
