# Xoay Kịp · Trợ lý tư vấn vốn lưu động

RM dùng web để tìm khoản thiếu, so sánh cách xử lý, đọc phản hồi của nhà cung cấp và duyệt bản tư vấn cho khách. [Chạy sản phẩm](#chay) · [Kiểm thử](#testing) · [Tài liệu bộ đọc](docs/prompt_engineering.md)

## Lõi tính

Phần tính toán của Xoay Kịp: dòng tiền, điều kiện sản phẩm, luật tham chiếu, đồng hồ hạn, cổng "có nên vay", đàm phán giãn nợ, rút vốn đúng ngày, nhận kết quả bộ đọc tin nhắn và chốt chặn an toàn. Đây là code thuần, không gọi LLM; lớp agent gọi vào đây làm công cụ. Mọi con số đều được ghi vào **sổ phép tính** (`ledger.py`) kèm công thức và cột dữ liệu gốc, đúng yêu cầu truy vết ở đề mục 6.4.

Riêng lõi tính chỉ cần thư viện chuẩn Python 3.11 trở lên. Web và API cần cài các gói bên dưới.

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

<a id="chay"></a>
## Chạy cả sản phẩm

Mở terminal tại thư mục chứa `requirements.txt` và `web/` (trong repo nhóm là `xoay-kip/`). Chuẩn bị Python 3.11 trở lên, Node.js 24 và Corepack hoặc pnpm 10. Cấu hình đã thử trên Windows dùng Python 3.14.3, Node.js 24.14.1 và pnpm 10.34.10. Lần cài đầu cần mạng để lấy thư viện.

Giải nén dataset do BTC cấp ở ngoài repo. Thay đường dẫn ví dụ bằng thư mục có `data/working_capital.sqlite` và `practice_set/`. Giữ nguyên dữ liệu gốc. Xem [.env.example](.env.example) để biết các biến môi trường. Ứng dụng đọc biến từ tiến trình khi khởi động, không tự nạp tệp này.

**Windows PowerShell**

```powershell
$env:H4B_DATASET = 'D:\du-lieu\dataset_vong2'
$env:XOAYKIP_READER = 'luat'
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
corepack.cmd pnpm@10 --dir web install --frozen-lockfile
corepack.cmd pnpm@10 --dir web build
.\.venv\Scripts\python.exe -X utf8 -m uvicorn api.main:app --host 127.0.0.1 --port 8000
```

**macOS hoặc Linux**

```bash
export H4B_DATASET=/duong/dan/toi/dataset_vong2
export XOAYKIP_READER=luat
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
corepack pnpm@10 --dir web install --frozen-lockfile
corepack pnpm@10 --dir web build
python -X utf8 -m uvicorn api.main:app --host 127.0.0.1 --port 8000
```

Nếu đã có pnpm 10, có thể thay `corepack.cmd pnpm@10` hoặc `corepack pnpm@10` bằng `pnpm`. Lần sau chỉ cần đặt lại biến môi trường trong terminal mới, kích hoạt môi trường Python nếu dùng Bash và chạy dòng cuối. Build lại khi mã web thay đổi. Từ đây, trong PowerShell, thay `python` ở các lệnh kiểm thử bằng `.\.venv\Scripts\python.exe`.

1. Kiểm tra [sức khỏe hệ thống](http://127.0.0.1:8000/api/suc-khoe). Nếu thấy `thieu_dataset`, kiểm tra lại đường dẫn và khởi động lại máy chủ. Nếu thấy `chua_build_web` ở trang chủ, kiểm tra bước build và thư mục `web/dist/`.
2. Mở [trang giới thiệu](http://127.0.0.1:8000) rồi bấm **Dùng thử**, không cần tài khoản. Muốn bỏ bước này thì đặt `XOAYKIP_DANG_NHAP=tat` trước khi khởi động máy chủ. Ở màn **Hôm nay**, chọn khách, tích đủ hai mục đồng ý trên thẻ rồi bấm **Mở kế hoạch**. Bấm số tiền để xem phép tính, bấm một hàng để chọn phương án khác đề xuất. Ở bước **Xin giãn**, RM kiểm tra tin và quyết định có xác nhận lời hứa hay không.
3. Ở bước **Duyệt**, bấm **Duyệt kế hoạch** rồi **In hoặc lưu PDF**. Nếu chọn khác đề xuất thì phải ghi lý do. Thay đổi kế hoạch sau khi duyệt thì phải duyệt lại. Dùng đường dẫn `XOAYKIP_APP_DB` mới khi cần một lượt demo sạch, giữ lại file cũ để đối chiếu.

### Phạm vi mô phỏng và giới hạn

- Dữ liệu tình huống do BTC cung cấp. Danh mục 10 khách, danh tính RM, việc ghi nhận đồng ý và tra CIC đều phục vụ mô phỏng. Có đăng nhập cục bộ và lối dùng thử, chưa phân quyền theo RM và chưa nối đăng nhập của ngân hàng. Mọi phiên dùng chung một file trạng thái nếu trỏ cùng cơ sở dữ liệu.
- Luồng trên dùng API thật của ứng dụng và bộ đọc theo luật tại máy. `pnpm mau` chỉ phục vụ phát triển web bằng số mẫu. Bản thử không kết nối hệ thống ngân hàng, không tự gửi tin, phê duyệt khoản vay hay giải ngân.
- Kế hoạch dời cả hóa đơn sau khi xác nhận. Nếu bên bán yêu cầu trả trước một phần, RM cần kiểm tra riêng dòng tiền và làm rõ điều kiện trước khi nhận. Dự báo chưa tính lịch trả gốc của dư nợ cũ.

### Thư viện và giấy phép

Các gói trực tiếp được khai báo trong `requirements.txt` và `web/package.json`. Giữ thông báo bản quyền và giấy phép đi kèm từng gói khi phân phối.

| Thành phần | Giấy phép |
|---|---|
| FastAPI, React, React DOM, React Router, Vite, @vitejs/plugin-react, @types/node, @types/react, @types/react-dom | MIT |
| Uvicorn, HTTPX | BSD-3-Clause |
| TypeScript | Apache-2.0 |
| three.js, Lenis (trang giới thiệu) | MIT |
| GSAP (trang giới thiệu) | GSAP Standard License, dùng miễn phí: https://gsap.com/standard-license |
| Phông Be Vietnam Pro, Bricolage Grotesque và Archivo qua Fontsource | SIL OFL-1.1 |

### Cơ sở dữ liệu

| Cơ sở dữ liệu | Chứa gì | Quyền |
|---|---|---|
| Dataset của BTC (SQLite) | Hồ sơ, dòng tiền, hóa đơn, sản phẩm vay | Chỉ đọc |
| `var/app.db` (SQLite, tự tạo khi chạy) | Bốn bảng: `dong_y` khách đồng ý, `loi_hua` lời hứa của nhà cung cấp, `ban_duyet` quyết định của RM, `nhat_ky` mọi thao tác | Đọc và ghi |

- `nhat_ky` chỉ thêm được: trigger trong cơ sở dữ liệu chặn sửa và xóa.
- Mỗi thao tác của RM và dòng nhật ký đi kèm nằm trong một giao dịch: lưu hết hoặc không lưu gì.
- Cấu trúc có số phiên bản (`PRAGMA user_version`). File do bản mới hơn tạo thì không mở, để khỏi ghi hỏng.
- Không lưu nguyên văn tin nhắn. Tên khách và nhà cung cấp được thay bằng mã trước khi lưu.
- Đổi nơi lưu bằng biến `XOAYKIP_APP_DB`. Sao lưu: dừng máy chủ rồi chép file `app.db`.

Giới hạn: SQLite hợp với bản demo một máy chủ. Triển khai thật cho nhiều RM cần đăng nhập chung của ngân hàng, phân quyền và cơ sở dữ liệu máy chủ như PostgreSQL.

### API

| Đường dẫn (sau `/api`) | Việc |
|---|---|
| `GET /suc-khoe` | Máy chủ, dataset và cơ sở dữ liệu có sẵn sàng không |
| `GET /viec-hom-nay` | Danh sách khách cần gọi, xếp theo hạn |
| `POST /ho-so/{ma}/dong-y` | Ghi nhận khách đồng ý (giả lập) |
| `GET /ho-so/{ma}/ke-hoach` | Kế hoạch dòng tiền, phương án và khuyến nghị |
| `GET /ho-so/{ma}/phep-tinh/{ma_so}` | Công thức và nguồn của một con số |
| `POST /ho-so/{ma}/doc-tin` | Đọc tin trả lời của nhà cung cấp |
| `POST /ho-so/{ma}/loi-hua` | RM nhập tay kết quả |
| `POST /ho-so/{ma}/loi-hua/{id}/xac-nhan`, `.../bo` | RM nhận hoặc bỏ lời hứa, kế hoạch tính lại |
| `POST /ho-so/{ma}/duyet` | RM cho gửi hoặc trả lại |
| `GET /ho-so/{ma}/ban-cho-khach` | Tờ cho khách, chỉ mở sau khi RM cho gửi |
| `GET /ho-so/{ma}/nhat-ky` | Nhật ký của hồ sơ |
| `GET /ho-so/{ma}/xac-nhan`, `POST /ho-so/{ma}/xac-nhan-han` | Xem và ghi nhận khách đã xác nhận hạn trả |
| `GET /ket-qua-dam-phan` | Sổ kết quả xin giãn RM đã xác nhận |
| `POST /tai-khoan/dung-thu`, `dang-ky`, `dang-nhap`, `dang-xuat` | Vào dùng thử, tạo tài khoản, đăng nhập, đăng xuất |
| `GET /tai-khoan/toi`, `POST /tai-khoan/doi-ten`, `doi-mat-khau` | Xem và đổi thông tin tài khoản |

Khi chưa đăng nhập hoặc chưa vào dùng thử, API trả 401. Trừ thao tác ghi nhận đồng ý, các đường dẫn hồ sơ trả 403 nếu chưa đồng ý đủ hai mục. Khi thay đổi ngày giấy hoặc tình huống, giữ cùng tham số `giay` và `tinh_huong` cho kế hoạch, phép tính, đọc tin, nhập tay, duyệt và bản cho khách. Xem [API đang chạy](http://127.0.0.1:8000/api/docs) hoặc [OpenAPI](http://127.0.0.1:8000/api/openapi.json).

## Chạy thử lõi tính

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

`reader.read(ds, sme_id, tin, ma_hoa_don)` trả 7 trường để đưa thẳng vào `intake.read_reply`. Bản AI che tên, mã số thuế, số tài khoản trước khi gửi (`guard.mask`), mở nhãn lại trong đoạn trích, giới hạn `XOAYKIP_AI_TIMEOUT` giây (mặc định 45). Mạng lỗi, hết giờ hoặc trả lời không phải JSON thì ném `ReaderUnavailable`, không âm thầm đổi sang bộ luật: API trả 503 để RM nhập tay.

#### Bật AI tại máy cho giám khảo (`qwen2.5:7b`)

Chế độ `local` mặc định dùng `qwen2.5:7b` qua [Ollama](https://ollama.com). Tin nhắn không rời máy và không cần khóa API. Cần khoảng 5 GB ổ đĩa.

**Bước 1.** Tải và nạp mô hình:

```
ollama pull qwen2.5:7b             # tải một lần, khoảng 4,7 GB
ollama run qwen2.5:7b "xin chào"   # nạp vào bộ nhớ trước khi demo, để tin đầu không bị chậm
```

**Bước 2.** Trong khối lệnh ở mục [Chạy cả sản phẩm](#chạy-cả-sản-phẩm), thay `luat` bằng `local` ở dòng `XOAYKIP_READER`, rồi chạy như bình thường. Nếu máy chủ đang chạy thì dừng và khởi động lại, vì biến môi trường chỉ được đọc lúc khởi động.

```powershell
$env:XOAYKIP_READER = 'local'      # Windows PowerShell
```

```bash
export XOAYKIP_READER=local        # macOS hoặc Linux
```

**Bước 3.** Kiểm tra: ở bước **Xin giãn**, dán một tin rồi bấm **Đọc tin**. Kết quả phải có nhãn **AI trên máy**. Nếu thấy **Đọc theo luật** thì AI chưa được bật, xem lại bước 2.

Thời gian đọc phụ thuộc vào máy và việc mô hình đã được nạp hay chưa. Nếu cần, tăng `XOAYKIP_AI_TIMEOUT` (mặc định 45 giây). Khi Ollama chưa chạy hoặc hết giờ, API trả 503 (`ai_khong_san_sang`) để RM nhập tay. Kế hoạch vẫn giữ nguyên. Xem kết quả từng lần đo trong [bảng kết quả](eval/RESULTS.md).

## Testing

Chạy riêng bộ đối chiếu dữ liệu, bốn hồ sơ và ba ca biên bằng `python -X utf8 -m unittest tests.test_practice_set tests.test_recommend tests.test_plan_edges -v`.

### Bốn tình huống trình diễn

Dữ liệu giả lập của BTC, ngày đánh giá 03/12/2026. Số tiền là triệu đồng, đã làm tròn.

| Hồ sơ | Đầu vào | Kết quả | Vì sao đúng |
|---|---|---|---|
| **SME0009**<br>Thiếu tiền, có nhiều cách | Phân phối hàng tiêu dùng, phạm vi thị trường, CIC nhóm 1. Phải trả hóa đơn 5.780 ngày 25/12/2026. Thiếu tờ khai thuế và sao kê. | Thiếu thực tế 4.960, mức đệm 346, cần 5.306 từ 24/12/2026. Đề xuất vay `P-MB-WC` 5.306: chi phí 222, lời ròng 294. Gói VPBank gần nhất là `P-VPB-REV`: đắt hơn 32, tiền về sớm hơn 2 ngày. Gói này phủ đủ 5.306 nhờ có hàng tồn kho làm tài sản bảo đảm; vay tín chấp thì chỉ được 2.000, bằng 37,7% nhu cầu. | Không tín hiệu xấu nào bật. Gói này phủ 100% nhu cầu, rẻ hơn gói còn lại cũng phủ đủ, tiền về 15/12, trước hạn 10 ngày. Năm hóa đơn khách có tên và ngày thu, tổng 5.553, đủ trả khoản vay. Luật tham chiếu của BTC cũng chọn gói này. |
| **SME1091**<br>Chỉ tư vấn sản phẩm VPBank | Cơ khí chế tạo, phạm vi chỉ VPBank, CIC nhóm 2. Phải trả hóa đơn 4.797 ngày 19/12/2026. Thiếu đăng ký doanh nghiệp và tờ khai thuế. | Thiếu thực tế 3.158, cần 4.035 từ 17/12/2026. Đề xuất bao thanh toán `P-VPB-FACT` 4.035: chi phí 101, lời ròng 76. Cảnh báo lệch số: công nợ đã xác nhận là 5.519 trong hồ sơ, 24.455 trong sổ hóa đơn. | Bảng so sánh chỉ có sản phẩm VPBank và các cách không vay. Trong 4 gói đủ điều kiện, chỉ bao thanh toán phủ 100%, ba gói kia phủ nhiều nhất 12,4%. Xin giãn 30 ngày chỉ giảm nhu cầu 537. Nguồn trả là hóa đơn `AR-SME1091-0061`, 5.519, thu ngày 11/02/2027. |
| **SME0007**<br>Không nên vay | Logistics, phạm vi thị trường, CIC nhóm 1, đủ giấy tờ. Biên gộp 15,2%, chi phí vận hành 25,1% doanh thu. | Thiếu thực tế 3.077 nhưng khuyên **không vay**, 3/5 tín hiệu xấu bật. Việc nên làm: rà giá bán và chi phí vận hành, hỏi chủ góp vốn, lập lại kế hoạch dòng tiền. | Đang lỗ từ hoạt động chính nên vay là bù cho khoản lỗ còn tiếp diễn. Hồ sơ vẫn đủ điều kiện 6 gói, nhưng gói nào cũng ra lời ròng âm; gói hạng 1 (`P-VCB-OD`) lỗ thêm 533. Số dư không trở lại mức an toàn trong 26 tuần. |
| **SME0144**<br>Đội tự chọn: tiền vay về trễ một ngày | Phân phối hàng tiêu dùng, phạm vi thị trường, CIC nhóm 2. Phải trả hóa đơn 609 ngày 05/12/2026. Thiếu đăng ký doanh nghiệp và báo cáo tài chính. | Cần 610. Xin nhà cung cấp giãn ít nhất 1 ngày rồi vay `P-NV-FAST` 610: chi phí 22, lời ròng 3. Có sẵn việc phải làm nếu bị từ chối. `P-VPB-REV` của VPBank bị chặn vì doanh thu 4.840, dưới mức tối thiểu 8.000. | `P-NV-FAST` là gói duy nhất phủ đủ. Tính cả 2 ngày bổ sung giấy thì tiền về 06/12, trễ đúng 1 ngày; theo cách đếm của BTC, không tính ngày bổ sung giấy, thì không trễ. Nguồn trả có tên mới được 185, nên màn hình nhắc RM hỏi khách về 425 còn lại. |

Ở bước **Xin giãn**, cùng một tin cho hai lời khuyên khác nhau, và tin chưa rõ thì phải hỏi lại.

| Tin của nhà cung cấp | Hồ sơ | Kết quả | Vì sao đúng |
|---|---|---|---|
| `Cho chậm 30 ngày, thêm 2%` | SME0144 | **Nên nhận.** RM xác nhận thì hạn dời sang 04/01/2027 và không cần vay nữa. | Phụ thu 12, dưới giá trần 22, là toàn bộ chi phí khoản vay được thay thế. |
| `Cho chậm 30 ngày, thêm 2%` | SME0009 | **Nên trả giá:** xin 30 ngày, không phụ thu. | Phụ thu 116, vượt giá trần 59, là phần chi phí vay giảm được nhờ giãn. |
| `Chắc được á em, cuối tuần a báo lại` | Cả hai | **Hỏi lại.** Kế hoạch giữ nguyên. | Tin không có số ngày hay phụ thu, nên chưa phải lời hứa. |

Ba dòng trên ra cùng kết quả khi chạy qua API với `luat` và với `local` (`qwen2.5:7b`) ngày 23/12/2026. `tests/test_recommend.py` khóa kết luận của bốn hồ sơ, `tests/test_features.py` khóa hai lời khuyên. Xem lại từng hồ sơ trên web, hoặc in kế hoạch ra terminal bằng `python -X utf8 -m xoaykip_core SME0009`.

### Ca biên và bộ kiểm tự động

Ba ca biên trong `tests/test_plan_edges.py` kiểm tra khi không cần vốn, khi nợ quá hạn loại mọi kênh và khi bản sao dự báo thiếu tuần hoặc lệch số dư. Chạy toàn bộ bằng lệnh sau.

```bash
python -X utf8 -m unittest discover -s tests -v
```

Ngày 21/12/2026, chạy trên Python 3.13 với dataset BTC và các thư viện trong `requirements.txt`.

| Phạm vi | Kết quả |
|---|---|
| Repo nhóm, commit `72c5d58` | **193/193 đạt** trong 86,129 giây. |
| Bản sao thử chỉ giữ `xoay-kip/` của cùng commit | **193/193 đạt** trong 86,134 giây. |

Ngày 23/12/2026, sau khi gộp giao diện mới, đăng nhập và lối dùng thử, bộ kiểm có 222 bài: **222/222 đạt** trên Python 3.12.6, chạy trên đúng bản nộp. Bản dựng web cũng đạt.

Hai lượt ngày 21/12 chạy song song trên cùng máy, có cảnh báo kết nối SQLite chưa đóng khi kết thúc. T049 đối chiếu câu lệnh, tên mô hình và cụm cấm với [tài liệu đi kèm mã nguồn](docs/prompt_engineering.md). Trong repo nhóm, bài kiểm còn so nội dung với bản ở `round2/deliverables/`. Khi sửa tài liệu cần cập nhật cả hai bản.

Để kiểm riêng dữ liệu luyện tập, ba ca biên và bốn hồ sơ demo, chạy từ thư mục chứa `tests/`.

```bash
python -X utf8 -m unittest tests.test_practice_set tests.test_plan_edges tests.test_recommend -v
```

| Ca biên | Kết quả và lý do |
|---|---|
| SME0003 | Không cần vốn vì số dư thấp nhất vẫn đạt mức an toàn. |
| SME0006 | Nợ quá hạn khiến mọi sản phẩm bị loại. Cả phương án tham chiếu và rút đúng ngày đều không chọn khoản vay. |
| SME0009 với bản sao dự báo thiếu một tuần hoặc lệch số dư một đồng | Cả hai lần đều dừng với `ValueError` vì dự báo phải đủ 26 tuần và số dư phải khớp. Dữ liệu gốc giữ nguyên. |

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

Chi phí giãn trước và sau cũng được đối chiếu với code của Hiếu ở 2.310 cặp (hồ sơ × 7/30 ngày): khớp 2.310/2.310.

## Giả định và quy ước tính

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
- **F3** dùng ngưỡng CIC từ nhóm 3 theo T007. Muốn so với giả định cũ, dùng `--cic-tu 2`. Đây là một trong năm tín hiệu, không quyết định riêng kết quả thẩm định.
- **F4 · Trần phụ thu nội bộ**. Nếu đã có kênh kịp hạn phủ từ 70% nhu cầu, lấy chi phí vay ngay trừ chi phí vay sau giãn. Nếu phải giãn ít nhất k ngày mới kịp, lấy chi phí vay sau đúng k ngày. Trần không vượt biên gộp lô trừ chi phí vay sau giãn và không âm. Nếu vẫn trễ, xin thêm ngày. Khi chưa đủ hoặc chỉ vừa đủ số ngày cầu nối, bỏ quy đổi năm. Đây là căn cứ thương lượng của RM, không đưa vào tờ cho khách.
- **F4**: biên gộp lô hàng = giá trị hóa đơn × g / (1 − g) (README dataset: lợi ích là biên gộp của doanh thu sẽ mất). Chi phí so sánh luôn là khoản vay **rút đúng ngày**. Nếu cả hai phía đều rút đúng ngày, phụ thu 1% cho 15 ngày có lợi ở 70/1.155 hồ sơ (lợi hơn 0,1 triệu, cùng ngưỡng với code của Hiếu; trung vị 0,9 triệu), nên câu "giãn có phụ thu không bao giờ rẻ hơn" chỉ đúng khi tính lãi như tham chiếu. Ở mức 0,5% thì ngay cả khi tính như tham chiếu vẫn có hồ sơ có lợi (7 ngày: 1, 15 ngày: 19).
- **F4**: hồ sơ lỗ cơ cấu hoặc không đủ điều kiện thì không có khoản vay để so, lõi chuyển RM. Không đề xuất giãn khi RM đánh dấu nhà cung cấp nhỏ hơn và đang khó khăn (dữ liệu không có cột này).
- **F5**: chốt chặn bắt cả câu phủ định như "chưa phải đã duyệt". Đây là chủ ý: tin bị chặn thì viết lại cho rõ, thay vì để lọt.
