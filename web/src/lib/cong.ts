import { itDong } from "./hat";

/** Cổng cầu: hai cánh khép ở giữa màn hình, mười đốt cầu khớp dần theo phần đã tải, liền cầu thì hai cánh mở.
 * Nằm ngoài cây React vì nó đứng nguyên trong lúc đổi từ trang giới thiệu sang bảng việc. */
const DOT = 10, RA = "cubic-bezier(.77,0,.18,1)";
const XE = `<svg viewBox="0 0 74 38" aria-hidden="true"><path fill="#e8694d" d="M3 5h41c7 0 11 2 15 7l6 8 6 3c1 1 1 2 1 3v5H1V7c0-1 1-2 2-2z"/><path fill="#0a2018" d="M47 9c4 0 7 2 9 5l5 7H47z"/><path fill="#c4573e" d="M1 25h71v6H1z"/><path fill="#ffd88f" d="M68 23h4v4h-4z"/><g class="c-banh"><circle cx="17" cy="31" r="6.5" fill="#0a2018"/><circle cx="17" cy="31" r="2.6" fill="#c9dbd0"/></g><g class="c-banh"><circle cx="57" cy="31" r="6.5" fill="#0a2018"/><circle cx="57" cy="31" r="2.6" fill="#c9dbd0"/></g></svg>`;

/** Hai tháp dây văng, mỗi tháp bảy cặp cáp. Hiện dần từ trái sang phải theo phần đã tải. */
const THAP = [250, 750].map((x) => `<path d="${Array.from({ length: 7 }, (_, k) => `M${x} ${28 + k * 13}L${x - 38 - k * 31} 300M${x} ${28 + k * 13}L${x + 38 + k * 31} 300`).join("")}" stroke="#7fa893" stroke-width="2"/><path d="M${x - 15} 300L${x - 5} 0h10L${x + 15} 300z" fill="#1d6a44"/>`).join("");

let el: HTMLElement | null = null, dich = 0, dang = 0, vong = 0, xong: (() => void) | null = null;

const ve = () => {
  if (!el) return;
  // Đi đều tay về đích, không nhảy cóc: đủ mười đốt mất ít nhất gần một giây.
  dang = Math.min(dich, dang + 1 / 54);
  el.style.setProperty("--p", dang.toFixed(4));
  el.querySelectorAll<HTMLElement>(".g-dot i").forEach((e, i) => e.toggleAttribute("data-co", dang * DOT >= i + 0.6));
  if (dang >= 1) { vong = 0; xong?.(); xong = null; return; }
  vong = requestAnimationFrame(ve);
};

function dung(): HTMLElement {
  el?.remove();
  el = document.createElement("div");
  el.className = "g-cong";
  el.innerHTML = `<b></b><b></b><div class="g-nhip"><svg class="g-thap" viewBox="0 0 1000 300" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${THAP}</svg><div class="g-xe">${XE}</div><div class="g-dot">${"<i></i>".repeat(DOT)}</div></div><span class="sr-only" role="status">Đang mở</span>`;
  document.body.append(el);
  dich = dang = 0; xong = null;
  cancelAnimationFrame(vong); vong = requestAnimationFrame(ve);
  return el;
}

export const cong = {
  /** Che ngay từ khung hình đầu, dùng khi mới mở trang. */
  che() { if (!itDong()) dung(); },
  /** Khép hai cánh lại trên trang đang xem. */
  async khep() {
    if (itDong()) return;
    const e = dung(), [tren, duoi] = e.querySelectorAll<HTMLElement>("b"), o = { duration: 480, easing: RA, fill: "backwards" } as const;
    e.querySelector(".g-nhip")!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: 380, fill: "backwards" });
    await Promise.all([tren!.animate([{ transform: "translateY(-101%)" }, { transform: "none" }], o).finished, duoi!.animate([{ transform: "translateY(101%)" }, { transform: "none" }], o).finished]);
  },
  /** Phần đã tải, 0 tới 1. Chỉ tiến, không lùi. */
  tien(p: number) { dich = Math.max(dich, Math.min(1, p)); if (el && !vong && dang < dich) vong = requestAnimationFrame(ve); },
  /** Xong khi đủ mười đốt đã khớp. */
  async lien() { if (el && dang < 1) await new Promise<void>((r) => { xong = r; }); },
  /** Chờ cầu liền rồi mở hai cánh. `lucMo` chạy ngay khi cánh bắt đầu tách. */
  async mo(lucMo?: () => void) {
    const e = el;
    if (!e) { lucMo?.(); return; }
    if (dang < 1) { const p = cong.lien(); cong.tien(1); await p; }
    if (el !== e) return;
    const [tren, duoi] = e.querySelectorAll<HTMLElement>("b"), o = { duration: 760, delay: 90, easing: RA, fill: "both" } as const;
    e.dataset.mo = ""; lucMo?.();
    e.querySelector(".g-nhip")!.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(1.12)" }], { duration: 240, easing: "ease-in", fill: "both" });
    tren!.animate([{ transform: "none" }, { transform: "translateY(-101%)" }], o);
    await duoi!.animate([{ transform: "none" }, { transform: "translateY(101%)" }], o).finished;
    e.remove(); if (el === e) el = null;
  },
  /** Bỏ ngay, dùng khi người xem rời trang giữa chừng. */
  bo() { cancelAnimationFrame(vong); vong = 0; el?.remove(); el = null; },
};
