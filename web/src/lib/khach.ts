import type { ViecHomNay, ViecHomNayItem } from "../api/types";
import { cach } from "./dinh-dang";

/** `moc`: ngày phải có tiền. Thường là hạn trả; hóa đơn đó vẫn trả đủ thì là ngày tài khoản bắt đầu thiếu. */
export type Khach = ViecHomNayItem & { han: string; moc: string; con: number };
/** Khách đang thiếu tiền: ít ngày còn lại đứng trước, cùng ngày thì thiếu nhiều đứng trước. */
export const sapKhach = (d: ViecHomNay | null) => (d?.khach ?? []).filter((k): k is ViecHomNayItem & { han: string } => !!k.han)
  .map((k): Khach => { const moc = mocThieu(k.han, k.thieu_tu); return { ...k, moc, con: cach(moc, d!.ngay) }; }).sort((a, b) => a.con - b.con || b.so_tien_thieu - a.so_tien_thieu);
export const mocThieu = (han: string, tu?: string | null) => tu && tu > han ? tu : han;
/** Ngành dễ nhớ hơn mã; bản API cũ chưa có ngành thì dùng mã. */
export const tenKhach = (k: ViecHomNayItem) => k.nganh ?? k.sme_id;
export const khongNen = (k: ViecHomNayItem) => /không nên vay/i.test(k.viec_can_lam);
