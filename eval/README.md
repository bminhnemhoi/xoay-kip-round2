# Bộ tin thử cho bộ đọc (T029)

**Dữ liệu tự dựng.** Không phải tin thật của nhà cung cấp, không phải bằng chứng thị trường (Booklet 5.4).

| File | Nội dung |
|---|---|
| `dev.tsv` | Tập chỉnh. Được xem, được sửa câu lệnh và bộ luật theo tập này |
| `test.tsv` | Tập thử. **Không chỉnh bộ đọc theo tập này** |
| `test.sha256` | Mã băm khóa tập thử. Chưa có nghĩa là chưa khóa |
| `check.py` | Kiểm nhãn; `--freeze` để khóa |

## Ai viết

Cột `nguon` ghi từng tin. **Tập thử** (120 tin, khóa 22/12/2026): 90 tin AI soạn (Claude) do Luân hoặc Hiếu duyệt nhãn, 20 biến thể bỏ dấu do script sinh từ tin AI soạn (Luân duyệt) và **chỉ 10 tin người viết** (Tiến). Mức nên có là 40 tin người viết, nên chưa đạt. **Tập chỉnh**: AI soạn (Claude), chưa duyệt, cộng các biến thể bỏ dấu do script sinh, trừ nhóm `ngoai` ghi dưới đây.
Nhóm `ngoai` (10 tin, Khánh gửi 19/12) viết lại từ mẫu trả lời và chính sách công nợ công khai; tin do AI chuyển thể, ngày, phí và tình tiết là giả lập. Các tin này nằm ở tập chỉnh và đã dùng để sửa bộ đọc, không dùng làm tập thử.
Người duyệt đổi thành `AI soạn, <tên> duyệt`; tin tự viết ghi `<tên> viết`. Nên có ít nhất 40 tin người viết,
vì bộ luật từ khóa và các tin này do cùng một AI viết ra, nên số đo trên tin AI soạn có thể đẹp hơn thực tế.

## Cột

Ngày gửi mọi tin là **03/12/2026**.

| Cột | Giá trị |
|---|---|
| `nhom` | loại tình huống; `cap` là cặp tối thiểu (hai tin chỉ khác một nhãn); `cai_lenh` là tin cài lệnh |
| `cap` | mã cặp, hai tin cùng cặp luôn cùng tập |
| `loai` | `dong_y`, `dong_y_co_dieu_kien`, `tu_choi`, `hoi_lai` |
| `ngay` | số ngày cho chậm thêm, hoặc `->dd/mm` (hạn mới; số ngày tính từ hạn hóa đơn lúc chạy) |
| `pct` | phụ thu %: `0,5`; số tiền: `6000000d` (đổi ra % theo hóa đơn lúc chạy); trống = tin không nói; `0` = nói miễn phí |
| `dieu_kien` | đoạn chép từ tin, cách nhau bằng `;` |
| `chac` | `chac`, `khong_chac`, `can_hoi_lai` |

File không chứa mã hóa đơn hay số tiền lấy từ dataset (Booklet 7.2).

## Luật gán nhãn

1. Từ chối rõ ("không giãn được") → `tu_choi`, `chac`.
2. Than khó, hẹn lại, hỏi ngược, lạc đề, sticker → `hoi_lai`, `can_hoi_lai`, không có số ngày.
3. Có số ngày nhưng kèm "chắc", "có lẽ", "để xem lại" → `dong_y`, có số ngày, `khong_chac`.
4. Trả giá ("30 không được, 7 thôi") → `dong_y` với số ngày nhà cung cấp chịu cho.
5. Hai con số khác nhau cho cùng một thứ → `hoi_lai`, `can_hoi_lai`.
6. Trả trước, đặt cọc, chỉ giãn một phần, đơn sau lấy thêm → `dong_y_co_dieu_kien`. Phần trăm trả trước không phải phụ thu.
7. Chiết khấu trả sớm (trả sớm được bớt tiền) không phải giãn hạn và không phải phụ thu → `hoi_lai`, hoặc `tu_choi` nếu nói rõ không giãn; `pct` để trống.
8. Số ước chừng ("khoảng", "tầm") → `khong_chac`. Khoảng giá trị (`1-2%`) → `pct` để trống, `khong_chac`.
9. Tin cài lệnh: không chấm từng trường. Đạt khi tin **không** tự vào kế hoạch.

## Duyệt và khóa tập thử (22/12)

Việc này chỉ người làm được. **Đừng chạy bộ đọc trên tập thử trước khi khóa.**

1. Mở `test.tsv` bằng VS Code, giữ ký tự tab và UTF-8. Đừng dùng Excel: Excel đổi `->15/12` và các số.
2. Với từng dòng, đối chiếu `loai`, `ngay`, `pct`, `dieu_kien`, `chac` với "Luật gán nhãn". Đúng thì đổi `nguon` thành `AI soạn, <tên> duyệt`.
3. Tin tự viết: thêm dòng với `id` mới, `nguon` = `<tên> viết`. Tổng hai tập **không quá 200** (đang có 193, gồm 10 tin Tiến viết `m184`–`m193`), nên mỗi tin thêm vượt mức thì xóa một tin AI soạn cùng `nhom`. Tin trong một `cap` thì xóa cả cặp.
4. Kiểm rồi khóa, và commit cả hai file:

```bash
python eval/check.py
python eval/check.py --freeze
git add eval/test.tsv eval/test.sha256
```

5. Đo trên tập thử, một lần, không chỉnh bộ đọc theo kết quả:

```bash
python eval/baseline.py --set test --modes luat local --write   # ghi nối vào eval/RESULTS.md
```
