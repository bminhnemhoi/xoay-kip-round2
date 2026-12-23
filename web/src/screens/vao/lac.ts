import { useCallback, useEffect, useRef, type RefObject } from "react";
import { itDong } from "../../lib/hat";

/** Tấm thẻ treo trên dây: lắc như con lắc, tắt dần. Trả về hàm đẩy thẻ, đơn vị là độ. */
export function useLac(r: RefObject<HTMLElement | null>) {
  const s = useRef({ goc: 0, v: 0, chay: 0, truoc: 0 });
  const day = useCallback((luc: number) => {
    const t = s.current;
    if (itDong()) return;
    t.v += luc * 7;
    if (t.chay) return;
    t.truoc = performance.now();
    const khung = (n: number) => {
      const dt = Math.min(0.03, Math.max(0.001, (n - t.truoc) / 1000));
      t.truoc = n;
      t.v += (-46 * t.goc - 2.6 * t.v) * dt;
      t.goc = Math.max(-16, Math.min(16, t.goc + t.v * dt));
      const con = Math.abs(t.goc) > 0.04 || Math.abs(t.v) > 0.3;
      if (r.current) r.current.style.rotate = con ? `${t.goc.toFixed(3)}deg` : "";
      t.chay = con && r.current ? requestAnimationFrame(khung) : 0;
      if (!con) t.goc = t.v = 0;
    };
    t.chay = requestAnimationFrame(khung);
  }, [r]);
  useEffect(() => {
    const e = r.current, t = s.current;
    if (!e || itDong()) return;
    t.goc = -9; // vừa thả tay ra
    day(0);
    const re = (m: PointerEvent) => day(Math.max(-2, Math.min(2, m.movementX / 9)));
    e.addEventListener("pointermove", re);
    return () => { e.removeEventListener("pointermove", re); cancelAnimationFrame(t.chay); t.chay = 0; };
  }, [r, day]);
  return day;
}
