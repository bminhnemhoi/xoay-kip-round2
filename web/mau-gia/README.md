# Số giả cho chế độ `pnpm mau`

Đây là **số mẫu** để làm giao diện khi API chưa chạy, **không dùng làm kết quả hay bằng chứng**. Vài số chính của SME0009 và SME1091 (mức thiếu, mức đệm, nhu cầu; thêm hóa đơn lớn ở SME0009) và nhu cầu của SME0144 lấy theo tài liệu đề và spec trong repo nên trùng với hồ sơ thật của BTC; chi phí định kỳ tháng suy ngược từ mức đệm. Mức thiếu của SME0144 và mọi số chính của SME0007 **khác số thật**, sẽ đổi khi nối API. Phần còn lại, gồm tên, số dư từng tuần, hợp đồng và báo giá, do người viết tự đặt. Không tệp nào ở đây được sinh từ dataset.

- Chạy: `pnpm mau` (Vite chế độ `mau`, cổng in ra trong terminal). Không chạy với `pnpm build`: bản build thật không chứa thư mục này.
- Phục vụ ở `/api/...` bằng plugin nhỏ trong `../vite.config.ts`: đồng ý, lời hứa, duyệt và nhật ký giữ trong bộ nhớ, mất khi tắt server.
- Sinh lại JSON: `node mau-gia/sinh.mjs` từ thư mục `web/`.

## Tình huống đã phủ

| Mã | Thiếu thực tế | Đệm | Nhu cầu | Kết luận | Khuyến nghị | Đọc tin "Cho chậm 7 ngày, thêm 1%" |
|---|---|---|---|---|---|---|
| SME0009 | 4.960 triệu | 345,8 triệu | 5.306 triệu | có thể vay (0/5) | vay P-MB-WC | trả giá |
| SME1091 | 3.158 triệu | 876,867 triệu | 4.035 triệu | có thể vay (1/5) | vay P-VPB-FACT (chỉ VPBank) | trả giá |
| SME0007 | 1.240 triệu | 84 triệu | 1.324 triệu | không nên vay (3/5) | không vay, việc thay thế | chuyển RM |
| SME0144 | 507,333 triệu | 102,667 triệu | 610 triệu | có thể vay (1/5) | giãn nợ, chưa có nguồn trả nợ có tên | nhận |

- **Nên vay:** SME0009, SME1091.
- **Không nên vay:** SME0007. Trong `phuong_an` không có dòng `loai: "vay"` nào ứng với lời khuyên; hạng 1 là cách không vay `GN-30`, và `khuyen_nghi.hanh_dong = "khong_vay"`.
- **Giãn nợ:** SME0144 có hai kênh vay đều trễ, nên khuyến nghị `gian_no`; giá trần 30 ngày chỉ RM thấy.
- **VPBank không đứng đầu:** SME0009 xếp hạng 1 là P-MB-WC, `vpbank_gan_nhat` là P-VPB-LIMIT, chênh chi phí 8.947.516 đồng. SME0144 xếp hạng 1 theo bảng là GN-30; VPBank gần nhất so với khoản vay tốt nhất là P-VPB-OD-HDDT, rẻ hơn P-NV-FAST 9.133.288 đồng nhưng về muộn hơn.

## Quan hệ giữa các con số

- Đủ 26 tuần; `dong_tien.so_du_cuoi_tuan` bằng `phan_tich.tuan[].so_du`; `thu − chi` từng tuần cộng dồn ra đúng số dư.
- `thieu_thuc_te = max(0, −so_du_thap_nhat)`, `muc_dem = làm tròn nghìn max(14/30 × chi phí vận hành tháng, 30 triệu)`, `nhu_cau = làm tròn lên triệu (muc_dem − so_du_thap_nhat)`.
- `tong_chi_phi` của phương án vay = `so_tien × (lãi năm × số ngày / 365 + phí)`; mọi số có mã trong `phep-tinh.json` và trường `ma_phep_tinh`.
- `plan_hash` là SHA-256 của JSON kế hoạch đã sắp khóa. Xác nhận lời hứa thì kế hoạch tính lại (hạn hóa đơn mới, nhu cầu mới) và `plan_hash` đổi; bỏ lời hứa thì quay lại.

## Tệp

- `SME0009.json`, `SME1091.json`, `SME0007.json`, `SME0144.json` — kế hoạch theo `contracts/api.md`.
- `danh-sach.json` — 11 khách cho `GET /viec-hom-nay`, xếp theo hạn, không có nhóm nợ CIC. API mẫu chỉ trả 4 khách có tệp hồ sơ, để khách nào cũng mở được.
- `phep-tinh.json` — sổ phép tính theo hồ sơ cho `GET /ho-so/{sme_id}/phep-tinh/{ma}`.
- `doc-tin.json` — kết quả đọc tin mẫu theo hồ sơ.
- `nhat-ky.json` — nhật ký ban đầu (một dòng mở hồ sơ).
- `du-lieu.mjs`, `lib.mjs`, `tinh.mjs`, `sinh.mjs` — mã sinh lại các tệp trên.
