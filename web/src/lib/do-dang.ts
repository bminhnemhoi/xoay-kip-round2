/** Nhớ bước RM đang làm dở ở từng khách, chỉ trên máy này. */
const KHOA = "xoay-kip-do-dang";
export interface DoDang { buoc: string; tim: string }
const doc = (): Record<string, DoDang> => { try { return JSON.parse(localStorage.getItem(KHOA) ?? "{}") as Record<string, DoDang>; } catch { return {}; } };
export const doDang = (id: string): DoDang | undefined => doc()[id];
export function ghiDoDang(id: string, buoc: string, tim: string) {
  try { localStorage.setItem(KHOA, JSON.stringify({ ...doc(), [id]: { buoc, tim } })); } catch { /* trình duyệt chặn lưu */ }
}
export function quenDoDang() { try { localStorage.removeItem(KHOA); } catch { /* trình duyệt chặn lưu */ } }
