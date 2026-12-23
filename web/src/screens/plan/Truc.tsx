import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { PhuongAn } from "../../api/types";
import { tt } from "../../components/chung";
import { Icon, type TenIcon } from "../../components/Icon";
import { TraceValue } from "../../components/TraceValue";
import { cong, ngay, trieu } from "../../lib/dinh-dang";
import { itDong, MAU, nay, no } from "../../lib/hat";

export const GIAN_TOI_DA = 30;
/** Một phương án trên trục. `ve`: số ngày từ hôm nay tới lúc có tiền. `can`: số ngày phải xin giãn mới dùng được.
 * `thieu`: còn thiếu bao nhiêu nếu chỉ làm cách này, 0 là đủ. */
export interface Hang { id: string; ten: string; phu: string; hinh: TenIcon; ve: number; can: number; thieu: number; giay: number; p: PhuongAn }

interface Props {
  bat: string; han: number; g: number; datG: (n: number) => void;
  /** `sang`: hàng đang nói tới (chọn hoặc thử). `chon`: phương án trong kế hoạch. */
  hang: Hang[]; sang: string | null; chon: string | null; deXuat: string | null; onChon: (h: Hang) => void;
  onHan: (d: number) => void; moTa: string; dang: boolean; children?: ReactNode;
}

/** Trục "kịp hay trễ". Kéo vạch hạn trả, thanh nào chuyển từ trễ sang kịp thì bật lên. */
export function Truc({ bat, han, g, datG, hang, sang, chon, deXuat, onChon, onHan, moTa, dang, children }: Props) {
  const DAI = han + GIAN_TOI_DA, goc = useRef<HTMLDivElement>(null), ranh = useRef<HTMLDivElement>(null);
  const lo = useRef({ x: 0, v: 0, dich: 0, raf: 0, t: 0, W: 1, nua: 73, d: -1 }), truoc = useRef<Record<string, boolean>>({});
  const bien = useRef({ DAI, han, g, onHan });
  bien.current = { DAI, han, g, onHan };

  // Đang kéo thì bám sát con trỏ, không lố; thả ra mới dùng lò xo mềm để về đúng ngày.
  const ve = () => {
    const s = lo.current, e = goc.current;
    if (!e) return;
    // Sát hai đầu trục thì tay nắm dừng trong khung, vạch vẫn đứng đúng ngày.
    const c = `translateX(${s.x}px)`, giua = Math.max(s.nua - 16, Math.min(s.W + 16 - s.nua, s.x));
    e.querySelector<HTMLElement>(".tay")!.style.transform = c;
    e.querySelector<HTMLElement>(".tay>span")!.style.cssText = `translate:calc(-50% + ${giua - s.x}px) 0;transform:rotate(${Math.max(-4, Math.min(4, s.v * 0.004))}deg)`;
    for (const o of e.querySelectorAll<HTMLElement>(".vach,.thanh u")) o.style.transform = c;
    // Mốc ngày nào bị tay nắm che thì ẩn hẳn, không để lộ nửa chữ.
    for (const o of e.querySelectorAll<HTMLElement>(".ranh em")) o.style.opacity = Math.abs((Number(o.dataset.d) / bien.current.DAI) * s.W - giua) < 96 ? "0" : "";
    bien.current.onHan((s.x / s.W) * bien.current.DAI);
  };
  const toi = (d: number, tuc = false) => {
    const s = lo.current;
    s.d = d; s.dich = (d / bien.current.DAI) * s.W;
    if (tuc || itDong()) { s.x = s.dich; s.v = 0; ve(); return; }
    if (s.raf) return;
    s.t = performance.now();
    const nhip = (n: number) => {
      const dt = Math.max(0, Math.min(0.02, (n - s.t) / 1000)); s.t = n;
      const [cung, ham] = goc.current?.classList.contains("keo") ? [1600, 80] : [520, 38];
      for (let k = 0; k < 2; k++) { s.v += ((s.dich - s.x) * cung - s.v * ham) * (dt / 2); s.x += s.v * (dt / 2); }
      const xong = Math.abs(s.dich - s.x) < 0.3 && Math.abs(s.v) < 4;
      if (xong) { s.x = s.dich; s.v = 0; }
      ve();
      s.raf = xong ? 0 : requestAnimationFrame(nhip);
    };
    s.raf = requestAnimationFrame(nhip);
  };
  useLayoutEffect(() => {
    const e = ranh.current!, s = lo.current;
    const o = new ResizeObserver(() => { s.W = e.clientWidth || 1; s.nua = e.querySelector<HTMLElement>(".tay>span")!.offsetWidth / 2; toi(bien.current.han + bien.current.g, true); });
    o.observe(e);
    return () => { o.disconnect(); cancelAnimationFrame(s.raf); s.raf = 0; };
  }, [DAI, hang.length]);
  useEffect(() => { if (!goc.current!.classList.contains("keo")) toi(han + g); }, [g, han]);
  useEffect(() => {
    for (const h of hang) {
      const kip = g >= h.can, cu = truoc.current[h.id];
      truoc.current[h.id] = kip;
      if (cu === undefined || cu === kip) continue;
      const e = goc.current!.querySelector(`[data-id="${h.id}"]`), t = e?.querySelector(".thanh");
      if (!e || !t) continue;
      const b = t.getBoundingClientRect();
      nay(t, kip ? 1 : 0.5); nay(e.querySelector(".kq"), 0.6);
      no(b.right, b.top + b.height / 2, kip ? MAU.kip : MAU.tre, kip ? 22 : 8, kip ? 1 : 0.6);
    }
  }, [g, han, hang]);

  const dat = (n: number) => datG(Math.max(0, Math.min(GIAN_TOI_DA, n)));
  const keo = (e: PointerEvent) => {
    const b = ranh.current!.getBoundingClientRect(), d = ((e.clientX - b.left) / b.width) * DAI;
    dat(Math.round(d) - han);
    toi(Math.max(han - 0.4, Math.min(DAI, d)));
  };
  const tha = () => { goc.current!.classList.remove("keo"); toi(han + bien.current.g); };
  const phim = (e: KeyboardEvent) => {
    const k = ({ ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 7, PageDown: -7, Home: -30, End: 30 } as Record<string, number>)[e.key];
    if (k) { e.preventDefault(); dat(g + k); }
  };
  const moc = [0, 7, 14, 21, 28, 35, 42, 49, 56].filter((d) => d < DAI - 1 && (d === 0 || Math.abs(d - han) > 4));

  return (
    <div ref={goc} className="dua">
      <div className="mo">
        <h2 className="td">Phương án</h2>
        <div className="buoc"><span>Thử giãn</span>
          <button type="button" aria-label="Bớt 1 ngày" disabled={!g} onClick={() => dat(g - 1)}><Icon n="tru" /></button>
          <output className="td">{g} ngày</output>
          <button type="button" aria-label="Thêm 1 ngày" disabled={g === GIAN_TOI_DA} onClick={() => dat(g + 1)}><Icon n="cong" /></button>
        </div>
      </div>
      <div className="hang">
        <span />
        <div ref={ranh} className="ranh" onPointerMove={(e) => { if (ranh.current!.hasPointerCapture(e.pointerId)) keo(e); }} onPointerUp={tha} onPointerCancel={tha}
          onPointerDown={(e) => { if (!e.isPrimary) return; ranh.current!.setPointerCapture(e.pointerId); goc.current!.classList.add("keo"); keo(e); goc.current!.querySelector<HTMLElement>(".tay")!.focus({ preventScroll: true }); e.preventDefault(); }}>
          {Array.from({ length: DAI + 1 }, (_, i) => <s key={i} className={`${i % 7 ? "" : "to"}${g > 0 && i >= han && i <= han + g ? " qua" : ""}`} style={{ left: `${(i / DAI) * 100}%` }} />)}
          {moc.map((d) => <em key={d} style={{ left: `${(d / DAI) * 100}%` }} data-d={d}>{d ? ngay(cong(bat, d)) : "Hôm nay"}</em>)}
          <div className="tay" role="slider" tabIndex={0} aria-label="Số ngày xin giãn" aria-valuemin={0} aria-valuemax={GIAN_TOI_DA} aria-valuenow={g} aria-valuetext={`Giãn ${g} ngày, hạn ${ngay(cong(bat, han + g))}. ${moTa}`} onKeyDown={phim}>
            <span><Icon n="lui" /><b>Hạn {ngay(cong(bat, han + g))}</b><Icon n="toi" /></span>
          </div>
        </div>
        <b className="cotloi">Lời dự kiến</b>
      </div>
      {hang.map((h, i) => {
        const du = han + g - h.ve, vay = h.p.loai === "vay", som = vay && !h.p.kip_han && !!h.p.han_can_tien && du >= 0 && sang !== h.id, kip = g >= h.can && !som, lr = h.p.loi_rong, rong = (Math.min(DAI, h.ve) / DAI) * 100, trong = rong > 55;
        const kq = som ? `Về ${ngay(cong(bat, h.ve))}, cần từ ${ngay(h.p.han_can_tien!)}` : !vay && !kip ? `Cần giãn ${h.can} ngày` : `Về ${ngay(cong(bat, h.ve))}, ${du < 0 ? `trễ ${-du} ngày` : du ? `sớm ${du} ngày` : "vừa kịp"}`, mau = kip ? "xanh" : vay ? "do" : "vang";
        return (
          <div key={h.id} data-id={h.id} className={`cach${kip ? " kip" : ""}${sang === h.id ? " chon" : ""}`} style={tt(i)}>
            <button type="button" className="ten" aria-pressed={chon === h.id} disabled={(vay && !h.p.kip_han) || dang} aria-label={`Chọn ${h.ten}${deXuat === h.id ? ", đề xuất" : ""}, ${h.phu}`} onClick={() => onChon(h)}>
              <i><Icon n={chon === h.id ? "duyet" : h.hinh} /></i><span><b>{h.ten}</b><small>{deXuat === h.id && <em>Đề xuất</em>}<span>{h.phu}</span></small></span>
            </button>
            <div className="duong">
              {h.thieu > 0 ? <span className="the vang tt kq" style={{ left: 0 }}>Còn thiếu {trieu(h.thieu)}</span> : <><div className="thanh" style={{ width: `${rong}%` }}>
                {h.giay > 0 && h.giay < h.ve && <span className="chang giay" style={{ flex: h.giay }}><Icon n="giay" /><span className="sr-only">Gom giấy {h.giay} ngày</span></span>}
                <span className="chang" style={{ flex: Math.max(1, h.ve - h.giay) }}>{h.giay > 0 && <span>Chờ xét</span>}</span>
                <u style={{ opacity: du >= 0 ? 0 : 1 }} />
                {trong && <span className={`the trg kq ${mau}`}>{kq}</span>}
              </div>
              {!trong && <span className={`the tt kq ${mau}`} style={{ left: `calc(${rong}% + 12px)` }}>{kq}</span>}</>}
              <div className="vach" />
            </div>
            <div className="phi">
              {lr == null ? <small>Chưa tính được lời</small> : <><small className="nh">Lời dự kiến</small>
                <b className={`td${lr < 0 ? " lo" : ""}`}>{h.p.ma_phep_tinh.loi_rong ? <TraceValue ma={h.p.ma_phep_tinh.loi_rong} nhan={`lời dự kiến ${h.ten}`}>{lr < 0 && "Lỗ "}{trieu(Math.abs(lr))}</TraceValue> : `${lr < 0 ? "Lỗ " : ""}${trieu(Math.abs(lr))}`}</b></>}
              <small>Phí {h.p.ma_phep_tinh.tong_chi_phi ? <TraceValue ma={h.p.ma_phep_tinh.tong_chi_phi} nhan={`phí ${h.ten}`}>{trieu(h.p.tong_chi_phi)}</TraceValue> : trieu(h.p.tong_chi_phi)}</small>
            </div>
          </div>
        );
      })}
      {children}
    </div>
  );
}
