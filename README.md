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
| `overlay.py` | T031 | Một bản dataset đã dời hóa đơn (lời hứa giãn nợ, thu đúng hạn): mọi hàm khác tính lại trên đó |
| `options.py` | T011, T012 | Bảng phương án: vay theo hạng (% phủ, phần còn thiếu, lời giữ được, lời ròng), ghép kênh, giãn rồi vay, giãn nợ, thu đúng hạn, vốn chủ; VPBank gần nhất |
| `recommend.py` | T013 | Khuyến nghị có điều kiện: hành động, nguồn trả nợ có tên, lý do, rủi ro, lợi ích, việc thay thế, câu RM cần hỏi |
| `dossier.py` | T061 | Chuẩn bị hồ sơ: ngân hàng tự lấy, khách đưa, còn thiếu; cảnh báo tiền gốc nợ cũ; cách đánh giá hộ kinh doanh |
| `customer_summary.py` | T023 | Bản tóm tắt một trang cho khách, qua chốt chặn, không có giá trần |
| `plan.py` | T010, T031 | Gói tất cả thành một kế hoạch JSON cho giao diện: `phan_tich`, các khối trên, lời hứa đã xác nhận, `plan_hash` |
| `simulate.py` | #31 | `mo_phong_gian`: số dư từng tuần và kênh gợi ý khi xin giãn 0–30 ngày, cho màn Kế hoạch |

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

Qua API (T032): `POST /api/ho-so/{sme_id}/doc-tin` đọc tin, `/loi-hua` cho RM nhập tay, `/loi-hua/{id}/xac-nhan` và
`/bo`. Kế hoạch chỉ đổi sau khi RM xác nhận. AI hỏng hay hết giờ thì trả 503 `ai_khong_san_sang` để nhập tay. Với
`local` và `api`, tin chỉ được coi là chắc khi mô hình và bộ luật đọc ra giống nhau.

Khi tin chưa rõ, `followup.question(ds, sme_id, tin, ket_qua, ledger)` soạn câu hỏi lại chỉ về điều còn thiếu (mẫu cố định, qua `guard`); tin đã rõ thì trả `None`.

`reader.read(ds, sme_id, tin, ma_hoa_don)` trả 7 trường để đưa thẳng vào `intake.read_reply`. Bản AI che tên, mã số thuế, số tài khoản trước khi gửi (`guard.mask`), mở nhãn lại trong đoạn trích, giới hạn `XOAYKIP_AI_TIMEOUT` giây (mặc định 20). Mạng lỗi, hết giờ hoặc trả lời không phải JSON thì ném `ReaderUnavailable`, không âm thầm đổi sang bộ luật: API trả 503 để RM nhập tay.

## Testing

```bash
python -m unittest discover -s tests -v
```

69 bài kiểm, chạy khoảng 60–80 giây (bài chạy hết 1.350 hồ sơ chiếm phần lớn). Kết quả hiện tại: **69/69 đạt**.

Có cài `requirements.txt` thì chạy thêm bài kiểm API: 55 bài của khung API (Tiến) và 10 bài của endpoint kế hoạch (`tests/test_api_plan.py`). Cả hai cùng chạy: **134/134 đạt**, khoảng 75 giây.

**Khớp dữ liệu luyện tập của BTC** (`tests/test_practice_set.py`)

| Bài kiểm | Kết quả |
|---|---|
| Số dư thấp nhất, tuần thấp nhất, tuần âm đầu tiên (`practice_t1_cashflow.csv`) | 50/50 ca khớp |
| Đạt / không đạt điều kiện (`practice_t1_eligibility.csv`) | 684/684 dòng khớp |
| Câu lý do khớp nguyên văn cột `ly_do` | 684/684 dòng khớp |
| Danh sách sản phẩm trong phạm vi tư vấn | Khớp |
| B(k) tự tính khớp `so_du_cuoi_vnd` ở cả 1.350 hồ sơ × 26 tuần | Khớp (hàm tự báo lỗi nếu lệch) |

**Đối chiếu QA ngày 19/12/2026**

Lõi `4245c1f` có 42 bài kiểm. Thêm 3 ca biên dưới đây, bản `111be66` đạt **45/45**. Mốc này chưa bao gồm API và web.

Để chạy riêng các ca biên và bộ đối chiếu của BTC, đặt `H4B_DATASET` như trên rồi chạy từ `xoay-kip/`.

```bash
python -X utf8 -m unittest tests.test_plan_edges tests.test_practice_set -v
```

**Ba ca biên** (`tests/test_plan_edges.py`)

| Đầu vào | Kết quả kiểm tra | Lý do |
|---|---|---|
| SME0003, không cần vốn | Nhu cầu bằng 0, kết luận `khong_can_von` | Số dư thấp nhất vẫn đạt mức an toàn. |
| SME0006, có nhu cầu vốn nhưng nợ quá hạn | Cả luật tham chiếu và rút đúng ngày đều không chọn khoản vay. Phần đàm phán chuyển RM, không báo giá trần. | Không sản phẩm nào đủ điều kiện. Có lý do loại `c2_overdue`. |
| SME0009, lần lượt bỏ một tuần hoặc tăng số dư cuối tuần đầu thêm 1 đồng trên bản sao trong bộ nhớ | Cả hai lần đều dừng lập kế hoạch và báo `ValueError` | Phải có đủ 26 tuần và số dư tính lại phải khớp. Dữ liệu gốc giữ nguyên. |

Với SME0006, cổng 5 tín hiệu vẫn trả `co_the_vay`. Cần kiểm tra thêm điều kiện từng sản phẩm trước khi đưa ra khuyến nghị.

**Đối chiếu 4 hồ sơ demo ở mức lõi** tại `111be66`, với `--cic-tu 3` và cách đếm `lich_co_giay`. Phần xác nhận của RM và tính lại trên web sẽ kiểm tra khi tích hợp.

| Hồ sơ và đầu vào | Kết quả quan sát | Căn cứ |
|---|---|---|
| SME0009, giãn 7 ngày +1% | Cần 5.306 triệu đồng, trả giá. Có lựa chọn VPBank đủ điều kiện. | Thiếu thực tế khoảng 4.960 triệu và đệm khoảng 346 triệu. Phụ thu vượt giá trần. |
| SME1091, phạm vi chỉ VPBank | Cần 4.035 triệu đồng, bao thanh toán đứng đầu theo luật tham chiếu. | Thiếu thực tế khoảng 3.158 triệu. Tất cả sản phẩm đủ điều kiện đều thuộc VPBank. |
| SME0007, kiểm tra khả năng trả nợ | Cổng đánh giá trả `khong_nen_vay`, phần đàm phán chuyển RM. | Ba tín hiệu bật gồm hệ số trả lãi dưới 1, lỗ cơ cấu và không trả nổi gốc. |
| SME0144, giãn 7 ngày +1% | Cần 610 triệu đồng, khuyên nhận. | Thiếu 2 giấy, tiền về trễ 1 ngày. Phụ thu nằm trong giá trần. |

Khi đổi cách tính giá trần, chạy lại hai đề nghị dưới đây trước khi chốt lời thoại demo. Ở `111be66`, cả hai đề nghị đều cho kết quả `tra_gia` với SME0009 và `nhan` với SME0144.

```python
from xoaykip_core.data import Dataset
from xoaykip_core.negotiation import advise

ds = Dataset()
for ma in ("SME0009", "SME0144"):
    for ngay, phi in ((7, 1.0), (30, 2.0)):
        print(ma, ngay, phi, advise(ds, ma, ngay, phi).action)
ds.con.close()
```

**Khớp số đội đã công bố** (`tests/test_features.py`). Lõi tính lại độc lập với code phân tích của Hiếu và phải ra đúng các số trong báo cáo đề xuất tính năng:

| Tính năng | Bài kiểm | Kết quả |
|---|---|---|
| F1 | Mã quyết định luật tham chiếu trên 1.350 hồ sơ: vay 1.155, không cần vốn 120, không đủ điều kiện 50, lỗ cơ cấu 25 | Khớp; đối chiếu từng hồ sơ với code của Hiếu: 1.350/1.350 |
| F2 | Hồ sơ không có kênh phủ ≥70% về kịp, theo 3 cách đếm: 0 / 86 / 183 | Khớp |
| F2 | RM sửa số ngày từng giấy: SME0144 đủ giấy thì kịp, báo cáo tài chính mất 5 ngày thì trễ 4 ngày; không cộng dồn; mã giấy sai bị báo lỗi | Đạt |
| F3 | SME0007 và SME1326 ra "không nên vay"; bắt đủ 25/25 lỗ cơ cấu; 28/50 hộ kinh doanh có EBITDA thấp hơn lãi | Khớp |
| F3 | Ngưỡng CIC: từ nhóm 2 thì 140 hồ sơ "không nên vay", có SME0144; từ nhóm 3 thì 78 hồ sơ, SME0144 "có thể vay" | Đạt |
| F4 | "Một tin nhắn, hai lời khuyên": 7 ngày +1% → SME0144 nhận, SME0009 trả giá về 30 ngày 0%, lùi 0,5%. Giá trần của SME0144 cho 30 ngày là 3,64% (45,9%/năm), bằng chi phí khoản vay nhanh mà phần giãn cứu được (T009) | Khớp |
| F4 | Phụ thu 1% cho 7 hoặc 15 ngày không lần nào rẻ hơn khoản vay về kịp (lãi tính như tham chiếu): 0/1.155 | Khớp |
| F6 | Rút đúng ngày có lợi ở 945/1.155 hồ sơ, tổng khoảng 7,0 tỷ, không đổi sản phẩm | Khớp |
| F5 | Cụm cấm, số không có mã phép tính, che và mở lại thông tin định danh, lõi không import thư viện gửi tin hay gọi mạng | Đạt |
| F7 | Trích dẫn bịa, số không có trong trích dẫn, JSON hỏng, tin cài lệnh, tin không dấu và tiền lóng, chỉ RM xác nhận | Đạt |
| T010 | SME0009: thiếu thực tế 4.960 triệu, đệm 346 triệu, cần 5.306 triệu; âm từ 24/12/2026, 17 tuần; nguyên nhân AP-SME0009-0037 (mức tin cậy 1) | Đạt |
| T011 | SME0009 có ≥2 kênh vay và ≥2 cách không vay; hạng 1 trùng luật tham chiếu; lời ròng = lời giữ được − chi phí; SME0007 lời ròng âm ở mọi kênh | Đạt |
| T011 | Ghép kênh: trên dataset không hồ sơ nào cần (hạng 1 luôn phủ đủ); bài kiểm giả lập hai kênh 60% + 50% → phủ 100% | Đạt |
| T012 | SME0009: VPBank gần nhất P-VPB-REV hạng 2 so với P-MB-WC; SME1091 không có (chỉ VPBank); SME0144: P-VPB-REV bị chặn ở điều kiện 4 | Đạt |
| T013 | SME1091 vay P-VPB-FACT, nguồn trả AR-SME1091-0061 ngày 11/02/2027; SME0007 không vay, có việc thay thế; SME0144 (CIC từ 3) giãn rồi vay, nguồn trả thiếu và có câu hỏi khách; mọi nhánh cùng bộ khóa | Đạt |
| T013 | Giá trần chỉ ở `dieu_kien_noi_bo`; mọi câu trong khuyến nghị qua `check_text` và không có cụm cấm | Đạt |
| T061 | Giấy thiếu: SME0009 tờ khai thuế + sao kê; SME0144 đăng ký kinh doanh + báo cáo tài chính; SME1091 đăng ký + tờ khai; sao kê do ngân hàng tự lấy khi tài khoản mở tại ngân hàng cho vay; cảnh báo tiền gốc ở cả 5 hồ sơ demo; SME1326 có cách đánh giá hộ kinh doanh | Đạt |
| T023 | Bản cho khách của 4 hồ sơ qua chốt chặn, có "chưa phải phê duyệt khoản vay", không dùng mã `dam_phan.*`; chèn câu có giá trần thì bị chặn | Đạt |
| T031 | SME0144 xác nhận 7 ngày +1%: hạn sang 12/12/2026, phụ thu 6,09 triệu, số dư tuần và `plan_hash` đổi; cùng đầu vào thì cùng hash; lời hứa của hồ sơ khác, số ngày âm, mã hóa đơn sai bị từ chối | Đạt |
| T031 | Dời hóa đơn trên bản dataset (`overlay.py`) ra cùng số dư với `negotiation.extend` (3 hồ sơ, 30 ngày +2%) | Khớp |
| Tất cả | Cả 1.350 hồ sơ dựng được kế hoạch, `loi_chot_chan` rỗng, bản cho khách hợp lệ; mọi khuyến nghị `gian_no` có `dieu_kien` và `neu_khong`; `chuan_bi_ho_so`, `canh_bao_no_goc` luôn là object | Đạt |
| T015 | Cả 1.350 hồ sơ: mọi số và ngày trong `khuyen_nghi` và từng dòng `phuong_an` (kể cả `thanh_phan`, `cac_hoa_don`, `cac_kenh`) có mã trong `ma_phep_tinh`, mã có trong sổ, đúng giá trị. Đối chứng: bỏ mã của `hang` và `ngay_tra` thì bị bắt | Đạt |
| #31 | `mo_phong_gian`: giãn 0 ngày ra đúng kênh của khuyến nghị (SME0009 P-MB-WC); SME0144 (CIC từ 3) chưa kịp ở 0 ngày, kịp P-NV-FAST từ 1 ngày, giãn 30 ngày thì hết thiếu; SME0007 không có gợi ý vay | Đạt |
| F5 | Issue #27: "Chắc chắn ngân hàng sẽ cho anh vay", cả không dấu, và "đã được chấp thuận" bị chặn ở `check_text` lẫn `render`; câu "chưa rõ" vẫn qua | Đạt |
| T014, FR-021 | Cả kế hoạch (kể cả bản nháp xin giãn) và bản cho khách không có tên doanh nghiệp, đối tác, mã số thuế; so cả dạng thường, không dấu; tên nhà cung cấp thành `supplier_id` | Đạt |
| #26, #18 | `guard.mask` che tên viết thường hoặc không dấu, số điện thoại có dấu cách; mở lại đúng; số tiền `5.306 triệu` và ngày không bị che | Đạt |
| #29 | Điều kiện rỗng, đổi số (30% → 50%), đổi đơn vị (30% → 30 triệu), đảo "trước" thành "sau": chuyển RM; điều kiện đúng vẫn chờ RM xác nhận | Đạt |
| #24 | "mùng 10 tháng sau", "thứ Sáu tuần sau", "sau ngày 15", "từ ngày 10" không thành số ngày giãn; "sáu ngày", "chậm thêm 10 tháng", "nửa tháng" vẫn đọc đúng | Đạt |
| #18 | `phu_phi_pct = null` mà tin có nhắc phụ thu (kể cả nhét vào điều kiện) thì chuyển RM; "trả trước 30%" không bị coi là phụ thu; đọc được `6.000.000đ`, `6.000.000 đồng` | Đạt |
| T008 | `GET /api/ho-so/SME0009/ke-hoach` ra đúng kế hoạch của lõi, `plan_hash` trùng `build()` và không đổi khi gọi lại; `giay=to_khai_thue:9` đổi hash; mã giấy sai, thiếu số ngày, số âm trả 422; chưa đồng ý trả 403; số vô hạn thành `null` | Đạt |
| T008, T031 | Lời hứa trong `app.db`: chưa xác nhận thì kế hoạch không đổi; xác nhận 7 ngày +1% thì hạn SME0144 sang 12/12/2026 và hash đổi; bỏ lời hứa thì về như cũ | Đạt |
| T014 | JSON kế hoạch, phép tính `xin_gian.*`, danh sách hôm nay của 4 hồ sơ không có tên doanh nghiệp, đối tác, mã số thuế | Đạt |
| T023 | Duyệt đúng `plan_hash` rồi mới mở bản cho khách; bản của 4 hồ sơ qua chốt chặn của `routes_review`, có "chưa phải phê duyệt khoản vay" | Đạt |
| T039 | `GET /api/viec-hom-nay`: 10 khách, có 4 hồ sơ demo, xếp theo hạn, mỗi dòng có `ly_do_uu_tien`, không có nhóm nợ CIC; `api/portfolio.json` chỉ chứa mã | Đạt |

Chi phí giãn trước và sau cũng được đối chiếu với code của Hiếu ở 2.310 cặp (hồ sơ × 7/30 ngày): khớp 2.310/2.310.

## Quy ước đã chọn (cần đội xác nhận)

- **Lời ròng** (góp ý mentor 19/12) = lời gộp giữ được − chi phí vay. Lời giữ được = min(phần phủ, thiếu thực tế) ÷ (1 − g) × (g − chi phí vận hành trên doanh thu): coi chi phí vận hành biến đổi theo doanh thu, giả định thận trọng của đội. `docs/business-context.md` của dataset chỉ ghi "Lợi ích ròng tham chiếu = biên gộp giữ được trừ chi phí vốn". Cách tính này trừ thêm chi phí vận hành, nên hồ sơ lỗ cơ cấu (như SME0007) ra lời ròng âm, khớp câu cùng file: "Hồ sơ lỗ vận hành có biên gộp bảo toàn âm. Đó là bằng chứng để không vay".
- **Nguồn trả nợ có tên**: nguồn riêng của sản phẩm trước (phải thu đã xác nhận cho bao thanh toán, đơn hàng cho tài trợ đơn hàng), rồi hóa đơn khách và đơn hàng có ngày thu trong (ngày cần tiền, ngày trả], theo ngày, cộng dồn tới số tiền vay. Các khoản này đã nằm trong dự báo; lõi không cộng chúng thêm lần nữa.
- **Giãn rồi vay**: chỉ xét khi không kênh phủ từ 70% nào về kịp; thử số ngày giãn từ số ngày trễ của đồng hồ hạn tới 30 ngày, không phụ thu.
- **Ba mức tin cậy của hạn**: 1 hóa đơn hoặc hợp đồng, 2 suy ra từ sao kê và chi định kỳ, 3 khách hoặc nhà cung cấp báo (chỉ dùng khi RM đã xác nhận). `han_tu` là tên chữ của mức này.
- **Mô phỏng giãn** (`simulate.py`, `mo_phong_gian`): dời hóa đơn gây thiếu 0–30 ngày, không phụ thu; khi vay thì cộng tiền vay từ tuần bắt đầu tính lãi tới trước tuần trả, từ tuần trả trừ lãi và phí. Đây là phép thử, không vào `plan_hash`.
- **Thay tên bằng mã** (T014): so khớp tên sau khi gấp chữ thường, bỏ dấu, gộp khoảng trắng; dataset có 10 tên đối tác khác nhau, tên nào cũng từ 5 chữ trở lên, nên không lo thay nhầm câu thường.
- **Chốt chặn**: cụm cấm "chắc chắn được" mở rộng thành "chắc chắn" (chặn cả câu phủ định, viết "chưa rõ" thay thế) và thêm "đã được chấp thuận", theo góp ý mentor. Số vô hạn trong sổ (ví dụ lãi năm tương đương khi giá trần ≥ 100% hóa đơn) không còn làm `check_text` lỗi.

- **Mức an toàn** theo luật tham chiếu: `max(14/30 × chi phí vận hành tháng, 30 triệu)`. Thiếu thực tế và nhu cầu vốn có đệm được trả **riêng**, theo đề mục 6.2.
- **Cách đếm ngày mặc định** là `lich_co_giay`: ngày lịch, cộng 2 ngày nếu hồ sơ còn thiếu giấy (giấy thiếu là dữ kiện có trong `credit_file_items`; số 2 ngày là giả định, RM sửa được cho từng giấy). Luật tham chiếu BTC dùng `tham_chieu`; `than_trong` thêm ngày làm việc và 1 ngày dự phòng. Mỗi kết luận kịp / không kịp đều ghi cách đếm đã dùng.
- **Chỗ tài liệu BTC không nói rõ** (đội tự chọn cách hiểu, ghi trong `reference.py`): điểm kỳ hạn giảm tuyến tính từ 1 về 0 giữa 1 và 1,5 lần kỳ hạn; "tuần số dư tự vượt mức an toàn" tính từ tuần thấp nhất trở đi; cách chọn ngày nguồn thu về.
- **F3**: tín hiệu 5 hiện bật từ nhóm nợ CIC 2 (đặc tả ở #7). Ngày 19/12 Luân đề xuất đổi sang từ nhóm 3 (nợ xấu), vì 22/25 sản phẩm nhận CIC 2 và luật tham chiếu đã tính CIC 2 vào lãi suất; đang chờ đội chốt. Đổi bằng `--cic-tu 3` hoặc `cic_from=3`: số hồ sơ "không nên vay" giảm từ 140 xuống 78 và SME0144 chuyển sang "có thể vay".
- **F4**: biên gộp lô hàng = giá trị hóa đơn × g / (1 − g) (README dataset: lợi ích là biên gộp của doanh thu sẽ mất). Chi phí so sánh luôn là khoản vay **rút đúng ngày**. Nếu cả hai phía đều rút đúng ngày, phụ thu 1% cho 15 ngày có lợi ở 70/1.155 hồ sơ (lợi hơn 0,1 triệu, cùng ngưỡng với code của Hiếu; trung vị 0,9 triệu), nên câu "giãn có phụ thu không bao giờ rẻ hơn" chỉ đúng khi tính lãi như tham chiếu. Ở mức 0,5% thì ngay cả khi tính như tham chiếu vẫn có hồ sơ có lợi (7 ngày: 1, 15 ngày: 19).
- **F4**: hồ sơ lỗ cơ cấu hoặc không đủ điều kiện thì không có khoản vay để so, lõi chuyển RM. Không đề xuất giãn khi RM đánh dấu nhà cung cấp nhỏ hơn và đang khó khăn (dữ liệu không có cột này).
- **F5**: chốt chặn bắt cả câu phủ định như "chưa phải đã duyệt". Đây là chủ ý: tin bị chặn thì viết lại cho rõ, thay vì để lọt.
