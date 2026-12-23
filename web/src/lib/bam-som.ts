/** Lúc màn đang chuyển, trình duyệt chặn mọi cú bấm (khoảng 0,4 giây). Ở đây bấm thì chuyển cảnh kết thúc ngay
 *  và cú bấm được giao cho đúng nút nằm dưới con trỏ, nên người làm nhanh không phải bấm lại. */
type Chuyen = { skipTransition(): void } | null | undefined;

export function nhanBamSom(): void {
  addEventListener("pointerdown", (e) => {
    const chuyen = (document as { activeViewTransition?: Chuyen }).activeViewTransition;
    if (!chuyen || e.target !== document.documentElement || e.button) return;
    chuyen.skipTransition();
    addEventListener("pointerup", (u) => {
      const o = document.elementFromPoint(u.clientX, u.clientY)?.closest<HTMLElement>("a,button,label,summary,input,select,textarea");
      if (o?.matches("input,select,textarea")) o.focus();
      o?.click();
    }, { once: true });
  }, true);
}
