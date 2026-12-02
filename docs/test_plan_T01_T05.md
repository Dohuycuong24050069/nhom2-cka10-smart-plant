# Kế hoạch Kiểm thử Nghiệm thu `T01 – T05` (`CKA10-13`)

| Mã Test | Hạng mục kiểm thử | Điều kiện đầu vào | Tiêu chí đạt (Pass Criteria) |
|:---:|---|---|---|
| **T01** | Giám sát môi trường & đồng bộ HMI/Web/Mobile | ESP32-S3 kết nối AHT20 (`0x38`), BH1750 (`0x23`), đất (`GPIO7`), OLED (`0x3C`) | Chu kỳ đọc `1s/lần`; giá trị hiển thị trên OLED, Web và Mobile khớp nhau |
| **T02** | Nhận diện sâu bệnh ớt & Cấp 1 / Cấp 2 | Mẫu sâu/bệnh cây ớt trước Camera AI | `mAP50 ≥ 88%`; Cấp 1 bật Bơm 1, Cấp 2 bật Bơm 2 trong `≤ 2.0s` |
| **T03** | Nhận diện bệnh giá đỗ & Quạt / Bơm 3 | Mẫu mốc trắng/thối nhũn giá đỗ + độ ẩm cao | Bật Quạt đối lưu & Bơm 3 phun dung dịch nano bạc trong `≤ 2.0s` |
| **T04** | Bùng phát dịch Cấp 3 (`≥ 70%`) | Nhiều sâu/bệnh vượt ngưỡng `≥ 70%` | Buzzer (`GPIO12`) kêu ngay lập tức + Mobile nhận Push Notification đỏ |
| **T05** | Ngắt khẩn cấp `BOOT` & Benchmark INT8 | Nhấn nút `BOOT (GPIO0)` khi bơm/quạt/còi đang chạy | `ALL OFF ≤ 0.1s`; Model INT8 `~5.4MB`, suy luận `< 35ms` |
