import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { cong, HOM_NAY, ngay, so } from "../../lib/dinh-dang";
import { itDong, MAU, no } from "../../lib/hat";
import { khongNen, tenKhach, type Khach } from "../../lib/khach";

export const mauXu = (k: Khach) => khongNen(k) ? " gap kv" : k.con <= HOM_NAY ? " gap" : "";

/** Bảng việc chỉ cho xu rơi lần đầu; quay lại thì xu nằm sẵn để bấm được ngay. */
let daRoi = false;
/** Độ dày cạnh xu. */
const canhXu = (c: number) => Math.round(Math.max(3, Math.min(9, c * 0.07)));

/** Mỗi đồng xu là một khách: càng trái càng gấp, càng to càng thiếu nhiều. */
export function DongXu({ K, bat, sang, onSang, onChon, viDu, sangDs}: { /** Khách đang nằm trong danh sách bên dưới; xu khác lùi lại. */ sangDs?: Set<string>; K: Khach[]; bat: string; /** Trên trang giới thiệu: khách minh họa, xu luôn rơi, không có chú giải. */ viDu?: boolean; sang?: string; onSang?: (m: string) => void; onChon?: (m: string, e: HTMLElement) => void }) {
  const trong = K.filter((k) => !sangDs || sangDs.has(k.sme_id)), soNay = trong.filter((k) => k.con <= HOM_NAY).length;
  const r = useRef<HTMLDivElement>(null), [[w, h], datC] = useState<[number, number]>([0, 0]), [meo, datMeo] = useState<Khach | null>(null), [lan, datLan] = useState(() => viDu || !daRoi);
  useLayoutEffect(() => {
    const e = r.current!, o = new ResizeObserver(() => datC([e.clientWidth, e.clientHeight]));
    datC([e.clientWidth, e.clientHeight]);
    o.observe(e);
    return () => o.disconnect();
  }, []);
  useEffect(() => { if (!viDu) daRoi = true; const x = setTimeout(() => datLan(false), 2000); return () => clearTimeout(x); }, [viDu]);
  // Vừa duyệt xong một khách: xu của khách đó xoay một vòng rồi đứng lại ở mặt đã duyệt.
  const duyet = K.filter((k) => k.tinh_trang === "da_duyet").map((k) => k.sme_id).join(), truoc = useRef(duyet);
  useEffect(() => {
    const cu = truoc.current.split(",");
    truoc.current = duyet;
    if (viDu || itDong()) return;
    for (const m of duyet.split(",")) if (m && !cu.includes(m)) {
      const e = r.current?.querySelector<HTMLElement>(`.bi[data-m="${m}"]`);
      e?.animate([{ rotate: "y 0deg" }, { rotate: "y 360deg" }], { duration: 620, delay: 260, easing: "cubic-bezier(.3,.9,.35,1)" }).finished.then(() => { const b = e.getBoundingClientRect(); no(b.left + b.width / 2, b.top + b.height / 2, MAU.kip, 16, 0.8); }, () => {});
    }
  }, [duyet, viDu]);
  const D = Math.max(28, (K.at(-1)?.con ?? 0) + 2), nhip = D > 63 ? 28 : 7, vi = (d: number) => Math.max(0, Math.min(D, d)) / D;
  const vt = useMemo(() => {
    const ra = new Map<string, { c: number; y: number }>(), nho = w < 460;
    if (!w) return ra;
    let he = nho && !viDu ? 1.25 : Math.min(h * 0.0085, w * 0.0024) * (viDu ? 1.6 : 1);
    for (let lap = 0; lap < 24; lap++) { // xu to đặt trước, xu sau nhích lên tới khi không chạm ai
      const dat: { x: number; y: number; c: number }[] = [];
      let vua = true;
      for (const k of [...K].sort((a, b) => b.so_tien_thieu - a.so_tien_thieu)) {
        const c = Math.max(30, Math.sqrt(k.so_tien_thieu / 1e6) * he), x = (Math.max(0, Math.min(D, k.con)) / D) * w;
        let y = c / 2;
        while (dat.some((p) => Math.hypot(p.x - x, Math.max(0, Math.abs(p.y - y) - 9)) < (p.c + c) / 2 + 3)) y += 2;
        dat.push({ x, y, c });
        ra.set(k.sme_id, { c, y: y - c / 2 });
        // Chỉ xu nằm dưới hai nhãn giữa trục mới phải chừa chỗ cho nhãn.
        if (y + c / 2 + 10 > h - (Math.abs(x - ((HOM_NAY + 0.5) / D) * w) < 175 + c / 2 ? 48 : 4)) vua = false;
      }
      if (vua) break;
      he *= 0.93;
    }
    return ra;
  }, [K, w, h, D, viDu]);
  const pm = meo && vt.get(meo.sme_id);
  // Bảng chú thích nằm trên xu; hết chỗ phía trên thì sang bên cạnh, không bao giờ che số của xu đang xem.
  const xXu = meo ? vi(meo.con) * w : 0, tren = pm ? h - pm.y - pm.c - canhXu(pm.c) - 24 : 0, ben = tren < 56, phai = !!pm && xXu + pm.c / 2 + 280 < w;
  const choMeo = !pm ? undefined : (ben ? { left: xXu + (phai ? 1 : -1) * (pm.c / 2 + 16), top: Math.max(28, tren + 24 + pm.c / 2), translate: `${phai ? 0 : -100}% -50%` } : { left: Math.min(w - 110, Math.max(110, xXu)), top: tren });
  const pin = K.find((k) => k.sme_id === sang);
  const vach = `${((HOM_NAY + 0.5) / D) * 100}%`;
  return (
    <div ref={r} className="bai" role="group" aria-label={viDu ? "Ví dụ: khách theo ngày đến hạn trả" : "Khách theo ngày đến hạn trả"}>
      {!viDu && <span className="chugiai">{K.some(khongNen) && <span><i />Không nên vay</span>}<span>Số trên xu: triệu đồng</span></span>}
      <div className="nen1" style={{ width: vach }} />
      <div className="vach1" style={{ left: vach }}><span className="b1">Trong {HOM_NAY} ngày<b className="td">{soNay}</b></span><span className="b2">Sau {HOM_NAY} ngày<b className="td">{trong.length - soNay}</b></span></div>
      {K.map((k) => { const p = vt.get(k.sme_id); return p && p.y > 2 ? <i key={k.sme_id} className={`cong${k.con <= HOM_NAY ? " gap" : ""}`} style={{ left: `${vi(k.con) * 100}%`, height: p.y + 6 }} /> : null; })}
      {K.map((k, i) => {
        const p = vt.get(k.sme_id);
        if (!p) return null;
        const e = canhXu(p.c);
        const mo = () => { datMeo(k); onSang?.(k.sme_id); }, roi = () => { datMeo(null); onSang?.(""); };
        const lop = `bi${p.c < 46 ? " be" : ""}`, style = { left: `${vi(k.con) * 100}%`, bottom: p.y + e + 1, width: p.c, height: p.c, ["--e" as string]: `${e}px`, ["--k" as string]: `${Math.max(3, p.c * 0.055)}px`, ["--c" as string]: `${p.c}px`, animation: lan ? undefined : "none", animationDelay: lan ? `${Math.min(i, 30) * 40}ms` : undefined };
        const xong = k.tinh_trang === "da_duyet", mat = <><b className="td">{so(k.so_tien_thieu)}</b>{xong ? p.c >= 46 && <Icon n="duyet" /> : p.c >= 76 && <span>triệu</span>}</>;
        return (
          <button type="button" key={k.sme_id} data-m={k.sme_id} className={`${lop}${xong ? " xong" : mauXu(k)}${k.sme_id === sang ? " sang" : ""}${sangDs && !sangDs.has(k.sme_id) ? " lui" : ""}`} aria-label={`${tenKhach(k)}, ${k.sme_id}, còn ${k.con} ngày, thiếu ${so(k.so_tien_thieu)} triệu${xong ? ", đã duyệt" : ""}`} style={style}
            onClick={(e) => onChon?.(k.sme_id, e.currentTarget)} onPointerEnter={mo} onPointerLeave={roi} onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) mo(); }} onBlur={roi}>{mat}</button>
        );
      })}
      {Array.from({ length: Math.floor(D / nhip) + 1 }, (_, i) => i * nhip).filter((d) => !pin || Math.abs(vi(d) - vi(pin.con)) * w > 56).map((d) => <span key={d} className="moc" style={{ left: `${vi(d) * 100}%` }}>{d ? ngay(cong(bat, d)) : "Hôm nay"}</span>)}
      {pin && <span key={pin.sme_id} className="moc hanxu td" style={{ left: `${vi(pin.con) * 100}%` }}>{ngay(pin.moc)}</span>}
      {meo && pm && <div className="meo" style={choMeo}>{tenKhach(meo)}, {meo.sme_id}<small>{meo.moc === meo.han ? `Dự báo thiếu ${so(meo.so_tien_thieu)} triệu, còn ${meo.con} ngày` : `Bắt đầu thiếu ${ngay(meo.moc)}, sâu nhất ${so(meo.so_tien_thieu)} triệu`}</small></div>}
    </div>
  );
}
