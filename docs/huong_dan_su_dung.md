# Hướng dẫn sử dụng Cypabos

Cypabos dành cho nhân viên quan hệ khách hàng (RM) của ngân hàng. Khi một doanh nghiệp nhỏ sắp hết tiền trả nhà cung cấp, Cypabos trả lời bốn câu hỏi:

1. Có nên vay không?
2. Thiếu bao nhiêu, từ ngày nào?
3. Cách nào hợp nhất: vay, xin giãn hạn, hay cả hai?
4. Chậm nhất ngày nào phải nộp hồ sơ?

| Bạn muốn | Đọc phần |
|---|---|
| Biết sản phẩm làm được gì | [1. Tính năng](#1-tính-năng) |
| Tự cài và chạy trên máy mình | [2. Cài và chạy](#2-cài-và-chạy) |
| Dùng từng màn hình | [3. Dùng từng bước](#3-dùng-từng-bước) |
| Kiểm bốn tình huống của đề trong 10 phút | [4. Thử bốn tình huống](#4-thử-bốn-tình-huống) |
| Hiểu màu và nhãn trên màn hình | [5. Màu và nhãn](#5-màu-và-nhãn) |
| Sửa lỗi | [6. Lỗi thường gặp](#6-lỗi-thường-gặp) |

> Mọi hồ sơ trong bản này là dữ liệu giả lập của Ban tổ chức. Cypabos không phê duyệt khoản vay và không tự gửi tin cho ai.

## 1. Tính năng

| Tính năng | Giúp RM việc gì | Ở màn |
|---|---|---|
| Danh sách khách cần gọi | Biết gọi ai trước, xếp theo hạn trả và số tiền thiếu | Hôm nay |
| Ghi nhận đồng ý | Chỉ mở được kế hoạch khi khách đồng ý cho dùng dữ liệu và tra CIC | Hôm nay |
| Dự báo 26 tuần | Thấy thiếu bao nhiêu, từ ngày nào, khoản nào gây thiếu | Kế hoạch |
| Cảnh báo có nên vay | Bật từ 2 trong 5 cảnh báo rủi ro thì khuyên không vay, kèm việc nên làm | Kế hoạch |
| So các cách | Đặt gói vay, bao thanh toán và xin giãn cạnh nhau: lời dự kiến, phí, ngày tiền về | Kế hoạch |
| Hạn chót nộp hồ sơ | Biết muộn nhất ngày nào phải nộp để tiền kịp về | Kế hoạch |
| Thử tình huống xấu | Xem kế hoạch đổi thế nào nếu khách trả trễ hoặc chỉ trả một nửa | Kế hoạch |
| Xem phép tính | Bấm vào số tiền để xem công thức và nguồn của số đó | Kế hoạch |
| Soạn tin xin giãn, tính giá trần | Có sẵn tin để gửi, và biết phụ thu tới mức nào thì nên dừng | Xin giãn |
| Đọc tin trả lời | Lấy số ngày, phụ thu, điều kiện từ tin nhắn tự do; tin chưa rõ thì soạn câu hỏi lại | Xin giãn |
| Duyệt và tờ cho khách | RM duyệt xong mới có tờ tóm tắt một trang để in hoặc lưu PDF | Duyệt |
| Nhật ký | Xem ai đã làm gì, lúc nào; không sửa hay xóa được | Duyệt |

## 2. Cài và chạy

### Lần đầu, khoảng 10 phút

**Bước 1. Cài công cụ.** Cần [Python](https://www.python.org/downloads/) 3.11 trở lên và [Node.js](https://nodejs.org/) 24. Kiểm bằng hai lệnh:

```powershell
python --version
node --version
```

**Bước 2. Tải mã nguồn.**

```powershell
git clone https://github.com/bminhnemhoi/xoay-kip-round2 cypabos
cd cypabos
```

**Bước 3. Chuẩn bị dữ liệu.** Giải nén bộ dữ liệu do Ban tổ chức cấp ra một thư mục ngoài repo. Thư mục đúng là thư mục có `data` và `practice_set` bên trong. Dữ liệu không nằm trong repo này.

**Bước 4. Cài thư viện, dựng web và khởi động.** Trên Windows, mở PowerShell trong thư mục `cypabos`, sửa đường dẫn ở dòng đầu rồi chạy lần lượt:

```powershell
$env:H4B_DATASET = 'D:\du-lieu\dataset_vong2'
$env:XOAYKIP_READER = 'luat'
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
corepack.cmd pnpm@10 --dir web install --frozen-lockfile
corepack.cmd pnpm@10 --dir web build
.\.venv\Scripts\python.exe -X utf8 -m uvicorn api.main:app --host 127.0.0.1 --port 8000
```

Lệnh cho macOS và Linux nằm ở [README](../README.md#chay).

**Bước 5. Mở trình duyệt** tại http://127.0.0.1:8000. Thấy trang có dòng “Biết trước ngày khách thiếu tiền” là đã chạy được. Muốn dừng thì bấm `Ctrl+C` trong PowerShell.

### Những lần sau

Mở PowerShell trong thư mục `cypabos`, chạy lại hai dòng `$env:` và dòng cuối cùng. Không cần cài lại.

### Bật AI (không bắt buộc)

Mặc định, tin nhắn được đọc bằng bộ luật từ khóa nên chạy được ngay, không cần tải mô hình. Muốn dùng AI chạy trên máy mình, cài [Ollama](https://ollama.com), chạy `ollama pull qwen2.5:7b` (khoảng 4,7 GB), đổi `'luat'` thành `'local'` ở bước 4 rồi khởi động lại. Khi AI đã bật, kết quả đọc tin có nhãn **AI trên máy**.

## 3. Dùng từng bước

### Bước 1. Vào dùng thử

Bấm **Dùng thử**. Không cần tài khoản. Lần đầu vào, màn hình có ba câu chỉ dẫn ngắn; bấm **Hướng dẫn** ở góc phải để xem lại bất cứ lúc nào.

![Trang giới thiệu, nút Dùng thử ở góc trên bên phải](anh/hd-1-vao.jpg)

### Bước 2. Chọn khách cần gọi

Màn **Hôm nay** xếp khách theo độ gấp. Mỗi đồng xu là một khách: xu càng to thì thiếu càng nhiều, càng gần bên trái thì càng gấp. Xu có sọc đỏ là khách không nên vay. Bấm vào một khách để mở thẻ.

![Thẻ khách SME0144 với hai mục đồng ý và nút Mở kế hoạch](anh/hd-2-dong-y.jpg)

1. Xem nhanh khách thiếu bao nhiêu và còn mấy ngày.
2. Hỏi khách, rồi tích đủ hai mục đồng ý: **Dữ liệu tài chính** và **CIC**. Thiếu một mục thì không mở được kế hoạch.
3. Bấm **Mở kế hoạch**.

### Bước 3. Đọc kế hoạch và chọn cách

![Màn Kế hoạch của SME0009, đánh số sáu phần chính](anh/hd-3-ke-hoach.jpg)

1. **Thiếu bao nhiêu.** Số lớn là phần thiếu thật. Phần dự phòng ghi riêng ở dưới.
2. **Số dư dự báo.** Vùng đỏ là những tuần tài khoản âm. Đổi giữa 8 tuần và 26 tuần; bấm **Thu chi** để xem từng khoản vào, ra.
3. **Thử tình huống xấu.** Chọn “Khách trả trễ 1 tuần” hoặc “Khách chỉ trả một nửa”. Cả màn hình tính lại.
4. **Giấy tờ, cảnh báo, nợ cũ.** Bấm vào từng thẻ để xem chi tiết.
5. **Các phương án.** Mỗi hàng cho biết tiền về ngày nào, sớm hay trễ, lời dự kiến và phí. Bấm vào một hàng để chọn. Kéo vạch **Hạn** hoặc bấm **+** ở ô **Thử giãn** để xem nếu xin thêm vài ngày thì cách nào kịp.
6. **Đề xuất** của Cypabos, kèm ngày muộn nhất phải nộp hồ sơ. Bấm **Cơ sở tính** để xem lý do, rồi **Sang duyệt** hoặc **Xin giãn**.

Bấm vào số tiền có gạch chân để xem số đó tính từ đâu:

![Hộp Cách tính số tiền thiếu, có công thức và số gốc](anh/hd-4-phep-tinh.jpg)

### Bước 4. Xin nhà cung cấp giãn hạn

Bước này không bắt buộc. Chỉ cần khi tiền vay về không kịp, hoặc khi muốn vay ít hơn.

![Màn Xin giãn của SME0144 sau khi đọc tin “Cho chậm 30 ngày, thêm 2%”](anh/hd-5-xin-gian.jpg)

1. Bấm **Chép tin**, sửa lại nếu cần, rồi tự gửi cho nhà cung cấp. Gửi xong thì bấm **Đánh dấu đã gửi**.
2. **Giá trần** là mức phụ thu cao nhất nên nhận. Chỉ RM thấy số này, tờ cho khách không có.
3. Nhà cung cấp trả lời thì dán nguyên văn vào ô rồi bấm **Đọc tin**. Phần được tô xanh là căn cứ lấy ra từng con số. Đọc sai thì bấm **Sửa tay**.
4. Xem lời khuyên rồi bấm nút nhận. Chưa bấm thì lời hứa chưa được tính vào kế hoạch.

Thử bốn kiểu trả lời với SME0144:

| Dán tin này | Cypabos trả lời |
|---|---|
| `Cho chậm 30 ngày, thêm 2%` | **Trong mức chấp nhận.** Bấm **Nhận 30 ngày** thì hạn dời sang 04/01 và hết thiếu tiền |
| `Cho chậm 30 ngày, thêm 5%` | **Vượt giá trần.** Phụ thu 30,5 triệu, cao hơn trần 8,3 triệu; có sẵn tin trả giá để chép |
| `Chắc được á em, cuối tuần a báo lại` | **Cần hỏi lại.** Có sẵn câu hỏi số ngày và phụ thu để chép |
| `Không được em ơi, bên chị cần tiền đúng hạn` | **Chờ RM xác nhận.** Ghi nhận là nhà cung cấp từ chối, kế hoạch giữ nguyên hạn cũ |

### Bước 5. Duyệt và gửi khách

![Màn Duyệt của SME0009 sau khi RM duyệt](anh/hd-6-duyet.jpg)

1. Đọc tóm tắt và phần **Cần kiểm tra**. Bấm **Duyệt kế hoạch** hoặc **Trả lại**. Nếu chọn khác đề xuất thì phải ghi lý do.
2. Duyệt xong, tờ cho khách mới mở, có dấu “Được gửi khách”. Tờ này luôn ghi rõ là gợi ý, chưa phải phê duyệt khoản vay.
3. Bấm **In hoặc lưu PDF**, rồi tự gửi cho khách. **Nhật ký** bên dưới ghi lại từng thao tác.

Đổi kế hoạch sau khi duyệt thì bản duyệt cũ hết hiệu lực, phải duyệt lại.

## 4. Thử bốn tình huống

Ở màn **Hôm nay**, gõ mã hồ sơ vào ô tìm kiếm, mở thẻ, tích hai mục đồng ý rồi bấm **Mở kế hoạch**.

| Hồ sơ | Sẽ thấy | Nên xem thêm |
|---|---|---|
| **SME0009** Thiếu tiền, có nhiều cách | Thiếu 4.960 triệu. Đề xuất **Vay MB**, muộn nhất nộp hồ sơ ngày 13/12 | Hàng **Vay VPBank**: phí cao hơn nhưng tiền về sớm hơn 2 ngày |
| **SME1091** Chỉ tư vấn sản phẩm VPBank | Thiếu 3.158 triệu. Đề xuất **Bao thanh toán nội địa** | Thẻ **Cảnh báo**: số công nợ trong hồ sơ và trong sổ hóa đơn không khớp |
| **SME0007** Không nên vay | Thiếu 3.077 triệu nhưng ghi **Không nên vay**, 3/5 cảnh báo | Bấm **Cơ sở tính** để xem vì sao và việc nên làm |
| **SME0144** Tiền vay về trễ một ngày | Đề xuất **Giãn 1 ngày + vay NhanhVon** | Bấm **Xin giãn** và thử bốn tin ở bước 4 |

Muốn thử lại từ đầu, dừng máy chủ, đặt `$env:XOAYKIP_APP_DB = 'var\lan2.db'` rồi khởi động lại.

## 5. Màu và nhãn

| Trên màn hình | Nghĩa |
|---|---|
| Xanh lá | Đủ tiền, hoặc tiền về kịp hạn |
| Đỏ | Thiếu tiền, hoặc trễ hạn |
| Vàng | Hạn trả nhà cung cấp và số ngày cần giãn |
| Đỏ có sọc | Không nên vay (màn Hôm nay), hoặc phần còn thiếu |
| **Đọc theo luật** | Tin được đọc bằng bộ luật từ khóa, chưa dùng AI |
| **AI trên máy** | Tin được đọc bằng mô hình chạy trên máy này |
| **RM nhập tay** | RM tự điền kết quả |
| **Giả lập** | Phần thay cho hệ thống thật của ngân hàng, ví dụ CIC |

## 6. Lỗi thường gặp

| Bạn thấy | Vì sao | Làm gì |
|---|---|---|
| Trang báo `thieu_dataset` | Đường dẫn dữ liệu chưa đúng | Sửa `$env:H4B_DATASET` thành thư mục có `data` và `practice_set`, rồi khởi động lại |
| Trang báo `chua_build_web` | Chưa dựng giao diện web | Chạy lại lệnh `corepack.cmd pnpm@10 --dir web build` |
| Lệnh `corepack` không chạy | Bản Node.js không kèm Corepack | Chạy `npm install -g pnpm@10`, rồi thay `corepack.cmd pnpm@10` bằng `pnpm` |
| Báo cổng 8000 đang bận | Có chương trình khác dùng cổng này | Đổi thành `--port 8010` và mở http://127.0.0.1:8010 |
| Đổi biến mà không thấy khác | Biến chỉ được đọc lúc khởi động | Dừng máy chủ bằng `Ctrl+C` rồi chạy lại dòng cuối |
| Đọc tin báo AI không sẵn sàng | Ollama chưa chạy hoặc đọc quá lâu | Nhập tay ngay trên màn hình, hoặc đổi về `'luat'` |
| Quên mật khẩu | Tài khoản lưu tại máy chủ | Người quản trị chạy `scripts/dat_lai_mat_khau.py`; hoặc dùng lối **Dùng thử** |
