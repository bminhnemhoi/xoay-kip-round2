import type { KeHoach, PhuongAn } from "../api/types";

const NGAY = 86_400_000;
const ms = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);

export const cong = (iso: string, n: number) => new Date(ms(iso) + n * NGAY).toISOString().slice(0, 10);
/** Số ngày từ b tới a. */
export const cach = (a: string, b: string) => Math.round((ms(a) - ms(b)) / NGAY);
/** 2026-12-11 thành 11/12. */
export const ngay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const ngayDu = (iso: string) => `${ngay(iso)}/${iso.slice(0, 4)}`;

/** VND sang triệu, lẻ một chữ số khi dưới 100 triệu. */
export const so = (vnd: number) => {
  const t = vnd / 1e6;
  return t.toLocaleString("vi-VN", { maximumFractionDigits: Math.abs(t) < 100 ? 1 : 0 });
};
export const trieu = (vnd: number) => (vnd ? `${so(vnd)} triệu` : "0 đồng");
export const pt = (x: number, le = 2) => `${x.toLocaleString("vi-VN", { maximumFractionDigits: le })}%`;

export const tenNgan = (p: { ten: string; nha_cung_cap: string | null }) => /đang cấp hạn mức/i.test(p.nha_cung_cap ?? "") ? "rút hạn mức đang có"
  : p.nha_cung_cap && !/đối tác/i.test(p.nha_cung_cap) ? `vay ${p.nha_cung_cap.replace(/ \(.*\)/, "")}` : p.ten.toLowerCase().replace(/ theo .*/, "");
/** Tên một phương án ở mọi màn: "Vay MB", "Xin giãn 30 ngày", "Giãn 30 ngày + vay MB". */
export function tenPA(p: PhuongAn, kh: KeHoach): string {
  if (p.loai === "vay") return hoa(tenNgan(p));
  if (p.loai === "ket_hop" && p.kenh) {
    const v = kh.phuong_an.find((x) => x.ma === p.kenh);
    return `Giãn ${p.so_ngay_gian} ngày + ${v ? tenNgan(v) : "vay"}`;
  }
  return laGian(p) ? `Xin giãn ${p.so_ngay_gian ?? 30} ngày` : p.ten;
}
export const laGian = (p: PhuongAn) => p.loai === "khong_vay" && (p.ma === "gian_no" || p.ma.startsWith("GN"));
export const hoa = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Mã trong sổ (NCC-SME0009-01, AR-SME0009-0054) đổi thành cách gọi thường. Mã đầy đủ vẫn xem được ở "Dữ liệu gốc" của từng số. */
export const goi = (cau: string) => cau.replace(/Chào anh\/chị NCC-SME\d+-\d+/g, "Chào anh/chị").replace(/ của KH-SME\d+-\d+ dự kiến về/g, " khách trả bên em dự kiến về")
  .replace(/(?:hóa đơn )?A[RP]-SME\d+-(\d+)/g, "hóa đơn số $1").replace(/NCC-SME\d+-(\d+)/g, "nhà cung cấp $1").replace(/KH-SME\d+-(\d+)/g, "khách mua $1");
/** Số hóa đơn trong bảng: AR-SME0009-0054 thành 0054. */
export const soHD = (ma: string) => ma.replace(/^A[RP]-SME\d+-/, "");

/** Câu của lõi viết cho máy đối chiếu. Ở đây viết lại cho người đọc, giữ nguyên mọi con số. */
const VIET_LAI: [RegExp, string][] = [
  [/\[KHACH_HANG_\d+\]/g, "khách hàng bên em"],
  [/ theo điểm tham chiếu/g, ""], [/, (?:theo|như) luật tham chiếu BTC/g, ""], [/luật tham chiếu/g, "cách tính mẫu"],
  [/xếp hạng 1: phủ (\S+)% nhu cầu/, "xếp thứ nhất: đủ $1% số tiền cần"],
  [/^(\d) trên (\d) tín hiệu rủi ro bật; ngưỡng khuyên không vay là (\d)/, "Hồ sơ có $1 trên $2 cảnh báo rủi ro. Từ $3 cảnh báo trở lên thì khuyên không vay"],
  [/^Chỉ phủ (\S+)% nhu cầu; còn thiếu (\S+) triệu phải lấy từ vốn chủ, giãn nợ hoặc kênh khác/, "Chỉ đủ $1% số tiền cần, còn $2 triệu phải lấy từ vốn chủ, xin giãn hạn hoặc nguồn khác"],
  [/, phủ (\S+)% nhu cầu/, ", đủ $1% số tiền cần"],
  [/^Kênh vay nhanh lãi cao: (\S+)% một năm/, "Vay nhanh lãi cao, $1%/năm"],
  [/^Lời ròng âm \(-(\S+) triệu\): chi phí vay lớn hơn phần lời giữ được/, "Lỗ $1 triệu vì chi phí vay lớn hơn phần lời"],
  [/lời giữ được -(\S+) triệu, chi phí (\S+) triệu, lời ròng -(\S+) triệu\. Vay thêm làm lỗ thêm/, "kinh doanh lỗ $1 triệu, cộng chi phí vay $2 triệu, tổng lỗ $3 triệu. Càng vay càng lỗ"],
  [/^Lời giữ được (\S+) triệu, trừ chi phí còn lời ròng/, "Đủ vốn thì giữ được $1 triệu tiền lời, trừ chi phí còn"],
  [/^Rút vốn đúng ngày cần tiền, tiết kiệm (\S+) triệu lãi so với rút ngay khi giải ngân/, "Rút vốn đúng ngày cần tiền, đỡ $1 triệu tiền lãi so với rút ngay khi được giải ngân"],
  [/^Không tạo thêm dư nợ khi chưa có nguồn trả; giữ chất lượng dư nợ cho ngân hàng và khách/, "Khách không gánh thêm nợ khi chưa có nguồn trả, ngân hàng tránh được một khoản nợ rủi ro"],
  [/^Dự báo chưa gồm tiền gốc dư nợ hiện hữu/, "Dự báo chưa tính tiền gốc phải trả của khoản nợ cũ"],
  [/dư nợ hiện hữu/g, "nợ cũ"], [/dư nợ (?=\d)/g, "khoản nợ cũ "], [/tín hiệu\)/, "cảnh báo)"], [/\(lỗ cơ cấu\)/, "(lỗ từ hoạt động chính)"],
  [/: giảm nhu cầu (\S+) triệu/g, ", bớt phải vay $1 triệu"], [/đúng hạn hợp đồng/g, "đúng hạn"],
  [/^Không kênh vay phủ đủ nào về kịp hạn; giãn/, "Không khoản vay nào vừa đủ tiền vừa về kịp hạn. Giãn"],
  [/hóa đơn khách và đơn hàng có tên chỉ (\S+) triệu so với nhu cầu/, "hóa đơn sắp thu và đơn hàng đã có chỉ được $1 triệu, trong khi cần"],
  [/^Nguồn trả nợ có tên chỉ/, "Nguồn trả nợ thấy được chỉ có"],
  [/mức minh họa của dataset/g, "mức minh họa"],
  [/; theo cách đếm của kế hoạch tiền về/, ", tiền về"],
  [/ từ ngày (\d\d\/\d\d\/\d{4}); tổng lãi/, ", dự kiến rút vốn ngày $1; tổng lãi"],
  [/^Không giãn được (\d+) ngày thì phải vay đủ nhu cầu ban đầu; lời hứa chỉ vào kế hoạch khi RM xác nhận/, "Nhà cung cấp không cho giãn $1 ngày thì phải vay đủ số ban đầu. RM xác nhận rồi mới tính vào kế hoạch"],
  [/; lời hứa chỉ vào kế hoạch khi RM xác nhận/, ". RM xác nhận rồi mới tính vào kế hoạch"],
  [/^Giá trần phụ thu nội bộ ở phần đàm phán, không gửi nhà cung cấp/, "Giá trần xem ở bước Xin giãn, chỉ RM thấy"],
  [/^Kể cả ở lãi thấp nhất của dải \((\S+)% một năm\) vẫn đắt hơn (.+); chỉ tốt hơn vì các lý do khác dưới đây/, "Dù được lãi thấp nhất $1%/năm, VPBank vẫn đắt hơn $2. Chỉ nên chọn VPBank vì các lý do dưới đây"],
  [/^Tiền về sớm hơn (\d+) ngày: tốt hơn nếu hồ sơ của (.+) chậm quá (\d+) ngày hoặc ngày chi bị kéo sớm/, "Tiền về sớm hơn $1 ngày, có ích khi hồ sơ $2 chậm quá $3 ngày hoặc phải trả tiền sớm hơn dự kiến"],
  [/^Nếu khách không cầm cố tài sản như .+? đòi hỏi, .+? chỉ cho vay tín chấp/, "Nếu khách không muốn thế chấp, VPBank chỉ cho vay tín chấp"],
  [/^Đủ điều kiện hồ sơ (.+) theo tiêu chí sản phẩm nếu bổ sung (\d+) giấy: (.+); chưa phải kết quả thẩm định/, "Bổ sung $2 giấy ($3) thì đủ điều kiện nộp hồ sơ $1. Đây chưa phải kết quả thẩm định"],
  [/^Dự báo (\d+) tuần lấy từ weekly_cashflow_forecast; số dư đầu kỳ là tiền khả dụng ngày/, "Dự báo $1 tuần, bắt đầu từ số tiền khách dùng được ngày"],
  [/^Mức đệm an toàn = max\((\d+)\/30 × chi phí vận hành tháng, (\S+) triệu\)/, "Khoản dự phòng bằng $1 ngày chi phí vận hành, ít nhất $2 triệu"],
  [/^Thiếu thực tế là phần âm thật; nhu cầu vốn = đưa số dư thấp nhất lên tới mức đệm, làm tròn lên triệu/, "Số tiền thiếu là phần số dư bị âm. Số tiền cần vay tính thêm khoản dự phòng, làm tròn lên triệu"],
  [/^Khoản thu, khoản chi giả định về đúng ngày dự kiến; không cộng hóa đơn đang mở thêm lần nữa/, "Các khoản thu và chi được coi là đúng ngày dự kiến, không khoản nào tính hai lần"],
  [/^Lời giữ được coi chi phí vận hành biến đổi theo doanh thu \(giả định thận trọng của đội\)/, "Lời dự kiến coi chi phí vận hành tăng giảm theo doanh thu, là cách tính thận trọng"],
  [/hóa đơn khách dự kiến về sau hạn hợp đồng/, "hóa đơn khách dự kiến trả trễ hạn"],
  [/hóa đơn khách và đơn hàng có tên cộng lại (\S+) triệu, so với nhu cầu vay/, "hóa đơn sắp thu và đơn hàng đã có là $1 triệu, so với số cần vay"],
  [/^Chưa có nguồn trả nợ có tên/, "Chưa thấy nguồn trả nợ cụ thể"], [/Chưa có hóa đơn khách hay đơn hàng có tên nào đủ/, "Các hóa đơn và đơn hàng hiện có chưa đủ"],
  [/, nợ quá hạn không$/, ", không có nợ quá hạn"],
  [/Lõi tính bao thanh toán theo số trong hồ sơ; RM kiểm lại trước khi trình/, "Kế hoạch đang tính theo số trong hồ sơ, RM kiểm tra lại trước khi trình"],
  [/^Dữ liệu không có số tiền chủ doanh nghiệp có thể góp; RM hỏi khách trước khi tính/, "Chưa biết chủ doanh nghiệp góp được bao nhiêu, RM hỏi khách trước khi tính"],
  [/ không làm số dư thấp nhất tốt lên: thiếu hụt nằm ở các tuần khác/, " vẫn thiếu như cũ, vì các tuần khác cũng thiếu"], [/ không làm số dư thấp nhất tốt lên/, " vẫn thiếu như cũ"],
  [/^Giữ nguyên mã của cách tính mẫu để đối chiếu; khác biệt nằm ở các dòng dưới/i, "Cùng kết luận với cách tính mẫu, khác ở các dòng dưới"],
  [/^Không có kênh vay nào đủ điều kiện và về kịp; xin/, "Không gói vay nào vừa đủ điều kiện vừa về kịp hạn. Xin"],
  [/^Nhóm nợ CIC (\d), từ nhóm (\d) là tín hiệu rủi ro và đang có nợ quá hạn/, "Khách thuộc nhóm nợ $1 theo CIC và đang có nợ quá hạn. Từ nhóm $2 trở lên là cảnh báo rủi ro"],
  [/^Nhóm nợ CIC (\d), từ nhóm (\d) là tín hiệu rủi ro/, "Khách thuộc nhóm nợ $1 theo CIC, từ nhóm $2 trở lên là cảnh báo rủi ro"],
  [/vì điểm tham chiếu thấp hơn \(phủ, kịp hạn, kỳ hạn\)/, "vì điểm chung thấp hơn, tính cả mức đủ tiền, kịp hạn và kỳ hạn"],
  [/kênh không nhận hồ sơ mới/, "ngân hàng không nhận hồ sơ mới"], [/hoặc đổi kênh/, "hoặc đổi gói vay"], [/(\S+) triệu một kênh/, "$1 triệu của một gói vay"],
  [/^Nguồn trả nợ có tên:/, "Nguồn trả nợ:"], [/nguồn trả nợ có tên/g, "nguồn trả nợ cụ thể"],
];
/** Đổi mã sản phẩm và mã hóa đơn trong câu chữ của lõi thành cách nói người đọc hiểu được. */
export function thayMa(cau: string, kh?: KeHoach | null) {
  let s = cau;
  for (const p of kh?.phuong_an ?? []) if (p.loai === "vay") s = s.replaceAll(`vay ${p.ma}`, tenNgan(p)).replaceAll(p.ma, tenNgan(p));
  for (const [tim, thay] of VIET_LAI) s = s.replace(tim, thay);
  return hoa(goi(s));
}

/** Câu "Nguồn trả nợ…: AR-… 1.354 triệu ngày 25/12/2026; …" của lõi tách thành từng dòng [hóa đơn, ngày, số tiền]. Không đủ hai dòng thì trả null, giữ nguyên câu. */
export function tachNguon(cau: string): { ten: string; dong: [string, string, string][] } | null {
  const dong = [...cau.matchAll(/(AR-[\w-]+) ([\d.,]+ triệu) ngày (\d\d\/\d\d)\/\d{4}/g)].map((m): [string, string, string] => [`Hóa đơn ${soHD(m[1]!)}`, m[3]!, m[2]!]);
  return dong.length > 1 ? { ten: cau.slice(0, cau.indexOf(":")), dong } : null;
}

/** Còn tối đa bấy nhiêu ngày tới hạn trả thì phải gọi hôm nay, tô đỏ ở mọi màn. */
export const HOM_NAY = 12;
