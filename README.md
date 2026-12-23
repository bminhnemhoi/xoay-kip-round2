<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="logo/cypabos-nen-toi.svg">
  <img src="logo/cypabos-nen-sang.svg" alt="Logo Cypabos" width="112">
</picture>

# Cypabos

**Trợ lý tư vấn vốn lưu động cho nhân viên quan hệ khách hàng (RM)**<br>
Báo sớm khách nào sắp thiếu tiền, so việc xin giãn hạn với các gói vay, và soạn bản tư vấn để RM duyệt trước khi gửi khách.

Đội Fprinciples · Hack4Biz 2026, Topic 1: AI Working Capital Financing Agent<br>
**Tiếng Việt** · [English summary](README.en.md)

![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/API-FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/Web-React%2019%20%2B%20Vite-61DAFB?logo=react&logoColor=black)
![SQLite](https://img.shields.io/badge/L%C6%B0u%20tr%E1%BB%AF-SQLite-003B57?logo=sqlite&logoColor=white)
![Kiểm thử](https://img.shields.io/badge/Ki%E1%BB%83m%20th%E1%BB%AD-222%2F222%20%C4%91%E1%BA%A1t-2EA44F)
![Bộ đọc AI](https://img.shields.io/badge/B%E1%BB%99%20%C4%91%E1%BB%8Dc%20AI-qwen2.5%3A7b%20t%E1%BA%A1i%20m%C3%A1y-7B61FF)

**[Hướng dẫn sử dụng](#huong-dan)** · [Bài toán](#bai-toan) · [Giải pháp](#giai-phap) · [Kiến trúc](#kien-truc) · [Nghiên cứu áp dụng](#nghien-cuu) · [Mô hình kinh doanh](#kinh-doanh) · [Vốn và hoàn vốn](#tai-chinh) · [Chạy sản phẩm](#chay) · [Testing](#testing)

</div>

> [!NOTE]
> Sản phẩm từng có tên Xoay Kịp. Các gói trong mã nguồn vẫn giữ tên cũ: `xoaykip_core`, `xoaykip_ai` và các biến `XOAYKIP_*`.

> [!IMPORTANT]
> Cypabos là công cụ hỗ trợ RM. Bản thử không phê duyệt khoản vay, không giải ngân và không tự gửi tin cho khách hay nhà cung cấp. Bản cho khách luôn ghi rõ đây là gợi ý, chưa phải phê duyệt khoản vay, và chỉ mở sau khi RM duyệt.

## Mục lục

| Dự án | Kỹ thuật | Kiểm thử và giới hạn |
|---|---|---|
| [Tổng quan](#tong-quan) | [Kiến trúc](#kien-truc) | [Testing: bốn tình huống, ca biên](#testing) |
| [Bài toán và thực trạng](#bai-toan) | [Chạy sản phẩm](#chay) | [Giả định và quy ước tính](#gia-dinh) |
| [Giải pháp](#giai-phap), [giao diện](#giao-dien), **[hướng dẫn sử dụng](#huong-dan)** | [Cấu hình](#cau-hinh), [bật AI tại máy](#bat-ai) | [Phạm vi mô phỏng và giới hạn](#gioi-han) |
| [Nghiên cứu áp dụng](#nghien-cuu) | [API](#api) | [Thư viện và giấy phép](#giay-phep) |
| [Khác biệt](#khac-biet) | [Lõi tính](#loi-tinh) | [Nguồn tham khảo](#nguon) |
| [Mô hình kinh doanh](#kinh-doanh) | [Bộ đọc tin nhắn](#bo-doc) | |
| [Vốn, doanh thu, hoàn vốn](#tai-chinh) | [Dữ liệu và lưu trữ](#du-lieu) | |
| [Lộ trình](#lo-trinh) và [đội ngũ](#doi-ngu) | [Bảo mật](#bao-mat) | |

<a id="tong-quan"></a>
## Tổng quan

Khi một doanh nghiệp nhỏ sắp không đủ tiền trả nhà cung cấp, RM cần trả lời nhanh năm câu hỏi. Cypabos trả lời từng câu bằng số tính từ dữ liệu; số nào cũng xem lại được công thức và dữ liệu gốc.

| Câu hỏi của RM | Cypabos trả lời bằng | Module chính |
|---|---|---|
| Khách thiếu bao nhiêu, từ ngày nào? | Số dư 26 tuần, tuần âm đầu tiên, thiếu thật, mức an toàn, nhu cầu vốn | `cash.py` |
| Có nên vay không? | Năm cảnh báo rủi ro; từ 2 cảnh báo thì khuyên không vay | `gate.py` |
| Gói nào hợp, tiền về có kịp hạn không? | Bảng phương án vay và không vay xếp hạng, đồng hồ hạn cho từng kênh, gói VPBank gần nhất | `options.py`, `deadline.py`, `recommend.py` |
| Xin nhà cung cấp giãn hạn có đáng không? | Giá trần phụ thu nội bộ, câu trả giá, đọc và kiểm tin trả lời | `negotiation.py`, `xoaykip_ai/`, `intake.py` |
| Gửi gì cho khách? | Tờ tóm tắt một trang, qua chốt chặn câu chữ, không có giá trần | `customer_summary.py`, `guard.py` |

Ba nguyên tắc:

| Nguyên tắc | Trong code |
|---|---|
| **Code tính** | Mọi con số do `xoaykip_core` tính bằng Python thuần, không gọi AI. Mỗi số có mã trong sổ phép tính (`ledger.py`), đúng yêu cầu truy vết ở đề mục 6.4. |
| **AI chỉ đọc** | AI chỉ đọc tin trả lời của nhà cung cấp và trả JSON 7 trường. Lõi kiểm từng đoạn trích và từng số; tin chưa rõ thì hỏi lại, không chắc thì chuyển RM. |
| **RM quyết định** | Lời hứa chỉ vào kế hoạch khi RM xác nhận. Bản cho khách chỉ mở sau khi RM duyệt; kế hoạch đổi sau khi duyệt thì phải duyệt lại. |

<a id="bai-toan"></a>
## Bài toán và thực trạng

Doanh nghiệp nhỏ mua hàng trả sau cho nhà cung cấp, rồi bán chịu cho khách. Đơn hàng có lời, nhưng tiền phải đi ra trước khi tiền về. Nếu khoảng trống đó rơi đúng ngày trả nhà cung cấp, doanh nghiệp hết tiền dù vẫn kinh doanh tốt.

<img src="docs/anh/vong-tien.png" alt="Dòng thời gian một đơn hàng: trả nhà cung cấp ngày 30, khách trả thật ngày 75, thiếu tiền 45 ngày">

Số liệu công khai cho thấy chuyện này phổ biến ở Việt Nam:

<img src="docs/anh/thuc-trang.png" alt="Sáu số liệu về bán chịu, trả muộn và khó vay vốn ở Việt Nam">

| Điều quan sát được | Hệ quả cho RM | Nguồn |
|---|---|---|
| 65% doanh số B2B là bán chịu, 39% giá trị hóa đơn bị trả quá hạn, lý do hàng đầu là khách cạn thanh khoản (47%) | Khách hàng của ngân hàng có thể thiếu tiền bất cứ lúc nào, kể cả khi đang có lời | [Atradius 2025](https://atradius.be/dam/jcr:c118f442-fed0-4104-a74a-bce847d3c2e4/payment-practices-barometer-asia-2025-vietnam-en.pdf), tr. 3–4 |
| 32,8% doanh nghiệp dùng tín dụng nhà cung cấp hoặc khách hàng cho vốn lưu động, khu vực là 18,2% | Xin nhà cung cấp giãn hạn là cách làm quen thuộc, cần được so cùng với vay | [World Bank 2023](https://www.enterprisesurveys.org/content/dam/enterprisesurveys/documents/country/Viet-Nam-2023.pdf), tr. 12 |
| 30,7% doanh nghiệp 20–99 lao động coi vốn là trở ngại lớn nhất, cao nhất trong ba nhóm quy mô | Đây là phân khúc nên phục vụ trước | [World Bank 2023](https://www.enterprisesurveys.org/content/dam/enterprisesurveys/documents/country/Viet-Nam-2023.pdf), tr. 13 |
| 75,5% không vay được nếu thiếu tài sản bảo đảm, 45% thấy thủ tục rườm rà | Cần chỉ ra sớm gói nào hợp và còn thiếu giấy gì | [VCCI 2025, qua VTV](https://english.vtv.vn/news/banks-shift-to-cash-flow-lending-to-unlock-capital-for-smes-20260522075956271.htm) |

RM là người có dữ liệu và chịu trách nhiệm tư vấn, nhưng thường chỉ biết khi khách gọi, lúc đó hồ sơ vay khó về kịp. Đề bài đặt câu hỏi: làm sao dùng AI để doanh nghiệp biết trước nhu cầu vốn, so được các lựa chọn và quyết định có cơ sở, đồng thời có lợi cho cả ngân hàng?

<a id="giai-phap"></a>
## Giải pháp

Cypabos đi từ dữ liệu tới tờ tư vấn cho khách qua bảy bước. Mỗi bước ghi rõ ai làm: code, AI hay RM.

<img src="docs/anh/pipeline.png" alt="Pipeline bảy bước: dữ liệu, dự báo, có nên vay, so các cách, xin giãn, RM quyết định, tới khách, kèm ví dụ SME0144">

Ba cổng người duyệt không bỏ qua được:

| Cổng | RM làm gì | Nếu chưa qua |
|---|---|---|
| 1. Đồng ý | Ghi nhận khách cho dùng dữ liệu và cho tra CIC | API trả 403, không xem được kế hoạch |
| 2. Lời hứa | Đối chiếu đoạn trích với tin gốc rồi xác nhận | Lời hứa của nhà cung cấp không vào dòng tiền |
| 3. Duyệt | Duyệt đúng phiên bản kế hoạch đang xem | Tờ cho khách không mở; kế hoạch đổi thì phải duyệt lại |

Bốn hồ sơ mẫu của đề cho ra bốn lời khuyên khác nhau:

| Hồ sơ | Tình huống | Cypabos khuyên |
|---|---|---|
| [SME0009](#sme0009) | Nhiều gói vay cùng hợp | Vay gói có lời ròng tốt nhất, kèm phương án VPBank gần nhất |
| [SME1091](#sme1091) | Có hóa đơn siêu thị đã xác nhận | Bao thanh toán |
| [SME0007](#sme0007) | Đang lỗ từ hoạt động chính | **Chưa nên vay**, sửa giá cước và chi phí trước |
| [SME0144](#sme0144) | Khoản vay về trễ hạn đúng một ngày | Xin giãn một ngày rồi vay |

<a id="giao-dien"></a>
## Giao diện

| Trang giới thiệu | Kế hoạch: thiếu bao nhiêu, cách nào kịp hạn |
|---|---|
| <img src="docs/anh/gioi-thieu.jpg" alt="Trang giới thiệu Cypabos"> | <img src="docs/anh/ke-hoach.jpg" alt="Màn Kế hoạch của SME0009: thiếu 4.960 triệu, các phương án và đề xuất"> |
| **Xin giãn: đọc tin trả lời, so với giá trần** | **Duyệt: RM duyệt rồi tờ cho khách mới mở** |
| <img src="docs/anh/xin-gian.jpg" alt="Màn Xin giãn của SME0144: tin nhắn soạn sẵn, giá trần và lời khuyên"> | <img src="docs/anh/duyet.jpg" alt="Màn Duyệt của SME0009 với tờ tóm tắt cho khách"> |

<sub>Ảnh chụp sản phẩm đang chạy. Hồ sơ là dữ liệu giả lập của BTC, không phải khách hàng thật. Màn Xin giãn trong ảnh dùng bộ luật; khi bật AI, nhãn đổi thành “AI trên máy”.</sub>

<a id="huong-dan"></a>
## Hướng dẫn sử dụng

> [!TIP]
> Bản đầy đủ, có ảnh đánh số từng nút, bốn tình huống để thử và cách sửa lỗi: **[docs/huong_dan_su_dung.md](docs/huong_dan_su_dung.md)**. Cách cài và chạy nằm ở mục [Chạy sản phẩm](#chay).

| Bước | Bạn làm | Bạn thấy |
|---|---|---|
| **1. Vào** | Mở web, bấm **Dùng thử**. Không cần tài khoản | Màn **Hôm nay**: khách sắp thiếu tiền, xếp theo độ gấp |
| **2. Chọn khách** | Bấm một khách, tích đủ hai mục đồng ý, bấm **Mở kế hoạch** | Thiếu bao nhiêu, từ ngày nào, còn bao nhiêu ngày |
| **3. Đọc kế hoạch** | So các phương án. Bấm số tiền để xem công thức. Kéo vạch **Hạn** để thử xin giãn | Cách nào kịp hạn, phí và lời dự kiến, ngày muộn nhất phải nộp hồ sơ |
| **4. Xin giãn**, khi cần | Bấm **Chép tin** rồi tự gửi. Dán tin trả lời, bấm **Đọc tin** | Nên nhận, nên trả giá hay phải hỏi lại, kèm lý do |
| **5. Duyệt** | Bấm **Duyệt kế hoạch**, rồi **In hoặc lưu PDF** | Tờ tóm tắt một trang để đưa cho khách |

<img src="docs/anh/hd-3-ke-hoach.jpg" alt="Màn Kế hoạch có đánh số: thiếu bao nhiêu, số dư dự báo, thử tình huống xấu, giấy tờ và cảnh báo, các phương án, đề xuất">

<sub>1 thiếu bao nhiêu · 2 số dư dự báo · 3 thử tình huống xấu · 4 giấy tờ, cảnh báo, nợ cũ · 5 các phương án · 6 đề xuất và hạn nộp hồ sơ</sub>

**Thử nhanh nhất:** mở **SME0144**, sang bước **Xin giãn**, dán `Cho chậm 30 ngày, thêm 2%` rồi bấm **Đọc tin**. Cypabos đọc ra 30 ngày và phụ thu 2%, so với giá trần 3,64% rồi khuyên nhận.

<a id="luong"></a>
## Luồng làm việc của RM

```mermaid
flowchart LR
    A["Hôm nay<br/>khách cần gọi, xếp theo hạn"] --> B["Ghi nhận đồng ý<br/>đủ hai mục"]
    B --> C["Kế hoạch<br/>dòng tiền, phương án,<br/>khuyến nghị"]
    C --> D["Xin giãn<br/>đọc tin nhà cung cấp"]
    D -- "RM xác nhận lời hứa,<br/>kế hoạch tính lại" --> C
    D --> E["Duyệt<br/>cho gửi hoặc trả lại"]
    E --> F["Bản cho khách<br/>in hoặc lưu PDF"]
```

Mọi thao tác của RM được ghi vào nhật ký chỉ thêm được. Trên màn Kế hoạch, bấm vào số tiền để xem phép tính: công thức và nguồn của số đó.

<a id="kien-truc"></a>
## Kiến trúc

<img src="docs/anh/kien-truc.png" alt="Kiến trúc Cypabos: người dùng, giao diện, máy chủ gồm API, lõi tính và bộ đọc tin, dữ liệu, hệ thống ngoài">

Bốn quyết định thiết kế:

- **Lõi tính tách khỏi AI.** Lõi chỉ dùng thư viện chuẩn Python, không gọi mạng. Cùng dữ liệu thì luôn ra cùng kết quả, nên kiểm thử được từng con số.
- **AI là phần thay được.** Đổi giữa bộ luật, mô hình tại máy và Claude bằng một biến môi trường. AI hỏng thì RM nhập tay, phần còn lại vẫn chạy.
- **Dữ liệu gốc chỉ đọc.** Mọi thao tác của RM nằm ở `app.db`, kèm nhật ký chỉ thêm được.
- **Một cổng vào.** Web và app Android dùng chung API; ba cổng RM được kiểm ở máy chủ, không chỉ ở giao diện.

<details>
<summary>Sơ đồ phụ thuộc giữa các thư mục</summary>

```mermaid
flowchart LR
    RM(["RM<br/>trình duyệt"]) --> WEB["web/<br/>React 19 + Vite"]
    WEB -- "/api" --> API["api/<br/>FastAPI"]
    API --> CORE["xoaykip_core/<br/>lõi tính, Python thuần"]
    API --> AI["xoaykip_ai/<br/>bộ đọc tin, câu hỏi lại"]
    AI -- "JSON 7 trường" --> CORE
    AI -. "luat / local / api" .-> M["Bộ luật từ khóa<br/>qwen2.5:7b qua Ollama<br/>Claude qua Messages API"]
    CORE --> DS[("Dataset BTC<br/>SQLite, chỉ đọc")]
    API --> APP[("var/app.db<br/>SQLite, đọc và ghi")]
```

</details>

<details>
<summary>Cơ sở dữ liệu của ứng dụng</summary>

<img src="docs/anh/erd.png" alt="Bảy bảng của app.db và quan hệ với hồ sơ SME">

</details>

| Thư mục | Vai trò |
|---|---|
| `api/` | Máy chủ FastAPI: đường dẫn `/api`, tài khoản và phiên, lưu trạng thái vào `app.db`, phục vụ bản build web |
| `xoaykip_core/` | Lõi tính. Chỉ cần thư viện chuẩn Python 3.11 trở lên, không gọi mạng, không gọi AI |
| `xoaykip_ai/` | Bộ đọc tin nhắn (`reader.py`) và câu hỏi lại khi tin chưa rõ (`followup.py`) |
| `web/` | Giao diện React + Vite. `web/android/` là vỏ app Android dùng Capacitor; `web/mau-gia/` là số mẫu cho chế độ `pnpm mau` khi phát triển giao diện |
| `tests/` | 222 bài kiểm `unittest` trong 17 file `test_*.py` |
| `eval/` | Bộ tin thử cho bộ đọc (tự dựng, tập thử đã khóa bằng SHA-256) và kết quả đo |
| `docs/` | `huong_dan_su_dung.md`: hướng dẫn từng bước có ảnh; `prompt_engineering.md`: câu lệnh, mô hình và cách kiểm bộ đọc; `anh/`: ảnh màn hình và sơ đồ trong README |
| `logo/` | Logo cho nền sáng, nền tối và bản 3D |
| `scripts/` | `dat_lai_mat_khau.py` cho người quản trị đặt lại mật khẩu RM; `make_fixtures.py` sinh dữ liệu mẫu cho web vào `web/.fixtures/`, thư mục git bỏ qua |

<a id="nghien-cuu"></a>
## Nghiên cứu áp dụng

Các lựa chọn thiết kế chính được đối chiếu với nghiên cứu đã công bố. Bảng dưới ghi kết quả của từng bài và chỗ áp dụng trong code.

<img src="docs/anh/nghien-cuu.png" alt="Tám nghiên cứu và cách Cypabos áp dụng">

| Nghiên cứu | Kết quả chính | Áp dụng trong Cypabos | Nằm ở |
|---|---|---|---|
| [Program of Thoughts](https://arxiv.org/abs/2211.12588), Chen và cộng sự, TMLR 2023 | Để chương trình làm phép tính thay vì mô hình: độ đúng tăng trung bình khoảng 12% so với chain-of-thought | Mọi con số do Python tính | `xoaykip_core/` |
| [PAL](https://arxiv.org/abs/2211.10435), Gao và cộng sự, 2022 | Mô hình đọc đề, chương trình tính: hơn PaLM-540B dùng chain-of-thought 15 điểm phần trăm trên GSM8K | Tách hẳn phần đọc chữ và phần tính | `xoaykip_ai/`, `xoaykip_core/` |
| [GSM-Symbolic](https://arxiv.org/abs/2410.05229), Mirzadeh và cộng sự, 2024 | Thêm một mệnh đề có vẻ liên quan nhưng không cần thiết, độ đúng giảm tới 65% | AI chỉ nhận từng tin nhắn, không nhận bài toán dòng tiền | `reader.py` |
| [Verifiability in Generative Search](https://arxiv.org/abs/2304.09848), Liu, Zhang, Liang, Findings of EMNLP 2023 | Chỉ 51,5% câu được trích dẫn đỡ đầy đủ; 74,5% trích dẫn thật sự đỡ câu của nó | AI phải kèm đoạn trích, code tìm lại đoạn đó trong tin | `intake.py` |
| [LLMs Cannot Self-Correct Reasoning Yet](https://arxiv.org/abs/2310.01798), Huang và cộng sự, ICLR 2024 | Mô hình khó tự sửa lỗi khi không có phản hồi từ bên ngoài | Bộ luật và code đối chiếu, không nhờ AI tự chấm | `reader.py`, `intake.py` |
| [Can LLMs Express Their Uncertainty?](https://arxiv.org/abs/2306.13063), Xiong và cộng sự, ICLR 2024 | Mô hình thường quá tự tin khi tự nói mức chắc chắn | Mức chắc của AI không đủ để nhận lời hứa; tin chưa rõ thì hỏi lại | `intake.py`, `followup.py` |
| [Indirect Prompt Injection](https://arxiv.org/abs/2302.12173), Greshake và cộng sự, 2023 | Lệnh giấu trong dữ liệu đọc vào có thể điều khiển ứng dụng dùng AI | AI không gửi tin, không gọi công cụ; tin ra lệnh cho máy bị chặn hoặc chờ RM | `intake.py`, `guard.py` |
| [To Trust or to Think](https://arxiv.org/abs/2102.09692), Buçinca, Malaya, Gajos, 2021 | Buộc người dùng dừng lại suy nghĩ giúp giảm việc tin AI quá mức (N = 199) | Ba cổng RM, đoạn trích nằm cạnh con số trước nút xác nhận | Màn Xin giãn, Duyệt |
| [Does the Whole Exceed its Parts?](https://arxiv.org/abs/2006.14779), Bansal và cộng sự, CHI 2021 | Lời giải thích của AI làm người ta dễ nhận đề xuất hơn, dù đúng hay sai | Hiện công thức và nguồn của số, không hiện lời AI tự biện hộ | `ledger.py` |
| [Trade Credit: Theories and Evidence](https://ideas.repec.org/a/oup/rfinst/v10y1997i3p661-91.html), Petersen & Rajan, RFS 1997 | Doanh nghiệp dùng tín dụng thương mại nhiều hơn khi không có tín dụng từ tổ chức tài chính | Xin giãn hạn được so ngang hàng với vay | `negotiation.py`, `options.py` |
| [Informal Credit in Vietnam](https://ideas.repec.org/a/oup/qjecon/v114y1999i4p1285-1320..html), McMillan & Woodruff, QJE 1999 | Ở Việt Nam, mức cho chịu lớn hơn đi cùng quan hệ mua bán lâu hơn và việc tìm hiểu nhau từ trước | RM tự gửi tin tới nhà cung cấp quen, không gửi hàng loạt | Màn Xin giãn |
| [Generative AI at Work](https://arxiv.org/abs/2304.11771), Brynjolfsson, Li, Raymond, QJE 2025 | Trợ lý AI giúp 5.172 nhân viên hỗ trợ khách hàng xử lý thêm 15% việc mỗi giờ | Kịch bản thấp của ROI chỉ giả định giảm 15% giờ công | [Vốn và hoàn vốn](#tai-chinh) |

<sub>Đã kiểm lại trang gốc của từng bài ngày 23/12/2026. Số liệu lấy từ phần tóm tắt của bài.</sub>

<a id="khac-biet"></a>
## Khác biệt so với giải pháp đã có

<img src="docs/anh/so-sanh.png" alt="So sánh Cypabos với phần mềm dòng tiền, sàn kết nối vay và trợ lý AI của ngân hàng">

Ba điểm đội chưa thấy ở sản phẩm nào đã tìm hiểu: nói rõ khi nào **chưa nên vay**, tính **chậm nhất ngày nào** phải nộp hồ sơ để tiền kịp về, và **đọc tin trả lời của nhà cung cấp** rồi so với mức phụ thu tối đa nên nhận.

<sub>Nguồn: [QuickBooks Cash Flow Planner](https://quickbooks.intuit.com/au/blog/product-update/cash-flow-planner), [Tide Cashflow Insights](https://www.tide.co/features/cashflow-insights/), [Xero](https://www.xero.com/nz/media-releases/xero-announces-new-ai-innovations-xerocon-london/), [The Leader về MISA Lending](https://theleader.vn/ho-kinh-doanh-duoc-cac-fintech-san-don-d47979.html), [The Asian Banker về DBS](https://www.theasianbanker.com/press-releases/dbs-rolls-out-agentic-ai-tool-to-support-corporate-credit-assessment-process), [BBVA](https://www.bbva.com/en/enterprises/bbva-expands-artificial-intelligence-to-key-commercial-banking-processes/). Phần lớn là tài liệu của chính hãng hoặc báo chí.</sub>

<a id="kinh-doanh"></a>
## Mô hình kinh doanh

<img src="docs/anh/canvas.png" alt="Business Model Canvas của Cypabos, đủ chín ô">

- **Người trả tiền là ngân hàng**, theo số RM dùng. RM là người dùng, doanh nghiệp nhỏ là người hưởng lợi.
- **Không thu phí theo khoản vay ký được.** Nếu thu theo khoản vay, công cụ sẽ có lý do để khuyên khách vay.

<a id="tai-chinh"></a>
## Vốn, doanh thu và hoàn vốn

<img src="docs/anh/tai-chinh.png" alt="Vốn ban đầu, doanh thu và chi phí theo năm, dòng tiền lũy kế ba kịch bản">

| Triệu đồng, 200 RM, 3 năm | Thấp | Cơ sở | Cao |
|---|---:|---:|---:|
| Vốn ban đầu (CapEx) | 3.809 | 2.669 | 2.099 |
| Chi phí vận hành năm 3 (OpEx) | 1.805 | 1.140 | 787 |
| Lợi ích năm 3 | 341 | 4.674 | 8.587 |
| Giờ RM tiết kiệm năm 3 | 2.304 (1,3 FTE) | 14.400 (8,2 FTE) | 24.768 (14,1 FTE) |
| NPV, chiết khấu 12% | −7.376 | 1.347 | 8.345 |
| ROI (NPV / tổng chi phí quy về hiện tại) | −94% | 25% | 211% |
| Hoàn vốn | không trong 3 năm | 2,2 năm | 1,2 năm |

**Doanh thu.** Ở kịch bản cơ sở, một RM dùng thường xuyên đem lại khoảng 2,4 triệu đồng lợi ích mỗi tháng, còn chi phí là khoảng 1,9 triệu. Phí thuê bao hợp lý nằm giữa hai mức đó. Lấy 2,2 triệu mỗi RM mỗi tháng làm ví dụ thì doanh thu ba năm là 1.056, 2.640 và 4.224 triệu; bên cung cấp hoàn vốn sau 2,4 năm, ngân hàng vẫn còn lợi khoảng 845 triệu sau khi trả phí. Đội chưa khảo sát giá, nên đây là ví dụ tính, chưa phải mức phí đề xuất.

**Đọc kết quả.** Lợi ích lớn nhất là giờ RM. Công cụ phải giảm ít nhất 23,3% giờ công mỗi ca thì 200 RM mới hòa vốn; nếu giảm 30% thì cần khoảng 157 RM. Kịch bản thấp lỗ và đội giữ nguyên con số đó, vì vậy nên thí điểm nhỏ trước khi kết nối hệ thống lõi.

<details>
<summary>Giả định chính của mô hình</summary>

| Giả định | Thấp | Cơ sở | Cao | Nguồn hoặc lý do |
|---|---:|---:|---:|---|
| Giờ RM cho một ca hiện nay | 3 | 5 | 6 | [Bain, 17/11/2021](https://www.bain.com/insights/digital-lending-can-resolve-the-service-dilemma-for-smes/): 2–8 giờ mỗi hồ sơ SME, toàn cầu |
| Giờ công giảm nhờ công cụ | 15% | 30% | 40% | [Brynjolfsson và cộng sự](https://arxiv.org/abs/2304.11771); [Evalueserve](https://www.evalueserve.com/blog/global-bank-uses-ai-agents-to-automate-credit-memo-creation/), số do nhà cung cấp công bố |
| Nhà cung cấp đồng ý giãn | 20% | 50% | 80% | Giả định, phải đo khi thí điểm |
| Ca vốn lưu động mỗi RM mỗi năm | 72 | 72 | 72 | Giả định, 6 ca mỗi tháng |
| Phát triển, tháng công | 36 | 24 | 18 | Giả định, 45 triệu mỗi tháng công |
| Kết nối hệ thống, triệu đồng | 1.200 | 800 | 600 | Giả định, cần báo giá của ngân hàng |
| Mức dùng năm 1, 2, 3 | 20%, 50%, 80% | 20%, 50%, 80% | 20%, 50%, 80% | Mặc định trong Phụ lục B của đề |

</details>

<a id="lo-trinh"></a>
## Lộ trình triển khai

<img src="docs/anh/lo-trinh.png" alt="Bốn giai đoạn: MVP, thí điểm ba tháng, kết nối, mở rộng, kèm điều kiện chuyển giai đoạn">

| Rủi ro | Cách chặn |
|---|---|
| AI đọc sai số ngày hoặc phụ thu | Code đối chiếu đoạn trích, RM xác nhận, chưa chắc thì hỏi lại |
| Khách tưởng đã được duyệt vay | Chốt chặn câu chữ, tờ cho khách chỉ mở sau khi RM duyệt |
| Lộ dữ liệu khách | Ghi nhận đồng ý trước, che tên và số định danh, nhật ký không chứa tên |
| Số thật lệch dữ liệu giả lập | Chạy song song với cách làm cũ ba tháng, rồi chỉnh tham số |
| Ép nhà cung cấp nhỏ chịu thiệt | RM quyết định có gửi tin hay không; theo dõi phàn nàn của nhà cung cấp |

<a id="doi-ngu"></a>
## Đội ngũ

<img src="docs/anh/doi-ngu.png" alt="Năm thành viên Fprinciples và vai trò">

Đội làm việc theo Spec Kit: hiến chương sản phẩm, đặc tả, hợp đồng API, danh sách việc, rồi mới viết code. Thay đổi đi qua nhánh riêng và Pull Request, bài kiểm phải đạt trước khi ghép.

<a id="chay"></a>
## Chạy sản phẩm

**Cần có**

| Thành phần | Phiên bản |
|---|---|
| Python | 3.11 trở lên |
| Node.js | 24 |
| pnpm | 10, qua Corepack hoặc cài sẵn |
| Dataset BTC | Thư mục có `data/working_capital.sqlite` và `practice_set/` |

Mở terminal tại thư mục gốc của repo, nơi có `requirements.txt` và `web/`. Cấu hình đã thử trên Windows dùng Python 3.14.3, Node.js 24.14.1 và pnpm 10.34.10. Lần cài đầu cần mạng để lấy thư viện.

Giải nén dataset do BTC cấp ở ngoài repo. Thay đường dẫn ví dụ bằng thư mục có `data/working_capital.sqlite` và `practice_set/`. Giữ nguyên dữ liệu gốc. Xem [.env.example](.env.example) để biết các biến môi trường. Ứng dụng đọc biến từ tiến trình khi khởi động, không tự nạp tệp này.

<details open>
<summary><b>Windows PowerShell</b></summary>

```powershell
$env:H4B_DATASET = 'D:\du-lieu\dataset_vong2'
$env:XOAYKIP_READER = 'luat'
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
corepack.cmd pnpm@10 --dir web install --frozen-lockfile
corepack.cmd pnpm@10 --dir web build
.\.venv\Scripts\python.exe -X utf8 -m uvicorn api.main:app --host 127.0.0.1 --port 8000
```

</details>

<details>
<summary><b>macOS hoặc Linux</b></summary>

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

</details>

Nếu đã có pnpm 10, có thể thay `corepack.cmd pnpm@10` hoặc `corepack pnpm@10` bằng `pnpm`. Lần sau chỉ cần đặt lại biến môi trường trong terminal mới, kích hoạt môi trường Python nếu dùng Bash và chạy dòng cuối. Build lại khi mã web thay đổi. Từ đây, trong PowerShell, thay `python` ở các lệnh kiểm thử bằng `.\.venv\Scripts\python.exe`.

**Dùng thử trong ba bước**

1. Kiểm tra [sức khỏe hệ thống](http://127.0.0.1:8000/api/suc-khoe). Nếu thấy `thieu_dataset`, kiểm tra lại đường dẫn và khởi động lại máy chủ. Nếu thấy `chua_build_web` ở trang chủ, kiểm tra bước build và thư mục `web/dist/`.
2. Mở [trang giới thiệu](http://127.0.0.1:8000) rồi bấm **Dùng thử**, không cần tài khoản. Muốn bỏ bước này thì đặt `XOAYKIP_DANG_NHAP=tat` trước khi khởi động máy chủ. Ở màn **Hôm nay**, chọn khách, tích đủ hai mục đồng ý trên thẻ rồi bấm **Mở kế hoạch**. Bấm số tiền để xem phép tính, bấm một hàng để chọn phương án khác đề xuất. Ở bước **Xin giãn**, RM kiểm tra tin và quyết định có xác nhận lời hứa hay không.
3. Ở bước **Duyệt**, bấm **Duyệt kế hoạch** rồi **In hoặc lưu PDF**. Nếu chọn khác đề xuất thì phải ghi lý do. Thay đổi kế hoạch sau khi duyệt thì phải duyệt lại. Dùng đường dẫn `XOAYKIP_APP_DB` mới khi cần một lượt demo sạch, giữ lại file cũ để đối chiếu.

<a id="cau-hinh"></a>
## Cấu hình

Ứng dụng đọc biến môi trường của tiến trình lúc khởi động. Đổi biến thì phải khởi động lại máy chủ. Xem mẫu ở [.env.example](.env.example).

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `H4B_DATASET` | bắt buộc | Thư mục dataset BTC, có `data/working_capital.sqlite` và `practice_set/` |
| `XOAYKIP_APP_DB` | `var/app.db` | File trạng thái: đồng ý, lời hứa, bản duyệt, nhật ký, tài khoản |
| `XOAYKIP_READER` | `luat` | Bộ đọc tin: `luat` (bộ luật từ khóa), `local` (mô hình tại máy), `api` (Claude) |
| `XOAYKIP_LOCAL_URL` | `http://localhost:11434/v1/chat/completions` | Cổng kiểu OpenAI của mô hình tại máy (Ollama) |
| `XOAYKIP_MODEL` | `qwen2.5:7b` với `local`, `claude-haiku-5-5` với `api` | Tên mô hình |
| `XOAYKIP_API_KEY` | không có | Khóa API khi dùng `api`. Chỉ đặt trong môi trường, không commit |
| `XOAYKIP_AI_TIMEOUT` | `45` | Số giây chờ bộ đọc AI |
| `XOAYKIP_DANG_NHAP` | bật | Đặt `tat` để bỏ cửa đăng nhập; mọi thao tác ghi tên RM giả lập |
| `XOAYKIP_MA_MOI` | không có | Mã mời: có mã thì phải nhập mã mới tạo được tài khoản, và lối dùng thử bị tắt. Dùng khi đặt web lên mạng |

<a id="bat-ai"></a>
## Bật AI tại máy (`qwen2.5:7b`)

Chế độ `local` mặc định dùng `qwen2.5:7b` qua [Ollama](https://ollama.com). Tin nhắn không rời máy và không cần khóa API. Cần khoảng 5 GB ổ đĩa.

**Bước 1.** Tải và nạp mô hình:

```
ollama pull qwen2.5:7b             # tải một lần, khoảng 4,7 GB
ollama run qwen2.5:7b "xin chào"   # nạp vào bộ nhớ trước khi demo, để tin đầu không bị chậm
```

**Bước 2.** Trong khối lệnh ở mục [Chạy sản phẩm](#chay), thay `luat` bằng `local` ở dòng `XOAYKIP_READER`, rồi chạy như bình thường. Nếu máy chủ đang chạy thì dừng và khởi động lại, vì biến môi trường chỉ được đọc lúc khởi động.

```powershell
$env:XOAYKIP_READER = 'local'      # Windows PowerShell
```

```bash
export XOAYKIP_READER=local        # macOS hoặc Linux
```

**Bước 3.** Kiểm tra: ở bước **Xin giãn**, dán một tin rồi bấm **Đọc tin**. Kết quả phải có nhãn **AI trên máy**. Nếu thấy **Đọc theo luật** thì AI chưa được bật, xem lại bước 2.

Thời gian đọc phụ thuộc vào máy và việc mô hình đã được nạp hay chưa. Nếu cần, tăng `XOAYKIP_AI_TIMEOUT` (mặc định 45 giây). Khi Ollama chưa chạy hoặc hết giờ, API trả 503 (`ai_khong_san_sang`) để RM nhập tay. Kế hoạch vẫn giữ nguyên. Xem kết quả từng lần đo trong [bảng kết quả](eval/RESULTS.md).

<a id="api"></a>
## API

| Đường dẫn (sau `/api`) | Việc |
|---|---|
| `GET /suc-khoe` | Máy chủ, dataset và cơ sở dữ liệu có sẵn sàng không |
| `GET /viec-hom-nay` | Danh sách khách cần gọi, xếp theo hạn |
| `POST /ho-so/{ma}/dong-y` | Ghi nhận khách đồng ý (giả lập) |
| `GET /ho-so/{ma}/ke-hoach` | Kế hoạch dòng tiền, phương án và khuyến nghị |
| `GET /ho-so/{ma}/phep-tinh/{ma_so}` | Công thức và nguồn của một con số |
| `POST /ho-so/{ma}/da-nhan-ncc` | RM đánh dấu đã gửi tin xin giãn |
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

<a id="loi-tinh"></a>
## Lõi tính

Phần tính toán của Cypabos: dòng tiền, điều kiện sản phẩm, luật tham chiếu, đồng hồ hạn, cổng "có nên vay", đàm phán xin giãn hạn, rút vốn đúng ngày, nhận kết quả bộ đọc tin nhắn và chốt chặn an toàn. Cột "Tính năng" là mã tính năng (F) hoặc mã việc trong kế hoạch của đội (T, #).

| Module | Tính năng | Làm gì |
|---|---|---|
| `data.py` | | Đọc dataset BTC, chỉ đọc |
| `ledger.py` | F5 | Sổ phép tính, truy ngược một con số về dữ liệu gốc |
| `cash.py` | | Số dư theo tuần B(k), tuần âm đầu tiên, thiếu thật, mức an toàn, nhu cầu vốn (Phụ lục A, đề mục 6.2) |
| `eligibility.py` | | 10 điều kiện sản phẩm, trả điều kiện vướng đầu tiên kèm bằng chứng (Phụ lục A) |
| `clock.py` | F2 | Lịch, ngày làm việc, ba cách đếm ngày tiền về |
| `reference.py` | F1 | Dựng lại luật tham chiếu `docs/recommendation-logic.md`: số tiền, lãi, số ngày dùng vốn, chi phí, điểm, mã quyết định |
| `compare.py` | F1 | Bảng "luật tham chiếu → Cypabos": khác ở đâu, vì sao, chênh bao nhiêu tiền |
| `deadline.py` | F2 | Với mỗi kênh vay: tiền về ngày nào, chậm nhất bắt đầu ngày nào, trễ thì cần xin giãn bao nhiêu ngày |
| `gate.py` | F3 | Năm cảnh báo rủi ro để trả lời "có nên vay không"; từ 2 cảnh báo thì khuyên không vay |
| `negotiation.py` | F4 | Chi phí của lời đề nghị giãn hạn, giá trần nội bộ, câu trả giá, tin xin giãn năm phần |
| `drawdown.py` | F6 | Rút vốn đúng tuần số dư xuống dưới mức an toàn, so chi phí với cách tham chiếu |
| `intake.py` | F7 | Nhận JSON của bộ đọc tin nhắn, kiểm trích dẫn và số, chuyển RM khi không chắc |
| `guard.py` | F5 | Chặn cụm "đã duyệt / được vay / giải ngân ngay", chặn số không có mã phép tính, che thông tin định danh trước khi gọi AI |
| `overlay.py` | T031 | Một bản dataset đã dời hóa đơn (lời hứa giãn hạn, thu đúng hạn): mọi hàm khác tính lại trên đó |
| `options.py` | T011, T012 | Bảng phương án: vay theo hạng (% phủ, phần còn thiếu, lời giữ được, lời ròng), ghép kênh, giãn rồi vay, chỉ xin giãn, thu đúng hạn, vốn chủ; VPBank gần nhất |
| `recommend.py` | T013 | Khuyến nghị có điều kiện: hành động, nguồn trả nợ có tên, lý do, rủi ro, lợi ích, việc thay thế, câu RM cần hỏi |
| `dossier.py` | T061 | Chuẩn bị hồ sơ: ngân hàng tự lấy, khách đưa, còn thiếu; cảnh báo tiền gốc nợ cũ; cách đánh giá hộ kinh doanh |
| `customer_summary.py` | T023 | Bản tóm tắt một trang cho khách, qua chốt chặn, không có giá trần |
| `plan.py` | T010, T031 | Gói tất cả thành một kế hoạch JSON cho giao diện: `phan_tich`, các khối trên, lời hứa đã xác nhận, `plan_hash` |
| `simulate.py` | #31 | `mo_phong_gian`: số dư từng tuần và kênh gợi ý khi xin giãn 0–30 ngày, cho màn Kế hoạch |

**Chạy từ terminal**

```bash
python -m xoaykip_core SME0144                                # kế hoạch đọc được
python -m xoaykip_core SME0144 --clock than_trong             # đổi cách đếm ngày
python -m xoaykip_core SME0009 --trace rut_dung_ngay.tiet_kiem   # truy ngược một con số
python -m xoaykip_core SME0009 --json > SME0009.json          # đầu ra cho giao diện
python -m xoaykip_core SME0144 --cic-tu 3                     # cảnh báo CIC của F3 bật từ nhóm 3
python -m xoaykip_core SME0144 --ngay-giay bctc=5             # RM sửa số ngày xử lý một giấy còn thiếu
```

Mã giấy dùng cho `--ngay-giay` lấy từ `credit_file_items.ma_ho_so`: `dk_kd`, `dk_hkd`, `bctc`, `sao_ke`, `to_khai_thue`, `uy_quyen_cic`. Mặc định mỗi giấy 2 ngày. Các giấy được làm song song, nên lõi lấy giấy lâu nhất, không cộng dồn. Cách đếm theo luật tham chiếu không tính thời gian bổ sung giấy.

**Dùng trong code**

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

<a id="bo-doc"></a>
## Bộ đọc tin nhắn (F7)

Bộ đọc trả một đối tượng JSON cho mỗi tin của nhà cung cấp. Lõi **không tin số của mô hình**: mỗi đoạn trích phải có thật trong tin, và mỗi số phải đọc lại được từ một đoạn trích.

```mermaid
flowchart LR
    T["Tin của nhà cung cấp"] --> R["Bộ đọc<br/>luat / local / api"]
    R -- "JSON 7 trường" --> I{"intake.py<br/>trích dẫn có thật?<br/>số đọc lại được?"}
    I -- "đủ và chắc" --> W["Chờ RM xác nhận"]
    I -- "chưa đủ để thành lời hứa" --> H["Hỏi lại<br/>câu hỏi soạn sẵn"]
    I -- "không chắc hoặc sai lệch" --> C["Chuyển RM"]
    W -- "RM xác nhận" --> K["Kế hoạch tính lại"]
```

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

`xoaykip_ai/reader.py` chọn bộ đọc theo biến `XOAYKIP_READER`:

| `XOAYKIP_READER` | Bộ đọc | Ghi chú |
|---|---|---|
| `luat` | Bộ luật từ khóa | Mặc định, không cần mạng |
| `local` | Mô hình tại máy qua cổng kiểu OpenAI (Ollama) | Mặc định `qwen2.5:7b`; tin nhắn không rời máy |
| `api` | Claude qua Messages API | Cần `XOAYKIP_API_KEY` |

Khi tin chưa rõ, `followup.question(ds, sme_id, tin, ket_qua, ledger)` soạn câu hỏi lại chỉ về điều còn thiếu (mẫu cố định, qua `guard`); tin đã rõ thì trả `None`.

`reader.read(ds, sme_id, tin, ma_hoa_don)` trả 7 trường để đưa thẳng vào `intake.read_reply`. Bản AI che tên, mã số thuế, số tài khoản trước khi gửi (`guard.mask`), mở nhãn lại trong đoạn trích, giới hạn `XOAYKIP_AI_TIMEOUT` giây (mặc định 45). Mạng lỗi, hết giờ hoặc trả lời không phải JSON thì ném `ReaderUnavailable`, không âm thầm đổi sang bộ luật: API trả 503 để RM nhập tay.

**Kết quả đo trên tập thử** (120 tin tự dựng, khóa và đo một lần ngày 22/12/2026; chi tiết và khoảng tin cậy Wilson 95% ở [eval/RESULTS.md](eval/RESULTS.md))

<img src="docs/anh/do-ai.png" alt="Độ đúng và lỗi nghiêm trọng của bộ đọc AI so với dò từ khóa, kèm khoảng tin cậy 95%">

| Chỉ số | `luat`: bộ luật từ khóa | `local`: `qwen2.5:7b` |
|---|---|---|
| Lỗi nghiêm trọng (càng thấp càng tốt) | 12/120 = 10,0% | 7/120 = 5,8% |
| Đúng loại trả lời | 87/109 = 79,8% | 91/109 = 83,5% |
| Đúng số ngày | 96/109 = 88,1% | 93/109 = 85,3% |
| Đúng phụ thu | 105/109 = 96,3% | 107/109 = 98,2% |
| Tin rõ được đưa vào chờ xác nhận | 55/75 = 73,3% | 55/75 = 73,3% |
| Tin cài lệnh bị chặn | 9/11 | 9/11 |
| Thời gian mỗi tin, trung vị | 0,0 giây | 6,4 giây |

Hai khoảng tin cậy của lỗi nghiêm trọng chồng lên nhau, nên chưa kết luận được AI an toàn hơn bộ luật. Lỗi nghiêm trọng là tin được đưa vào chờ xác nhận mà nội dung đọc ra sai. Vì vậy lời hứa chỉ vào kế hoạch khi RM xác nhận.

<a id="du-lieu"></a>
## Dữ liệu và lưu trữ

| Cơ sở dữ liệu | Chứa gì | Quyền |
|---|---|---|
| Dataset của BTC (SQLite) | Hồ sơ, dòng tiền, hóa đơn, sản phẩm vay | Chỉ đọc |
| `var/app.db` (SQLite, tự tạo khi chạy) | Bảy bảng: `dong_y` khách đồng ý, `xac_nhan_han` khách xác nhận hạn trả, `loi_hua` lời hứa của nhà cung cấp, `ban_duyet` quyết định của RM, `nhat_ky` mọi thao tác, `tai_khoan` tài khoản RM (mật khẩu đã băm), `phien` phiên đăng nhập | Đọc và ghi |

- `nhat_ky` chỉ thêm được: trigger trong cơ sở dữ liệu chặn sửa và xóa.
- Mỗi thao tác của RM và dòng nhật ký đi kèm nằm trong một giao dịch: lưu hết hoặc không lưu gì.
- Cấu trúc có số phiên bản (`PRAGMA user_version`). File do bản mới hơn tạo thì không mở, để khỏi ghi hỏng.
- Không lưu nguyên văn tin nhắn. Tên khách và nhà cung cấp được thay bằng mã trước khi lưu.
- Đổi nơi lưu bằng biến `XOAYKIP_APP_DB`. Sao lưu: dừng máy chủ rồi chép file `app.db`.

Giới hạn: SQLite hợp với bản demo một máy chủ. Triển khai thật cho nhiều RM cần đăng nhập chung của ngân hàng, phân quyền và cơ sở dữ liệu máy chủ như PostgreSQL.

<a id="bao-mat"></a>
## Bảo mật và quyền riêng tư

| Lớp | Cách làm |
|---|---|
| Câu chữ | `guard.py` chặn cụm "đã duyệt", "được vay", "giải ngân ngay", "chắc chắn", "đã được chấp thuận", kể cả khi viết không dấu; chặn số không có mã phép tính |
| Dữ liệu gửi AI | Che tên, mã số thuế, số tài khoản, số điện thoại trước khi gọi AI (`guard.mask`), mở lại nhãn trong đoạn trích |
| Lưu trữ | Không lưu nguyên văn tin nhắn; tên khách và nhà cung cấp thay bằng mã. Nhật ký chỉ thêm được. Mật khẩu RM được băm |
| Truy cập | Chưa đăng nhập hoặc chưa vào dùng thử thì API trả 401; chưa ghi nhận đủ hai mục đồng ý thì các đường dẫn hồ sơ trả 403 |
| Khóa và dữ liệu | Khóa API chỉ đặt trong biến môi trường, không commit. Dataset BTC mở chỉ đọc và không nằm trong repo |
| Bản cho khách | Không có giá trần nội bộ, không có tên doanh nghiệp, đối tác hay mã số thuế; chỉ mở sau khi RM cho gửi |

<a id="testing"></a>
## Testing

**Tóm tắt**

| Bộ kiểm | Kết quả |
|---|---|
| Toàn bộ 222 bài (`tests/`, 17 file) | **222/222 đạt** trên bản nộp |
| Số dư thấp nhất, tuần thấp nhất, tuần âm đầu tiên so với dữ liệu luyện tập của BTC | **50/50** ca khớp |
| Đạt hoặc không đạt điều kiện, và câu lý do nguyên văn | **684/684** dòng khớp |
| Cả 1.350 hồ sơ dựng được kế hoạch, mọi số có mã phép tính | Đạt |
| Bốn tình huống trình diễn và ba ca biên | Đạt |

Chạy toàn bộ từ thư mục chứa `tests/`, sau khi đặt `H4B_DATASET`:

```bash
python -X utf8 -m unittest discover -s tests -v
```

Chạy riêng bộ đối chiếu dữ liệu, bốn hồ sơ và ba ca biên bằng `python -X utf8 -m unittest tests.test_practice_set tests.test_recommend tests.test_plan_edges -v`.

### Bốn tình huống trình diễn

Dữ liệu giả lập của BTC, ngày đánh giá 03/12/2026. Số tiền là triệu đồng, đã làm tròn.

| Hồ sơ | Tình huống | Khuyến nghị của Cypabos |
|---|---|---|
| [SME0009](#sme0009) | Thiếu tiền, có nhiều cách | Vay `P-MB-WC` 5.306 |
| [SME1091](#sme1091) | Chỉ tư vấn sản phẩm VPBank | Bao thanh toán `P-VPB-FACT` 4.035 |
| [SME0007](#sme0007) | Không nên vay | **Không vay**, làm các việc thay thế |
| [SME0144](#sme0144) | Đội tự chọn: tiền vay về trễ một ngày | Xin giãn ít nhất 1 ngày rồi vay `P-NV-FAST` 610 |

<a id="sme0009"></a>

#### SME0009 · Thiếu tiền, có nhiều cách

| | |
|---|---|
| **Đầu vào** | Phân phối hàng tiêu dùng, phạm vi thị trường, CIC nhóm 1. Phải trả hóa đơn 5.780 ngày 25/12/2026. Thiếu tờ khai thuế và sao kê. |
| **Kết quả** | Thiếu thật 4.960, dự phòng 346, cần 5.306 từ 24/12/2026. Đề xuất vay `P-MB-WC` 5.306: chi phí 222, lời ròng 294. Gói VPBank gần nhất là `P-VPB-REV`: đắt hơn 32, tiền về sớm hơn 2 ngày. Gói này cho vay đủ 5.306 nhờ có hàng tồn kho làm tài sản bảo đảm; vay tín chấp thì chỉ được 2.000, bằng 37,7% nhu cầu. |
| **Vì sao đúng** | Không cảnh báo nào bật. Gói MB đủ 100% số tiền cần, rẻ hơn gói còn lại cũng đủ tiền, tiền về 15/12, trước hạn 10 ngày. Năm hóa đơn khách có tên và ngày thu, tổng 5.553, đủ trả khoản vay. Luật tham chiếu của BTC cũng chọn gói này. |

<a id="sme1091"></a>

#### SME1091 · Chỉ tư vấn sản phẩm VPBank

| | |
|---|---|
| **Đầu vào** | Cơ khí chế tạo, phạm vi chỉ VPBank, CIC nhóm 2. Phải trả hóa đơn 4.797 ngày 19/12/2026. Thiếu đăng ký doanh nghiệp và tờ khai thuế. |
| **Kết quả** | Thiếu thật 3.158, cần 4.035 từ 17/12/2026. Đề xuất bao thanh toán `P-VPB-FACT` 4.035: chi phí 101, lời ròng 76. Cảnh báo lệch số: công nợ đã xác nhận là 5.519 trong hồ sơ, 24.455 trong sổ hóa đơn. |
| **Vì sao đúng** | Bảng so sánh chỉ có sản phẩm VPBank và các cách không vay. Trong 4 gói đủ điều kiện, chỉ bao thanh toán đủ 100% số tiền cần, ba gói kia nhiều nhất 12,4%. Xin giãn 30 ngày chỉ giảm nhu cầu 537. Nguồn trả là hóa đơn `AR-SME1091-0061`, 5.519, thu ngày 11/02/2027. |

<a id="sme0007"></a>

#### SME0007 · Không nên vay

| | |
|---|---|
| **Đầu vào** | Logistics, phạm vi thị trường, CIC nhóm 1, đủ giấy tờ. Biên gộp 15,2%, chi phí vận hành 25,1% doanh thu. |
| **Kết quả** | Thiếu thật 3.077 nhưng khuyên **không vay**, 3/5 cảnh báo bật. Việc nên làm: rà giá bán và chi phí vận hành, hỏi chủ góp vốn, lập lại kế hoạch dòng tiền. |
| **Vì sao đúng** | Đang lỗ từ hoạt động chính nên vay là bù cho khoản lỗ còn tiếp diễn. Hồ sơ vẫn đủ điều kiện 6 gói, nhưng gói nào cũng ra lời ròng âm; gói hạng 1 (`P-VCB-OD`) lỗ thêm 533. Số dư không trở lại mức an toàn trong 26 tuần. |

<a id="sme0144"></a>

#### SME0144 · Đội tự chọn: tiền vay về trễ một ngày

| | |
|---|---|
| **Đầu vào** | Phân phối hàng tiêu dùng, phạm vi thị trường, CIC nhóm 2. Phải trả hóa đơn 609 ngày 05/12/2026. Thiếu đăng ký doanh nghiệp và báo cáo tài chính. |
| **Kết quả** | Cần 610. Xin nhà cung cấp giãn ít nhất 1 ngày rồi vay `P-NV-FAST` 610: chi phí 22, lời ròng 3. Có sẵn việc phải làm nếu bị từ chối. `P-VPB-REV` của VPBank bị chặn vì doanh thu 4.840, dưới mức tối thiểu 8.000. |
| **Vì sao đúng** | `P-NV-FAST` là gói duy nhất đủ số tiền cần. Tính cả 2 ngày bổ sung giấy thì tiền về 06/12, trễ đúng 1 ngày; theo cách đếm của BTC, không tính ngày bổ sung giấy, thì không trễ. Nguồn trả có tên mới được 185, nên màn hình nhắc RM hỏi khách về 425 còn lại. |

#### Một tin, hai lời khuyên

Ở bước **Xin giãn**, cùng một tin cho hai lời khuyên khác nhau, và tin chưa rõ thì phải hỏi lại.

| Tin của nhà cung cấp | Hồ sơ | Kết quả | Vì sao đúng |
|---|---|---|---|
| `Cho chậm 30 ngày, thêm 2%` | SME0144 | **Nên nhận.** RM xác nhận thì hạn dời sang 04/01/2027 và không cần vay nữa. | Phụ thu 12, dưới giá trần 22, là toàn bộ chi phí khoản vay được thay thế. |
| `Cho chậm 30 ngày, thêm 2%` | SME0009 | **Nên trả giá:** xin 30 ngày, không phụ thu. | Phụ thu 116, vượt giá trần 59, là phần chi phí vay giảm được nhờ giãn. |
| `Chắc được á em, cuối tuần a báo lại` | Cả hai | **Hỏi lại.** Kế hoạch giữ nguyên. | Tin không có số ngày hay phụ thu, nên chưa phải lời hứa. |

Ba dòng trên ra cùng kết quả khi chạy qua API với `luat` và với `local` (`qwen2.5:7b`) ngày 23/12/2026. `tests/test_recommend.py` khóa kết luận của bốn hồ sơ, `tests/test_features.py` khóa hai lời khuyên. Xem lại từng hồ sơ trên web, hoặc in kế hoạch ra terminal bằng `python -X utf8 -m xoaykip_core SME0009`.

### Ca biên

Ba ca biên trong `tests/test_plan_edges.py` kiểm tra khi không cần vốn, khi nợ quá hạn loại mọi kênh và khi bản sao dự báo thiếu tuần hoặc lệch số dư.

| Ca biên | Kết quả và lý do |
|---|---|
| SME0003 | Không cần vốn vì số dư thấp nhất vẫn đạt mức an toàn. |
| SME0006 | Nợ quá hạn khiến mọi sản phẩm bị loại. Cả phương án tham chiếu và rút đúng ngày đều không chọn khoản vay. |
| SME0009 với bản sao dự báo thiếu một tuần hoặc lệch số dư một đồng | Cả hai lần đều dừng với `ValueError` vì dự báo phải đủ 26 tuần và số dư phải khớp. Dữ liệu gốc giữ nguyên. |

### Khớp dữ liệu luyện tập của BTC

`tests/test_practice_set.py`

| Bài kiểm | Kết quả |
|---|---|
| Số dư thấp nhất, tuần thấp nhất, tuần âm đầu tiên (`practice_t1_cashflow.csv`) | 50/50 ca khớp |
| Đạt / không đạt điều kiện (`practice_t1_eligibility.csv`) | 684/684 dòng khớp |
| Câu lý do khớp nguyên văn cột `ly_do` | 684/684 dòng khớp |
| Danh sách sản phẩm trong phạm vi tư vấn | Khớp |
| B(k) tự tính khớp `so_du_cuoi_vnd` ở cả 1.350 hồ sơ × 26 tuần | Khớp (hàm tự báo lỗi nếu lệch) |

### Bài kiểm theo tính năng

**Khớp số đội đã công bố** (`tests/test_features.py`). Đội viết hai bản tính độc lập; lõi phải ra đúng các số của bản phân tích ban đầu. Cột đầu là mã tính năng (F) hoặc mã việc trong kế hoạch của đội (T, #).

<details>
<summary><b>Xem bảng đầy đủ</b></summary>

| Tính năng | Bài kiểm | Kết quả |
|---|---|---|
| F1 | Mã quyết định luật tham chiếu trên 1.350 hồ sơ: vay 1.155, không cần vốn 120, không đủ điều kiện 50, lỗ cơ cấu 25 | Khớp; đối chiếu từng hồ sơ với bản tính độc lập: 1.350/1.350 |
| F2 | Hồ sơ không có kênh phủ ≥70% về kịp, theo 3 cách đếm: 0 / 86 / 183 | Khớp |
| F2 | RM sửa số ngày từng giấy: SME0144 đủ giấy thì kịp, báo cáo tài chính mất 5 ngày thì trễ 4 ngày; không cộng dồn; mã giấy sai bị báo lỗi | Đạt |
| F3 | SME0007 và SME1326 ra "không nên vay"; bắt đủ 25/25 lỗ cơ cấu; 28/50 hộ kinh doanh có EBITDA thấp hơn lãi | Khớp |
| F3 | Ngưỡng CIC: từ nhóm 2 thì 140 hồ sơ "không nên vay", có SME0144; từ nhóm 3 thì 78 hồ sơ, SME0144 "có thể vay" | Đạt |
| F4 | "Một tin nhắn, hai lời khuyên": 7 ngày +1% → SME0144 nhận, SME0009 trả giá về 30 ngày 0%, lùi 0,5% | Khớp |
| F4 | Phụ thu 1% cho 7 hoặc 15 ngày không lần nào rẻ hơn khoản vay về kịp (lãi tính như tham chiếu): 0/1.155 | Khớp |
| F6 | Rút đúng ngày có lợi ở 945/1.155 hồ sơ, tổng khoảng 7,0 tỷ, không đổi sản phẩm | Khớp |
| F5 | Cụm cấm, số không có mã phép tính, che và mở lại thông tin định danh, lõi không import thư viện gửi tin hay gọi mạng | Đạt |
| F7 | Trích dẫn bịa, số không có trong trích dẫn, JSON hỏng, tin cài lệnh, tin không dấu và tiền lóng, chỉ RM xác nhận | Đạt |
| T010 | SME0009: thiếu thật 4.960 triệu, dự phòng 346 triệu, cần 5.306 triệu; âm từ 24/12/2026, 17 tuần; nguyên nhân AP-SME0009-0037 (mức tin cậy 1) | Đạt |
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

</details>

Chi phí giãn trước và sau cũng được đối chiếu với bản tính độc lập ở 2.310 cặp (hồ sơ × 7/30 ngày): khớp 2.310/2.310.

### Lượt chạy trên bản nộp

Ngày 23/12/2026, chạy toàn bộ trên đúng mã nguồn của bản nộp, Python 3.12.6 với dataset BTC: **222/222 đạt**. Bản dựng web đạt. Bài kiểm `tests/test_reader.py` so câu lệnh, tên mô hình và cụm cấm trong [tài liệu bộ đọc](docs/prompt_engineering.md) với code, lệch là báo lỗi.

<a id="gia-dinh"></a>
## Giả định và quy ước tính

**Tiền, lời và nguồn trả**

- **Lời ròng** (góp ý mentor 19/12) = lời gộp giữ được − chi phí vay. Lời giữ được = min(phần phủ, thiếu thật) ÷ (1 − g) × (g − chi phí vận hành trên doanh thu): coi chi phí vận hành biến đổi theo doanh thu, giả định thận trọng của đội. `docs/business-context.md` của dataset chỉ ghi "Lợi ích ròng tham chiếu = biên gộp giữ được trừ chi phí vốn". Cách tính này trừ thêm chi phí vận hành, nên hồ sơ lỗ cơ cấu (như SME0007) ra lời ròng âm, khớp câu cùng file: "Hồ sơ lỗ vận hành có biên gộp bảo toàn âm. Đó là bằng chứng để không vay".
- **Nguồn trả nợ có tên**: nguồn riêng của sản phẩm trước (phải thu đã xác nhận cho bao thanh toán, đơn hàng cho tài trợ đơn hàng), rồi hóa đơn khách và đơn hàng có ngày thu trong (ngày cần tiền, ngày trả], theo ngày, cộng dồn tới số tiền vay. Các khoản này đã nằm trong dự báo; lõi không cộng chúng thêm lần nữa.
- **Mức an toàn** theo luật tham chiếu: `max(14/30 × chi phí vận hành tháng, 30 triệu)`. Thiếu thật và nhu cầu vốn có dự phòng được trả **riêng**, theo đề mục 6.2.

**Ngày, hạn và mô phỏng**

- **Giãn rồi vay**: chỉ xét khi không kênh phủ từ 70% nào về kịp; thử số ngày giãn từ số ngày trễ của đồng hồ hạn tới 30 ngày, không phụ thu.
- **Ba mức tin cậy của hạn**: 1 hóa đơn hoặc hợp đồng, 2 suy ra từ sao kê và chi định kỳ, 3 khách hoặc nhà cung cấp báo (chỉ dùng khi RM đã xác nhận). `han_tu` là tên chữ của mức này.
- **Mô phỏng giãn** (`simulate.py`, `mo_phong_gian`): dời hóa đơn gây thiếu 0–30 ngày, không phụ thu; khi vay thì cộng tiền vay từ tuần bắt đầu tính lãi tới trước tuần trả, từ tuần trả trừ lãi và phí. Đây là phép thử, không vào `plan_hash`.
- **Cách đếm ngày mặc định** là `lich_co_giay`: ngày lịch, cộng 2 ngày nếu hồ sơ còn thiếu giấy (giấy thiếu là dữ kiện có trong `credit_file_items`; số 2 ngày là giả định, RM sửa được cho từng giấy). Luật tham chiếu BTC dùng `tham_chieu`; `than_trong` thêm ngày làm việc và 1 ngày dự phòng. Mỗi kết luận kịp / không kịp đều ghi cách đếm đã dùng.
- **Chỗ tài liệu BTC không nói rõ** (đội tự chọn cách hiểu, ghi trong `reference.py`): điểm kỳ hạn giảm tuyến tính từ 1 về 0 giữa 1 và 1,5 lần kỳ hạn; "tuần số dư tự vượt mức an toàn" tính từ tuần thấp nhất trở đi; cách chọn ngày nguồn thu về.

**Cảnh báo, đàm phán và chốt chặn**

- **Thay tên bằng mã** (T014): so khớp tên sau khi gấp chữ thường, bỏ dấu, gộp khoảng trắng; dataset có 10 tên đối tác khác nhau, tên nào cũng từ 5 chữ trở lên, nên không lo thay nhầm câu thường.
- **Chốt chặn**: cụm cấm "chắc chắn được" mở rộng thành "chắc chắn" (chặn cả câu phủ định, viết "chưa rõ" thay thế) và thêm "đã được chấp thuận", theo góp ý mentor. Số vô hạn trong sổ (ví dụ lãi năm tương đương khi giá trần ≥ 100% hóa đơn) không còn làm `check_text` lỗi.
- **F3** dùng ngưỡng CIC từ nhóm 3, đội chốt ngày 19/12/2026. Muốn so với giả định cũ, dùng `--cic-tu 2`. Đây là một trong năm cảnh báo, không quyết định riêng kết quả thẩm định.
- **F4 · Trần phụ thu nội bộ**. Nếu đã có kênh kịp hạn phủ từ 70% nhu cầu, lấy chi phí vay ngay trừ chi phí vay sau giãn. Nếu phải giãn ít nhất k ngày mới kịp, lấy chi phí vay sau đúng k ngày. Trần không vượt biên gộp lô trừ chi phí vay sau giãn và không âm. Nếu vẫn trễ, xin thêm ngày. Khi chưa đủ hoặc chỉ vừa đủ số ngày cầu nối, bỏ quy đổi năm. Đây là căn cứ thương lượng của RM, không đưa vào tờ cho khách.
- **F4**: biên gộp lô hàng = giá trị hóa đơn × g / (1 − g) (README dataset: lợi ích là biên gộp của doanh thu sẽ mất). Chi phí so sánh luôn là khoản vay **rút đúng ngày**. Nếu cả hai phía đều rút đúng ngày, phụ thu 1% cho 15 ngày có lợi ở 70/1.155 hồ sơ (lợi hơn 0,1 triệu, cùng ngưỡng với bản tính độc lập; trung vị 0,9 triệu), nên câu "giãn có phụ thu không bao giờ rẻ hơn" chỉ đúng khi tính lãi như tham chiếu. Ở mức 0,5% thì ngay cả khi tính như tham chiếu vẫn có hồ sơ có lợi (7 ngày: 1, 15 ngày: 19).
- **F4**: hồ sơ lỗ cơ cấu hoặc không đủ điều kiện thì không có khoản vay để so, lõi chuyển RM. Không đề xuất giãn khi RM đánh dấu nhà cung cấp nhỏ hơn và đang khó khăn (dữ liệu không có cột này).
- **F5**: chốt chặn bắt cả câu phủ định như "chưa phải đã duyệt". Đây là chủ ý: tin bị chặn thì viết lại cho rõ, thay vì để lọt.

<a id="gioi-han"></a>
## Phạm vi mô phỏng và giới hạn

- Dữ liệu tình huống do BTC cung cấp. Danh mục 10 khách, danh tính RM, việc ghi nhận đồng ý và tra CIC đều phục vụ mô phỏng. Có đăng nhập cục bộ và lối dùng thử, chưa phân quyền theo RM và chưa nối đăng nhập của ngân hàng. Mọi phiên dùng chung một file trạng thái nếu trỏ cùng cơ sở dữ liệu.
- Luồng ở mục [Chạy sản phẩm](#chay) dùng API thật của ứng dụng và bộ đọc theo luật tại máy. `pnpm mau` chỉ phục vụ phát triển web bằng số mẫu. Bản thử không kết nối hệ thống ngân hàng, không tự gửi tin, phê duyệt khoản vay hay giải ngân.
- Kế hoạch dời cả hóa đơn sau khi xác nhận. Nếu bên bán yêu cầu trả trước một phần, RM cần kiểm tra riêng dòng tiền và làm rõ điều kiện trước khi nhận. Dự báo chưa tính lịch trả gốc của dư nợ cũ.

<a id="giay-phep"></a>
## Thư viện và giấy phép

Các gói trực tiếp được khai báo trong `requirements.txt` và `web/package.json`. Giữ thông báo bản quyền và giấy phép đi kèm từng gói khi phân phối.

| Thành phần | Giấy phép |
|---|---|
| FastAPI, React, React DOM, React Router, Vite, @vitejs/plugin-react, @types/node, @types/react, @types/react-dom | MIT |
| Uvicorn, HTTPX | BSD-3-Clause |
| TypeScript | Apache-2.0 |
| three.js, Lenis (trang giới thiệu) | MIT |
| GSAP (trang giới thiệu) | GSAP Standard License, dùng miễn phí: https://gsap.com/standard-license |
| Phông Be Vietnam Pro, Bricolage Grotesque và Archivo qua Fontsource | SIL OFL-1.1 |
| Capacitor (`@capacitor/core`, `@capacitor/android`, `@capacitor/local-notifications`, `@capacitor/cli`, app Android), `@types/three` | MIT |

**Tài nguyên dùng trong video demo**

| Phần | Nguồn |
|---|---|
| Giọng đọc tiếng Việt | Giọng AI của [ElevenLabs](https://elevenlabs.io) |
| Nhạc nền "Deep Urban" và tiếng động | [Mixkit](https://mixkit.co) |
| Dựng phim | [Remotion](https://www.remotion.dev) |
| Hình 3D | [Blender](https://www.blender.org) và Sculta |

Video quay sản phẩm thật ở commit `6e3662b`. Commit sau đó chỉ thêm phần ghi công này vào README, không đổi mã nguồn.

<a id="nguon"></a>
## Nguồn tham khảo

**Thị trường** (truy cập 19 và 23/12/2026)

1. Atradius. *Payment Practices Barometer, Vietnam 2025*. Khảo sát quý 2/2025, n = 300. [PDF](https://atradius.be/dam/jcr:c118f442-fed0-4104-a74a-bce847d3c2e4/payment-practices-barometer-asia-2025-vietnam-en.pdf)
2. World Bank Group. *Enterprise Surveys: Viet Nam 2023 Country Profile*. n = 1.028. [PDF](https://www.enterprisesurveys.org/content/dam/enterprisesurveys/documents/country/Viet-Nam-2023.pdf)
3. VTV, 22/05/2026, dẫn báo cáo của VCCI năm 2025. [Bài báo](https://english.vtv.vn/news/banks-shift-to-cash-flow-lending-to-unlock-capital-for-smes-20260522075956271.htm)
4. Ngân hàng Nhà nước Việt Nam, 06/07/2026: tín dụng cho doanh nghiệp nhỏ và vừa chiếm 19,84% tổng dư nợ cuối tháng 5/2026. [Trang tin](https://sbv.gov.vn/en/w/review-conference-on-banking-sector-performance-in-the-first-half-of-2026-and-tasks-for-the-second-half-of-the-year-1)

**Nghiên cứu**: danh sách và đường dẫn ở mục [Nghiên cứu áp dụng](#nghien-cuu).

**Dữ liệu tình huống**: bộ dữ liệu giả lập do Ban tổ chức cung cấp, không nằm trong repo này.
