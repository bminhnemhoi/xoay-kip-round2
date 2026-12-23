import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Chay } from "../../components/chung";
import { Icon } from "../../components/Icon";
import { itDong, MAU, no } from "../../lib/hat";

/** Trục dài 28 ngày. Hồ sơ vay xét 12 ngày, nhà cung cấp hẹn trả sau 17 ngày. Ví dụ minh họa, không phải số của khách nào. */
const DAI = 28, XET = 12, HAN = 17;
type Tay = "nop" | "han";
const GIOI: Record<Tay, [number, number]> = { nop: [0, 14], han: [HAN, 27] };

/** Kịp hay trễ, chỉ bằng hai tay kéo: nộp hồ sơ hôm nào, và xin nhà cung cấp giãn tới đâu. */
export function KipTre() {
  const [v, datV] = useState<Record<Tay, number>>(() => ({ nop: itDong() ? 0 : 9, han: HAN })), [keo, datKeo] = useState<Tay | "">(""), [quen, datQuen] = useState(false);
  const r = useRef<HTMLDivElement>(null), xu = useRef<HTMLElement>(null), tu = useRef<[number, number] | null>(null);
  const du = v.han - v.nop - XET, kip = du >= 0, truoc = useRef(kip);
  // Mở trang: hồ sơ đang nộp muộn nên trễ, rồi lùi về hôm nay thì kịp. Người xem chạm vào thì thôi.
  useEffect(() => {
    if (quen || itDong()) return;
    const x = setTimeout(() => datV((c) => ({ ...c, nop: 0 })), 1500);
    return () => clearTimeout(x);
  }, [quen]);
  useEffect(() => {
    if (kip && !truoc.current) {
      const x = setTimeout(() => { const b = xu.current?.getBoundingClientRect(); if (b && b.bottom > 0) no(b.left + b.width / 2, b.top + b.height / 2, MAU.nut, 20, 0.9); }, keo ? 90 : 640);
      truoc.current = kip;
      return () => clearTimeout(x);
    }
    truoc.current = kip;
  }, [kip, keo]);
  const doi = (t: Tay, n: number) => { datQuen(true); datV((c) => ({ ...c, [t]: Math.max(GIOI[t][0], Math.min(GIOI[t][1], n)) })); };
  const tay = (t: Tay, ten: string, chu: string) => ({
    role: "slider", tabIndex: 0, "aria-label": ten, "aria-valuemin": GIOI[t][0], "aria-valuemax": GIOI[t][1], "aria-valuenow": v[t], "aria-valuetext": chu,
    onPointerDown: (e: PointerEvent<HTMLElement>) => { e.currentTarget.setPointerCapture(e.pointerId); tu.current = [e.clientX, v[t]]; datKeo(t); datQuen(true); },
    onPointerMove: (e: PointerEvent<HTMLElement>) => { if (keo === t && tu.current) doi(t, tu.current[1] + Math.round(((e.clientX - tu.current[0]) / r.current!.clientWidth) * DAI)); },
    onPointerUp: () => datKeo(""), onPointerCancel: () => datKeo(""),
    onKeyDown: (e: KeyboardEvent) => {
      const b = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 7, PageDown: -7 }[e.key];
      const n = e.key === "Home" ? GIOI[t][0] : e.key === "End" ? GIOI[t][1] : b && v[t] + b;
      if (n !== undefined) { e.preventDefault(); doi(t, n); }
    },
  });
  const nop = v.nop ? `Nộp sau ${v.nop} ngày` : "Nộp hôm nay", gian = v.han - HAN;
  return (
    <div className={`g-truc${kip ? "" : " tre"}${keo ? ` keo ${keo}` : ""}`} ref={r} role="group" aria-label="Thử ngày nộp hồ sơ và hạn trả" style={{ "--s": v.nop, "--h": v.han } as CSSProperties}>
      <i className="g-nen" aria-hidden="true"><i /></i>
      <p className={`g-goi${quen ? " an" : ""}`}>Kéo thanh hồ sơ hoặc vạch hạn trả để thử</p>
      <div className="g-moc" aria-hidden="true">{[0, 7, 14, 21, 28].map((d) => <span key={d} style={{ left: `${(d / DAI) * 100}%` }}>{d ? `${d} ngày` : "Hôm nay"}</span>)}</div>
      {gian > 0 && <i className="g-hancu" aria-hidden="true" />}
      <div className="g-han" {...tay("han", "Hạn trả nhà cung cấp", gian ? `Xin giãn ${gian} ngày` : "Hạn ban đầu, sau 17 ngày")}><b><Icon n="lui" />{gian ? <>Xin giãn <Chay v={gian} /> ngày</> : "Hạn trả"}<Icon n="toi" /></b></div>
      <div className="g-thanh" {...tay("nop", "Ngày nộp hồ sơ vay", nop)}><i className="g-soc" /><b><Icon n="giay" /><span>{nop}</span></b><em>Chờ xét {XET} ngày</em></div>
      <i className="g-xu" ref={xu} aria-hidden="true"><s /><Icon n={kip ? "duyet" : "dong"} /></i>
      <p className="g-ket" role="status"><b className="td" key={String(kip)}>{kip ? "Kịp" : "Trễ"}</b><span>{du ? <>{kip ? "dư " : ""}<Chay v={Math.abs(du)} /> ngày</> : "đúng hạn trả"}</span></p>
    </div>
  );
}
