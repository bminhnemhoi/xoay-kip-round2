import { useSyncExternalStore } from "react";
import { api, khiMatPhien } from "../api/client";
import type { DangKyBody, TaiKhoan, TrangThaiVao, VaoBody } from "../api/types";
import { quenDoDang } from "./do-dang";
import { quenDuLieu } from "./tai";

/** Khách vừa xem xong, để bảng việc chỉ lại đúng chỗ. */
export const bay = { khach: "" };

/** Bản nhớ trên máy chỉ để vẽ ngay khi mở lại. Còn phiên hay không là do máy chủ trả lời. */
const KHOA = "xoay-kip-rm";
const docNho = (): TaiKhoan | null => { try { return JSON.parse(localStorage.getItem(KHOA) ?? "null") as TaiKhoan | null; } catch { return null; } };

interface Phien { tk: TaiKhoan | null; canMaMoi: boolean; choDungThu: boolean; /** Chưa hỏi xong máy chủ. */ dang: boolean; /** Đang làm thì máy chủ báo hết phiên. */ het?: boolean }
let p: Phien = { tk: docNho(), canMaMoi: false, choDungThu: true, dang: true };
const nghe = new Set<() => void>();

function dat(t: TrangThaiVao, het = false) {
  // Đổi người thì bỏ hết những gì người trước đã tải về máy này.
  if (p.tk && p.tk.rm_id !== t.tai_khoan?.rm_id) { quenDuLieu(); quenDoDang(); bay.khach = ""; }
  p = { tk: t.tai_khoan, canMaMoi: t.can_ma_moi, choDungThu: t.cho_dung_thu, dang: false, het };
  try { if (p.tk) localStorage.setItem(KHOA, JSON.stringify(p.tk)); else localStorage.removeItem(KHOA); } catch { /* trình duyệt chặn lưu */ }
  nghe.forEach((f) => f());
  return p.tk;
}
const mat = () => dat({ tai_khoan: null, can_ma_moi: p.canMaMoi, cho_dung_thu: p.choDungThu }, !!p.tk || p.het);
khiMatPhien(mat);

export const usePhien = () => useSyncExternalStore((f) => { nghe.add(f); return () => { nghe.delete(f); }; }, () => p);
/** Hỏi máy chủ một lần khi mở trang. Mất mạng thì giữ bản nhớ, màn bên trong sẽ tự báo lỗi mạng. */
export const hoiPhien = () => api.toi().then((t) => dat(t), () => { p = { ...p, dang: false }; nghe.forEach((f) => f()); });
export const dangKy = (b: DangKyBody) => api.dangKy(b).then((t) => dat(t));
export const dangNhap = (b: VaoBody) => api.dangNhap(b).then((t) => dat(t));
export const dungThu = () => api.dungThu().then((t) => dat(t));
export const dangXuat = () => api.dangXuat().then((t) => dat(t));
export const doiTen = (ten: string) => api.doiTen(ten).then((t) => dat(t));

/** Chữ cái trên đồng xu của RM: chữ đầu của tên gọi (từ cuối trong tên Việt). */
export const chuCai = (ten: string) => (ten.trim().split(/\s+/).at(-1) ?? "").charAt(0).toUpperCase();
