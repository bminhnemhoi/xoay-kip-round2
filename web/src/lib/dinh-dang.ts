import type { KeHoach } from "../api/types";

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

export const tenNgan = (p: { ten: string; nha_cung_cap: string | null }) =>
  p.nha_cung_cap && !/đối tác/i.test(p.nha_cung_cap) ? `vay ${p.nha_cung_cap}` : p.ten.toLowerCase().replace(/ theo .*/, "");
/** Tên gói kèm nơi cho vay, dùng ở tờ cho khách: "Thấu chi tín chấp theo dòng tiền (Techcombank)". */
export const tenGoi = (p: { ten: string; nha_cung_cap: string | null }) =>
  !p.nha_cung_cap || p.ten.includes(p.nha_cung_cap) ? p.ten : `${p.ten} (${p.nha_cung_cap.replace(/ \((.*)\)/, ", $1")})`;
export const hoa = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Đổi mã sản phẩm trong câu chữ của lõi thành tên người đọc hiểu được. */
export function thayMa(cau: string, kh?: KeHoach | null) {
  let s = cau.replace(/\[KHACH_HANG_\d+\]/g, "khách hàng bên em");
  for (const p of kh?.phuong_an ?? []) if (p.loai === "vay") s = s.replaceAll(`vay ${p.ma}`, tenNgan(p)).replaceAll(`qua ${p.ma}`, `qua gói ${tenGoi(p)}`).replaceAll(p.ma, tenNgan(p));
  return hoa(s);
}

/** Còn tối đa bấy nhiêu ngày tới hạn trả thì phải gọi hôm nay, tô đỏ ở mọi màn. */
export const HOM_NAY = 12;
