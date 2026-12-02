# Phân hệ Firmware ESP32-S3 (Vương Đạt Kiến Phong)

- Đọc AHT20 (`0x38`), BH1750 (`0x23`), cảm biến ẩm đất (`GPIO7`) chu kỳ `1s/lần`.
- Hiển thị OLED SSD1306 (`0x3C`, `SDA: GPIO8`, `SCL: GPIO9`).
- Điều khiển Quạt (`GPIO17/16/15`), Bơm 1 (`GPIO4/6/5`), Bơm 2 (`GPIO10`), Bơm 3 (`GPIO11`), Buzzer (`GPIO12`).
- Ngắt ngoài nút `BOOT (GPIO0)` đảm bảo `ALL OFF ≤ 0.1s`.
