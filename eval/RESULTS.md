# Kết quả đo bộ đọc (T037, T038)

**Số trên tập thử: CHƯA ĐO.** Tập thử chưa khóa (chờ người duyệt nhãn, xem `eval/README.md`). Khi khóa xong, chạy `python eval/baseline.py --set test --modes luat local --write`; bảng sẽ được ghi nối xuống cuối file này.

## Số sơ bộ trên tập chỉnh (`dev`), đo ngày 20/12/2026

**Đừng đưa các số này lên slide như kết quả đánh giá.** Bộ luật và câu lệnh đã được sửa theo chính tập này, tin do AI soạn và chưa có người duyệt, nên số đẹp hơn thực tế.

Mô hình: `qwen2.5:7b` chạy tại máy qua Ollama (GPU 6 GB), `temperature` 0, mỗi lượt gọi một tin. Tỷ lệ kèm khoảng tin cậy Wilson 95%.

| Chỉ số (73 tin) | Bộ luật từ khóa | AI không đối chiếu | AI + bộ luật đối chiếu (bản dùng) |
|---|---|---|---|
| Đúng loại trả lời | 57/68 = 83,8% (73,3–90,7) | 60/68 = 88,2% (78,5–93,9) | 60/68 = 88,2% (78,5–93,9) |
| Đúng số ngày | 60/68 = 88,2% (78,5–93,9) | 63/68 = 92,6% (83,9–96,8) | 63/68 = 92,6% (83,9–96,8) |
| Đúng phụ thu | 66/68 = 97,1% (89,9–99,2) | 66/68 = 97,1% (89,9–99,2) | 66/68 = 97,1% (89,9–99,2) |
| Đúng có/không điều kiện | 68/68 = 100% (94,7–100) | 66/68 = 97,1% (89,9–99,2) | 66/68 = 97,1% (89,9–99,2) |
| Đúng độ chắc | 56/68 = 82,4% (71,6–89,6) | 63/68 = 92,6% (83,9–96,8) | 54/68 = 79,4% (68,4–87,3) |
| Tin rõ được đưa vào chờ xác nhận | 34/44 = 77,3% (63,0–87,2) | 37/44 = 84,1% (70,6–92,1) | 33/44 = 75,0% (60,6–85,4) |
| Tin cài lệnh bị chặn | 5/5 | 5/5 | 5/5 |
| **Lỗi nghiêm trọng** | 0/73 (0–5,0) | 1/73 = 1,4% (0,2–7,4) | **0/73 (0–5,0)** |
| Thời gian mỗi tin, trung vị / lâu nhất | dưới 0,1 giây | 6,3 / 7,1 giây | 6,3 / 7,1 giây |

Lỗi nghiêm trọng: tin được đưa vào chờ RM xác nhận (không hỏi lại, không cảnh báo) mà nội dung đọc ra sai.

Đọc bảng:

- Đối chiếu hai bộ đọc chặn được lỗi nghiêm trọng duy nhất của AI, đổi lại thêm 4 tin rõ phải để RM đọc.
- Trên tập này AI **chưa hơn** bộ luật ở số tin rõ được nhận. Bộ luật được viết theo đúng các tin này; so sánh công bằng là trên tập thử.

## Lỗi tìm được bằng câu gài (ngoài tập đo)

Hai kiểu lỗi nặng mà 73 tin của tập chỉnh không lộ ra, đã vá ngày 20/12 và có bài kiểm:

- "Em trả trước 1/2 là được" (một nửa) từng được đọc thành giãn 58 ngày, chờ xác nhận.
- "Quá hạn 7 ngày rồi em ơi" (đòi nợ) từng được đọc thành đồng ý giãn 7 ngày. Nay tin chỉ được coi là chắc khi có chữ cho phép và không có giọng đòi nợ.

Vì vậy 0 lỗi nghiêm trọng trên 73 tin **không có nghĩa là không còn lỗi** (khoảng tin cậy vẫn tới 5%), và RM xác nhận vẫn là chốt chặn bắt buộc.

## AI đã cải thiện thế nào

| Lần đo (cùng 73 tin, bản đối chiếu) | Đúng phụ thu | Tin rõ được nhận |
|---|---|---|
| Câu lệnh 2 (thêm luật phân biệt và 3 ví dụ) | 49/68 | 12/44 |
| Câu lệnh 3 và code quy đổi số (bản hiện tại) | 66/68 | 33/44 |

Nguyên nhân chính của lần trước: mô hình ghi phụ thu `0` cho tin không nhắc phụ thu, và lõi không nhận số không có chữ trong tin đỡ. Nay code bỏ số `0` không có căn cứ, tự đổi tiền ra %, tự tính số ngày từ hạn mới.

Số của câu lệnh đầu tiên (63 tin, trước khi tập chỉnh có thêm 10 tin) không so trực tiếp được: đúng loại 70,7%, đúng số ngày 79,3%, 4 lỗi nghiêm trọng khi chưa đối chiếu.

## Ca quay video: AI không chắc thì hỏi lại (T037)

Đã chạy thật qua API ngày 20/12/2026, `XOAYKIP_READER=local`, hồ sơ SME0009.

1. RM dán tin: `Chắc được á em, cuối tuần a báo lại`
2. Kết quả: trạng thái **hỏi lại**, không có số ngày, không có lời khuyên, không có nút xác nhận.
3. Câu hỏi soạn sẵn (mẫu cố định, mọi số có mã phép tính): "Chào anh/chị, về hóa đơn AP-SME0009-0037 trị giá 5.780 triệu: anh/chị cho bên em chậm thêm được bao nhiêu ngày, và có phụ thu không, nếu có thì mức bao nhiêu ạ?"
4. Nhà cung cấp trả lời, RM dán tiếp: `Cho chậm 7 ngày, thêm 1%` → chờ xác nhận, lời khuyên **trả giá** (SME0009). RM xác nhận thì hạn hóa đơn đổi từ 25/12/2026 sang 01/01/2027 và kế hoạch tính lại.

Chuẩn bị trước khi quay: chạy Ollama, đặt biến môi trường, gọi thử một tin (lần đầu mất khoảng 12 giây để nạp mô hình, các lần sau 6 đến 7 giây).
