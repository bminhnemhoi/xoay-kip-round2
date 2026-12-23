import { flushSync } from "react-dom";
import { itDong } from "./hat";

/** Nhảy tới một phần của trang giới thiệu: phần cũ mờ đi, phần mới hiện ngay tại chỗ. CSS nhận biết qua `data-doi`. */
export function doiCanh(lam: () => void): void {
  const goc = document.documentElement;
  if (itDong() || !document.startViewTransition) { lam(); return; }
  goc.dataset.doi = "trang";
  const c = document.startViewTransition(() => flushSync(lam));
  c.finished.finally(() => { if ((document as { activeViewTransition?: unknown }).activeViewTransition == null) delete goc.dataset.doi; });
}
