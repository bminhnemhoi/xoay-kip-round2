import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** Chỗ chỉ vào, câu nói, phần chừa thêm bên cạnh và phía dưới (nhãn ngày lấn ra ngoài trục). */
const BUOC: [string, string, number, number][] = [
  [".m-nay .bai", "Mỗi đồng xu là một khách sắp thiếu tiền. Xu càng to thì thiếu càng nhiều, càng gần bên trái thì càng gấp.", 26, 30],
  [".m-nay .k", "Danh sách đã xếp theo độ gấp. Bấm vào một khách để xem thiếu bao nhiêu và nên xử lý thế nào.", 8, 6],
  [".m-nay .tab", "Hồ sơ đi qua bốn mục này: cần gọi, chờ nhà cung cấp, chờ duyệt, đã duyệt.", 8, 6],
];
interface Cho { o: { left: number; top: number; width: number; height: number }; h: { left: number; top: number }; mui: number; tren: boolean }

/** Chỉ dẫn lần đầu: ba bước, chỗ nào đang ẩn (điện thoại) thì bỏ qua. */
export function ChiDan({ xong }: { xong: () => void }) {
  const [ds, datDs] = useState<typeof BUOC | null>(null), [i, dat] = useState(0), [c, datC] = useState<Cho | null>(null);
  const g = useRef<HTMLDialogElement>(null), hop = useRef<HTMLDivElement>(null), b = ds?.[i];
  // Màn vẽ xong mới biết chỗ nào đang hiện.
  useLayoutEffect(() => datDs(BUOC.filter(([s]) => document.querySelector<HTMLElement>(s)?.offsetParent)), []);
  useEffect(() => { if (ds && !b) xong(); }, [ds, b, xong]);
  useLayoutEffect(() => {
    const e = b && document.querySelector<HTMLElement>(b[0]);
    if (!e || !hop.current) return;
    if (!g.current!.open) g.current!.showModal();
    const tinh = () => {
      const r = e.getBoundingClientRect(), { offsetWidth: w, offsetHeight: h } = hop.current!;
      const x = Math.max(4, r.left - b[2]), y = Math.max(4, r.top - 6), o = { left: x, top: y, width: Math.min(innerWidth - 4, r.right + b[2]) - x, height: r.bottom + b[3] - y };
      const duoi = o.top + o.height + 18, tren = duoi + h > innerHeight - 8, left = Math.max(12, Math.min(x + 12, innerWidth - w - 12));
      datC({ o, h: { left, top: tren ? Math.max(8, y - h - 18) : duoi }, mui: Math.max(24, Math.min(w - 40, x + 40 - left)), tren });
    };
    e.scrollIntoView({ block: "nearest" });
    tinh();
    hop.current.querySelector<HTMLElement>(".tiep")!.focus({ preventScroll: true });
    addEventListener("resize", tinh);
    addEventListener("scroll", tinh, { capture: true, passive: true });
    return () => { removeEventListener("resize", tinh); removeEventListener("scroll", tinh, { capture: true }); };
  }, [b]);
  if (!ds || !b) return null;
  return (
    <dialog ref={g} className="chi1" aria-label="Hướng dẫn" onCancel={(e) => { e.preventDefault(); xong(); }}>
      <i className="roi1" style={c?.o} />
      <div ref={hop} className={`chidan1${c?.tren ? " tren" : ""}`} style={c ? { ...c.h, ["--mui" as string]: `${c.mui}px` } : { opacity: 0 }}>
        <p aria-live="polite">{b[1]}</p>
        <div><span role="img" aria-label={`Bước ${i + 1} trên ${ds.length}`}>{ds.map(([s], j) => <i key={s} className={j === i ? "nay" : ""} />)}</span>
          <button type="button" onClick={xong}>Bỏ qua</button><button type="button" className="tiep" onClick={() => i + 1 < ds.length ? dat(i + 1) : xong()}>{i + 1 < ds.length ? "Tiếp" : "Xong"}</button></div>
      </div>
    </dialog>
  );
}
