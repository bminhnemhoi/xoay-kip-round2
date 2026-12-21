// Phần chỉ có trong app Android. Bản web không tải các thư viện này.
import { Capacitor, registerPlugin } from "@capacitor/core";

export const LA_APP = __XOAY_KIP_APP__ && Capacitor.isNativePlatform();
const InTrang = registerPlugin<{ in(o: { ten: string }): Promise<void> }>("InTrang");

/** Mở hộp in. WebView của Android không có window.print, nên app gọi hộp in của máy (có mục lưu PDF). */
export const inTrang = (ten: string) => LA_APP ? InTrang.in({ ten }) : Promise.resolve(print());

/** Đặt nhắc việc lúc 8:00 sáng mai trên điện thoại. Trả về false khi máy không cho thông báo. */
export async function nhacSangMai(sme: string, viec: string): Promise<boolean> {
  const { LocalNotifications: L } = await import("@capacitor/local-notifications");
  if ((await L.requestPermissions()).display !== "granted") return false;
  const at = new Date();
  at.setDate(at.getDate() + 1);
  at.setHours(8, 0, 0, 0);
  // Mỗi khách một mã cố định: đặt lại thì thay lời nhắc cũ.
  await L.schedule({ notifications: [{ id: Number(sme.replace(/\D/g, "")) || 1, title: sme, body: viec, schedule: { at, allowWhileIdle: true }, isExactNotification: false }] });
  return true;
}
