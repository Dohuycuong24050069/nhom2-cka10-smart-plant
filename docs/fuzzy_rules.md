# Đặc tả Bộ Suy Luận Mờ Fuzzy Logic (`CKA10-9`)

## 1. Biến đầu vào (Inputs)
1. **Mật độ sâu bệnh (`pest_density`: `0 – 100%`)**
   - `Thấp (Low)`: `[0, 0, 15, 30]`
   - `Vừa (Medium)`: `[20, 40, 55, 70]`
   - `Nguy hiểm (High)`: `[65, 75, 100, 100]` (ngưỡng Cấp 3: `≥ 70%`)
2. **Độ ẩm không khí (`air_humidity`: `0 – 100%`)** từ cảm biến AHT20
   - `Khô (Dry)`: `[0, 0, 40, 55]`
   - `Bình thường (Normal)`: `[50, 65, 75, 85]`
   - `Ẩm cao (Humid)`: `[80, 90, 100, 100]`
3. **Ngữ cảnh nhận diện từ YOLOv8 & Hệ thống:**
   - `crop_type`: `OT` (Cây ớt) hoặc `GIA_DO` (Giá đỗ)
   - `pest_group`: `INSECT` (lớp `0..3`) hoặc `DISEASE` (lớp `4..7`)

## 2. Ma trận quyết định 3 cấp độ & Quạt

| Tình huống | Mật độ sâu bệnh | Hành động kích hoạt | Chân GPIO |
|---|---|---|---|
| Sạch bệnh | `< 10%` | Không phun/còi; chỉ bật Quạt nếu `air_humidity > 85%` | Quạt (`GPIO17/16/15`) |
| **Cấp 1 (Xua đuổi)** | `10% – 34%` & `INSECT` | Bật **Bơm 1** xịt tia nước rửa trôi côn trùng | `GPIO4/6/5` |
| **Cấp 2 (Cây ớt)** | `DISEASE` hoặc (`35% – 69%` & `OT`) | Bật **Bơm 2** phun chế phẩm sinh học cây ớt | `GPIO10` |
| **Cấp 2 (Giá đỗ)** | `DISEASE` hoặc (`35% – 69%` & `GIA_DO`) | Bật **Bơm 3** phun nano bạc + **Quạt** đối lưu | `GPIO11` + `GPIO17/16/15` |
| **Cấp 3 (Bùng phát)** | `≥ 70%` | Bật **Còi Buzzer** + Push Notification cảnh báo đỏ | `GPIO12` + FCM |
