# Đặc tả Bộ Nhãn Nhận Diện Sâu Bệnh AI (`CKA10-2`)

## 1. Danh sách 8 lớp chuẩn (YOLO Format)

| Class ID | Tên nhãn (`data.yaml`) | Đối tượng cây | Mô tả đặc trưng nhận diện | Cấp độ xử lý gợi ý |
|:---:|---|---|---|---|
| `0` | `bo_tri` | Cây ớt | Kích thước rất nhỏ, thon dài, bám trên ngọn non/hoa làm xoăn lá | Cấp 1 (Bơm 1) / Cấp 2 (Bơm 2) |
| `1` | `rep_muoi` | Cây ớt | Sống thành cụm màu xanh/đen dưới mặt lá, chồi non | Cấp 1 (Bơm 1) / Cấp 2 (Bơm 2) |
| `2` | `bo_phan_trang` | Cây ớt | Chấm trắng rất nhỏ dạng phấn bám mặt dưới lá | Cấp 1 (Bơm 1) / Cấp 2 (Bơm 2) |
| `3` | `sau_khoang` | Cây ớt | Thân sâu rõ trên bề mặt lá, gặm khuyết phiến lá | Cấp 1 (Bơm 1) / Cấp 2 (Bơm 2) |
| `4` | `than_thu` | Cây ớt | Vết đốm tròn lõm đồng tâm màu nâu/đen trên trái và lá ớt | Cấp 2 (Bơm 2) |
| `5` | `dom_la_vi_khuan` | Cây ớt | Đốm nâu sẫm có quầng vàng xung quanh trên lá ớt | Cấp 2 (Bơm 2) |
| `6` | `nam_moc_trang` | Giá đỗ | Lớp tơ nấm màu trắng (*Rhizopus*) phủ trên thân/rễ/hạt giá | Cấp 2 (Bơm 3) + Quạt |
| `7` | `thoi_nhun` | Giá đỗ | Thân/gốc mầm giá đỗ đổi màu thâm nâu, nhũn nước (*Erwinia*) | Cấp 2 (Bơm 3) + Quạt |

## 2. Quy chuẩn thu thập ảnh (`CKA10-8`)
- **Mục tiêu số lượng:** `1.500 – 2.000` ảnh gốc (`~180–250` ảnh/class) + `10–15%` ảnh nền khỏe (không gán box) để giảm báo động giả.
- **Tỉ lệ chia bộ dữ liệu:** `70% Train / 20% Val / 10% Test`.
- **Khoảng cách chụp:** `20 – 40 cm` đúng theo góc lắp đặt Camera USB HD tại mô hình thực tế.
- **Tiêu chí nghiệm thu AI:** `mAP50 ≥ 88%`, `Precision ≥ 85%`, `Recall ≥ 85%`, suy luận INT8 `< 35ms`.
