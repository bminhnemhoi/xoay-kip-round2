import gsap from "gsap";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";

const SO = 10;
const cau = (v: number) => { const con = SO - Math.floor(v + 0.001); return con ? `Thiếu tiền ${con} ngày` : "Đủ tiền để trả"; };

/** Màn mở đầu. Kéo hạn trả thêm một ngày thì một đốt cầu hạ xuống khớp vào khoảng hở. */
export function MoDau({ lapTay, san, giam, dungThu }: { lapTay: RefObject<number>; san: boolean; giam: boolean; dungThu: ReactNode }) {
  const o = useRef<HTMLInputElement>(null), khung = useRef<HTMLDivElement>(null), [ngay, datNgay] = useState(0), dong = useRef<gsap.core.Tween | null>(null);
  const dat = (v: number) => {
    lapTay.current = v;
    if (o.current) o.current.value = String(v);
    khung.current?.style.setProperty("--v", String(v / SO));
    datNgay(Math.floor(v + 0.001));
  };
  const toi = (v: number, giay = 0.5) => {
    dong.current?.kill();
    if (giam) { dat(v); return; }
    const s = { v: lapTay.current };
    dong.current = gsap.to(s, { v, duration: giay, ease: "power2.inOut", onUpdate: () => dat(s.v) });
  };
  // Lúc vừa mở, tay kéo tự nhích hai ngày rồi trả về, để người xem biết là kéo được
  useEffect(() => {
    if (!san || giam) return;
    const s = { v: 0 }, t = gsap.timeline({ delay: 1.7 }).to(s, { v: 2, duration: 1.5, ease: "power2.inOut", onUpdate: () => dat(s.v) }).to(s, { v: 0, duration: 1.1, ease: "power2.inOut", onUpdate: () => dat(s.v) }, "+=.5");
    const dung = () => { t.kill(); };
    o.current?.addEventListener("pointerdown", dung, { once: true }); o.current?.addEventListener("keydown", dung, { once: true });
    addEventListener("wheel", dung, { once: true, passive: true });
    return dung;
  }, [san, giam]);
  const phim = (e: KeyboardEvent) => {
    const b = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key], v = e.key === "Home" ? 0 : e.key === "End" ? SO : b && Math.min(SO, Math.max(0, Math.round(lapTay.current) + b));
    if (v === undefined) return;
    e.preventDefault(); toi(v, 0.35);
  };
  const tha = () => { const v = lapTay.current; toi(Math.round(v), 0.12 + Math.abs(Math.round(v) - v) * 0.4); };
  return (
    <section id="mo-dau" className="l-mo" aria-labelledby="l-h1" data-nen="sang">
      <div className="l-dinh">
        <div className="l-gioi l-to">
          <p>Cypabos dự báo dòng tiền, báo khách nào sắp thiếu và thiếu bao nhiêu, rồi so việc xin giãn hạn với các gói vay để bạn tư vấn kịp hạn.</p>
          {dungThu}
        </div>
        <div className="l-keo l-to" ref={khung} data-du={ngay === SO || undefined} data-dong={ngay > 0 || undefined}>
          <p className="l-gay" aria-hidden="true"><i /><i /><b>Tháng 12 của một xưởng bao bì</b><span>Ví dụ</span></p>
          <div className="l-kq"><output htmlFor="l-han">{cau(ngay)}</output><p>{ngay === SO ? "Khách trả tiền ngày 30, xưởng trả nhà cung cấp cùng ngày." : `Phải trả nhà cung cấp ngày ${20 + ngay}, mà ngày 30 khách mới trả tiền.`}</p></div>
          <div className="l-ray">
            <div className="l-o" aria-hidden="true">{Array.from({ length: SO }, (_, i) => <i key={i} data-co={i < ngay || undefined}>{SO * 2 + i}</i>)}<i data-thu>30</i></div>
            <div className="l-tay" aria-hidden="true"><b>{20 + ngay}</b></div>
            <input id="l-han" ref={o} type="range" min={0} max={SO} step={0.01} defaultValue={0} aria-label="Ngày trả nhà cung cấp" aria-valuetext={`${20 + ngay}/12, ${cau(ngay)}`}
              onPointerDown={() => dong.current?.kill()} onInput={(e) => { dong.current?.kill(); dat(+e.currentTarget.value); }} onPointerUp={tha} onKeyDown={phim} />
          </div>
          <div className="l-moc"><span><b>Kéo ô xanh đậm</b> để lùi hạn trả</span><span>Khách trả tiền</span></div>
        </div>
      </div>
    </section>
  );
}
