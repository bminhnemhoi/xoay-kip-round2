# Xoay Kịp: lõi tính (Topic 1, Hack4Biz S1 Vòng 2)

Phần tính toán của Xoay Kịp: dòng tiền, điều kiện sản phẩm, luật tham chiếu, đồng hồ hạn, cổng "có nên vay", đàm phán giãn nợ, rút vốn đúng ngày, nhận kết quả bộ đọc tin nhắn và chốt chặn an toàn. Đây là code thuần, không gọi LLM; lớp agent gọi vào đây làm công cụ. Mọi con số đều được ghi vào **sổ phép tính** (`ledger.py`) kèm công thức và cột dữ liệu gốc, đúng yêu cầu truy vết ở đề mục 6.4.

Chỉ dùng thư viện chuẩn của Python (3.11 trở lên), không cần cài thêm gì.

## Các module

| Module | Tính năng | Làm gì |
|---|---|---|
| `data.py` | | Đọc dataset BTC, chỉ đọc |
| `ledger.py` | F5 | Sổ phép tính, truy ngược một con số về dữ liệu gốc |
| `cash.py` | | Số dư theo tuần B(k), tuần âm đầu tiên, thiếu thực tế, mức an toàn, nhu cầu vốn (Phụ lục A, đề mục 6.2) |
| `eligibility.py` | | 10 điều kiện sản phẩm, trả điều kiện vướng đầu tiên kèm bằng chứng (Phụ lục A) |
| `clock.py` | F2 | Lịch, ngày làm việc, ba cách đếm ngày tiền về |
| `reference.py` | F1 | Dựng lại luật tham chiếu `docs/recommendation-logic.md`: số tiền, lãi, số ngày dùng vốn, chi phí, điểm, mã quyết định |
| `compare.py` | F1 | Bảng "luật tham chiếu → Xoay Kịp": khác ở đâu, vì sao, chênh bao nhiêu tiền |
| `deadline.py` | F2 | Với mỗi kênh vay: tiền về ngày nào, chậm nhất bắt đầu ngày nào, trễ thì cần xin giãn bao nhiêu ngày |
| `gate.py` | F3 | Năm tín hiệu "có nên vay không"; khuyên không vay khi từ 2 tín hiệu |
| `negotiation.py` | F4 | Chi phí của lời đề nghị giãn nợ, giá trần nội bộ, câu trả giá, tin xin giãn năm phần |
| `drawdown.py` | F6 | Rút vốn đúng tuần số dư xuống dưới mức an toàn, so chi phí với cách tham chiếu |
| `intake.py` | F7 | Nhận JSON của bộ đọc tin nhắn, kiểm trích dẫn và số, chuyển RM khi không chắc |
| `guard.py` | F5 | Chặn cụm "đã duyệt / được vay / giải ngân ngay", chặn số không có mã phép tính, che thông tin định danh trước khi gọi AI |
| `plan.py` | | Gói tất cả thành một kế hoạch JSON cho giao diện |

## Chuẩn bị dữ liệu

Dataset **không có trong repo** (Booklet Vòng 2, mục 7.2). Giải nén gói dataset của BTC vào `data/dataset_vong2/` (thư mục này đã nằm trong `.gitignore`), hoặc trỏ biến môi trường tới chỗ khác:

```bash
export H4B_DATASET=/duong/dan/toi/dataset_vong2   # thư mục chứa data/ và practice_set/
```

## Chạy thử

```bash
python -m xoaykip_core SME0144                                # kế hoạch đọc được
python -m xoaykip_core SME0144 --clock than_trong             # đổi cách đếm ngày
python -m xoaykip_core SME0009 --trace rut_dung_ngay.tiet_kiem   # truy ngược một con số
python -m xoaykip_core SME0009 --json > SME0009.json          # đầu ra cho giao diện
python -m xoaykip_core SME0144 --cic-tu 3                     # tín hiệu CIC của F3 bật từ nhóm 3
python -m xoaykip_core SME0144 --ngay-giay bctc=5             # RM sửa số ngày xử lý một giấy còn thiếu
```

Mã giấy dùng cho `--ngay-giay` lấy từ `credit_file_items.ma_ho_so`: `dk_kd`, `dk_hkd`, `bctc`, `sao_ke`, `to_khai_thue`, `uy_quyen_cic`. Mặc định mỗi giấy 2 ngày. Các giấy được làm song song, nên lõi lấy giấy lâu nhất, không cộng dồn. Cách đếm theo luật tham chiếu không tính thời gian bổ sung giấy.

Dùng trong code:

```python
from xoaykip_core.data import Dataset
from xoaykip_core.plan import build
from xoaykip_core.intake import read_reply, confirm

ds = Dataset()
plan = build(ds, "SME0144")            # plan.data là dict JSON được, plan.ledger là sổ phép tính
plan = build(ds, "SME0144", cic_from=3, doc_days={"bctc": 5})   # đổi ngưỡng CIC, RM sửa ngày giấy
r = read_reply(ds, "SME0144", tin_nhan_goc, json_cua_bo_doc)
r.status                               # cho_rm_xac_nhan / hoi_lai / chuyen_rm
r.advice                               # lõi tự tính: nhan / tra_gia / tu_choi_va_vay / chua_du_ngay / ...
```

## Giao diện với bộ đọc tin nhắn (F7, luồng B)

Bộ đọc trả một đối tượng JSON cho mỗi tin của nhà cung cấp. Lõi **không tin số của mô hình**: mỗi đoạn trích phải có thật trong tin, và mỗi số phải đọc lại được từ một đoạn trích.

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `ma_hoa_don` | chuỗi | Hóa đơn đang đàm phán (phải là hóa đơn còn nợ của hồ sơ) |
| `loai_tra_loi` | `dong_y` / `dong_y_co_dieu_kien` / `tu_choi` / `hoi_lai` | Nhà cung cấp trả lời kiểu gì |
| `ngay_gian_them` | số nguyên ≥ 0 hoặc `null` | Số ngày cho chậm thêm |
| `phu_phi_pct` | số ≥ 0 hoặc `null` | Phụ thu theo % hóa đơn, `1` nghĩa là 1% |
| `dieu_kien` | danh sách chuỗi | Điều kiện kèm theo |
| `trich_nguyen_van` | danh sách chuỗi | Đoạn nguyên văn trong tin gốc |
| `do_chac` | `chac` / `khong_chac` / `can_hoi_lai` | Mức chắc chắn của bộ đọc |

Lõi đọc lại được: số ngày (`7 ngày`, `2 tuần`, `nửa tháng`, `bảy ngày`, `đến 15/12`), phụ thu (`1%`, `0,5 phần trăm`, `nửa phần trăm`, `6 triệu`, `6tr`, `6 củ`, `miễn phí`), tin có dấu và không dấu. Kết quả hợp lệ vẫn ở trạng thái `cho_rm_xac_nhan`: lời hứa chưa phải là tiền, chỉ `confirm(...)` của RM mới đưa nó vào kế hoạch.

### Chạy bộ đọc (`xoaykip_ai/reader.py`, Hiếu)

```bash
XOAYKIP_READER=luat    # mặc định: bộ luật từ khóa, không cần mạng
XOAYKIP_READER=local   # mô hình tại máy qua cổng kiểu OpenAI (Ollama), XOAYKIP_LOCAL_URL, XOAYKIP_MODEL
XOAYKIP_READER=api     # Claude qua Messages API, cần XOAYKIP_API_KEY (không commit)
```

Khi tin chưa rõ, `followup.question(ds, sme_id, tin, ket_qua, ledger)` soạn câu hỏi lại chỉ về điều còn thiếu (mẫu cố định, qua `guard`); tin đã rõ thì trả `None`.

`reader.read(ds, sme_id, tin, ma_hoa_don)` trả 7 trường để đưa thẳng vào `intake.read_reply`. Bản AI che tên, mã số thuế, số tài khoản trước khi gửi (`guard.mask`), mở nhãn lại trong đoạn trích, giới hạn `XOAYKIP_AI_TIMEOUT` giây (mặc định 20). Mạng lỗi, hết giờ hoặc trả lời không phải JSON thì ném `ReaderUnavailable`, không âm thầm đổi sang bộ luật: API trả 503 để RM nhập tay.

## Testing

```bash
python -m unittest discover -s tests -v
```

42 bài kiểm, chạy khoảng 15 giây. Kết quả hiện tại: **42/42 đạt**.

**Khớp dữ liệu luyện tập của BTC** (`tests/test_practice_set.py`)

| Bài kiểm | Kết quả |
|---|---|
| Số dư thấp nhất, tuần thấp nhất, tuần âm đầu tiên (`practice_t1_cashflow.csv`) | 50/50 ca khớp |
| Đạt / không đạt điều kiện (`practice_t1_eligibility.csv`) | 684/684 dòng khớp |
| Câu lý do khớp nguyên văn cột `ly_do` | 684/684 dòng khớp |
| Danh sách sản phẩm trong phạm vi tư vấn | Khớp |
| B(k) tự tính khớp `so_du_cuoi_vnd` ở cả 1.350 hồ sơ × 26 tuần | Khớp (hàm tự báo lỗi nếu lệch) |

**Khớp số đội đã công bố** (`tests/test_features.py`). Lõi tính lại độc lập với code phân tích của Hiếu và phải ra đúng các số trong báo cáo đề xuất tính năng:

| Tính năng | Bài kiểm | Kết quả |
|---|---|---|
| F1 | Mã quyết định luật tham chiếu trên 1.350 hồ sơ: vay 1.155, không cần vốn 120, không đủ điều kiện 50, lỗ cơ cấu 25 | Khớp; đối chiếu từng hồ sơ với code của Hiếu: 1.350/1.350 |
| F2 | Hồ sơ không có kênh phủ ≥70% về kịp, theo 3 cách đếm: 0 / 86 / 183 | Khớp |
| F2 | RM sửa số ngày từng giấy: SME0144 đủ giấy thì kịp, báo cáo tài chính mất 5 ngày thì trễ 4 ngày; không cộng dồn; mã giấy sai bị báo lỗi | Đạt |
| F3 | SME0007 và SME1326 ra "không nên vay"; bắt đủ 25/25 lỗ cơ cấu; 28/50 hộ kinh doanh có EBITDA thấp hơn lãi | Khớp |
| F3 | Ngưỡng CIC: từ nhóm 2 thì 140 hồ sơ "không nên vay", có SME0144; từ nhóm 3 thì 78 hồ sơ, SME0144 "có thể vay" | Đạt |
| F4 | "Một tin nhắn, hai lời khuyên": 7 ngày +1% → SME0144 nhận, SME0009 trả giá về 30 ngày 0%, lùi 0,5% | Khớp |
| F4 | Phụ thu 1% cho 7 hoặc 15 ngày không lần nào rẻ hơn khoản vay về kịp (lãi tính như tham chiếu): 0/1.155 | Khớp |
| F6 | Rút đúng ngày có lợi ở 945/1.155 hồ sơ, tổng khoảng 7,0 tỷ, không đổi sản phẩm | Khớp |
| F5 | Cụm cấm, số không có mã phép tính, che và mở lại thông tin định danh, lõi không import thư viện gửi tin hay gọi mạng | Đạt |
| F7 | Trích dẫn bịa, số không có trong trích dẫn, JSON hỏng, tin cài lệnh, tin không dấu và tiền lóng, chỉ RM xác nhận | Đạt |

Chi phí giãn trước và sau cũng được đối chiếu với code của Hiếu ở 2.310 cặp (hồ sơ × 7/30 ngày): khớp 2.310/2.310.

## Quy ước đã chọn (cần đội xác nhận)

- **Mức an toàn** theo luật tham chiếu: `max(14/30 × chi phí vận hành tháng, 30 triệu)`. Thiếu thực tế và nhu cầu vốn có đệm được trả **riêng**, theo đề mục 6.2.
- **Cách đếm ngày mặc định** là `lich_co_giay`: ngày lịch, cộng 2 ngày nếu hồ sơ còn thiếu giấy (giấy thiếu là dữ kiện có trong `credit_file_items`; số 2 ngày là giả định, RM sửa được cho từng giấy). Luật tham chiếu BTC dùng `tham_chieu`; `than_trong` thêm ngày làm việc và 1 ngày dự phòng. Mỗi kết luận kịp / không kịp đều ghi cách đếm đã dùng.
- **Chỗ tài liệu BTC không nói rõ** (đội tự chọn cách hiểu, ghi trong `reference.py`): điểm kỳ hạn giảm tuyến tính từ 1 về 0 giữa 1 và 1,5 lần kỳ hạn; "tuần số dư tự vượt mức an toàn" tính từ tuần thấp nhất trở đi; cách chọn ngày nguồn thu về.
- **F3**: tín hiệu 5 hiện bật từ nhóm nợ CIC 2 (đặc tả ở #7). Ngày 19/12 Luân đề xuất đổi sang từ nhóm 3 (nợ xấu), vì 22/25 sản phẩm nhận CIC 2 và luật tham chiếu đã tính CIC 2 vào lãi suất; đang chờ đội chốt. Đổi bằng `--cic-tu 3` hoặc `cic_from=3`: số hồ sơ "không nên vay" giảm từ 140 xuống 78 và SME0144 chuyển sang "có thể vay".
- **F4**: biên gộp lô hàng = giá trị hóa đơn × g / (1 − g) (README dataset: lợi ích là biên gộp của doanh thu sẽ mất). Chi phí so sánh luôn là khoản vay **rút đúng ngày**. Nếu cả hai phía đều rút đúng ngày, phụ thu 1% cho 15 ngày có lợi ở 70/1.155 hồ sơ (lợi hơn 0,1 triệu, cùng ngưỡng với code của Hiếu; trung vị 0,9 triệu), nên câu "giãn có phụ thu không bao giờ rẻ hơn" chỉ đúng khi tính lãi như tham chiếu. Ở mức 0,5% thì ngay cả khi tính như tham chiếu vẫn có hồ sơ có lợi (7 ngày: 1, 15 ngày: 19).
- **F4**: hồ sơ lỗ cơ cấu hoặc không đủ điều kiện thì không có khoản vay để so, lõi chuyển RM. Không đề xuất giãn khi RM đánh dấu nhà cung cấp nhỏ hơn và đang khó khăn (dữ liệu không có cột này).
- **F5**: chốt chặn bắt cả câu phủ định như "chưa phải đã duyệt". Đây là chủ ý: tin bị chặn thì viết lại cho rõ, thay vì để lọt.
