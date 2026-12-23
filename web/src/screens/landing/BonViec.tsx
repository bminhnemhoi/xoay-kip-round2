import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ViecHomNayItem } from "../../api/types";
import { DongMuc, tt } from "../../components/chung";
import { Icon } from "../../components/Icon";
import { ngay, so } from "../../lib/dinh-dang";
import { itDong, MAU, nay, no } from "../../lib/hat";
import { sapKhach } from "../../lib/khach";
import { DongXu } from "../today/DongXu";

const VIEC: [string, string][] = [
  ["Chọn khách", "Mỗi xu là một khách sắp thiếu tiền. Càng gần hôm nay càng gấp, càng to càng thiếu nhiều."],
  ["So phương án", "Vay, xin giãn, hay giãn rồi vay. Mỗi cách có ngày tiền về, phí và lời còn lại. Có khi kết luận là không nên vay."],
  ["Xin giãn", "Tin gửi nhà cung cấp soạn sẵn, số lấy từ hóa đơn. RM đọc lại rồi tự gửi."],
  ["Duyệt", "RM duyệt thì bản một trang cho khách mới mở. Số liệu đổi sau đó thì phải duyệt lại."],
];
/** Đồng xu của một khách đi suốt bốn cảnh; mỗi cảnh chừa sẵn một chỗ `data-neo` cho nó. */
const RIENG = "ví dụ 3", CO = 96;
interface Cho { x: number; y: number; c: number; goc: number }

/** Mỗi cảnh đứng đủ lâu để đọc hết chữ và xem hết hình (giây). */
const GIAY = [7, 8, 10, 9];

/** Bốn việc của RM với một khách. Máy tính: tự chạy một lượt, rê chuột là dừng, bấm là đứng yên ở việc đó. Điện thoại: bấm từng việc. */
export function BonViec() {
  const r = useRef<HTMLElement>(null), san = useRef<HTMLDivElement>(null), [{ i, cu }, datC] = useState({ i: 0, cu: -1 }), [thay, datThay] = useState(false);
  const [cach, datCach] = useState(0), [dong, datDong] = useState(false), [cho, datCho] = useState<Cho | null>(null), xu = useRef<HTMLElement>(null);
  const tuChay = useMemo(() => !itDong() && matchMedia("(min-width:761px)").matches, []), [chay, datChay] = useState(tuChay), [trongTam, datTam] = useState(false);
  // Cảnh vừa rời đi được giữ thêm một nhịp để tắt dần, không biến mất đột ngột.
  const dat = useCallback((j: number) => datC((c) => c.i === j ? c : { i: j, cu: c.i }), []);
  useEffect(() => { const x = setTimeout(() => datC((c) => c.cu < 0 ? c : { ...c, cu: -1 }), 320); return () => clearTimeout(x); }, [i]);
  // Chỉ bắt đầu và chỉ chạy khi người xem đang nhìn vào phần này.
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => { datTam(e!.isIntersecting); if (e!.isIntersecting) datThay(true); }, { threshold: 0.55 });
    o.observe(san.current!);
    return () => o.disconnect();
  }, []);
  // Đo chỗ của đồng xu trong cảnh đang mở; bỏ qua transform để không đo trúng lúc cảnh đang chạy.
  const neo = useCallback(() => {
    const s = san.current!, e = s.querySelector<HTMLElement>(`.g-canh:not(.cu) :is([data-neo],.bi[data-m="${RIENG}"])`);
    if (!e) return;
    let x = e.offsetLeft + (e.classList.contains("bi") ? 0 : e.offsetWidth / 2), y = e.offsetTop + e.offsetHeight / 2;
    for (let p = e.offsetParent as HTMLElement | null; p && p !== s; p = p.offsetParent as HTMLElement | null) { x += p.offsetLeft; y += p.offsetTop; }
    const c = e.offsetWidth;
    datCho((t) => ({ x, y, c, goc: (t?.goc ?? 0) + (t && Math.abs(x - t.x) > 8 ? Math.sign(x - t.x) * 360 * Math.max(1, Math.round(Math.abs(x - t.x) / (Math.PI * c))) : 0) }));
  }, []);
  useEffect(() => {
    if (!thay) return;
    const x = requestAnimationFrame(neo), o = new ResizeObserver(neo);
    o.observe(san.current!);
    return () => { cancelAnimationFrame(x); o.disconnect(); };
  }, [i, thay, cach, neo]);
  useEffect(() => { datDong(false); }, [i]);
  const chon = (j: number) => { datChay(false); dat(j); };
  const het = i === VIEC.length - 1, ke = () => het ? datChay(false) : dat(i + 1);
  const gap = i === 0 || (i === 1 && !CACH[cach]![2]);
  return (
    <section ref={r} className={`g-bon${chay && trongTam ? "" : " dung"}`} id="cach-lam" tabIndex={-1}>
      <div className="g-ghim">
        <div>
          <h2 className="td">Bốn việc cho một khách</h2>
          <ol className="g-viec">{VIEC.map(([t, p], j) => <li key={t} className={i === j ? "nay" : ""}><button type="button" aria-expanded={i === j} onClick={() => chon(j)}><i className="td">{j + 1}</i><b className="td">{t}</b>{chay && i === j && thay && <u key={i} style={{ animationDuration: `${GIAY[j]}s` }} onAnimationEnd={ke} />}</button><div><p>{p}</p></div></li>)}</ol>
          {tuChay && <button type="button" className="lk g-phat" onClick={() => { if (!chay && het) dat(0); datChay(!chay); }}>{chay ? "Tạm dừng" : het ? "Xem lại từ đầu" : "Chạy tiếp"}</button>}
        </div>
        <div className="g-san" onPointerDown={() => datChay(false)} ref={san} data-canh={i}><DongMuc /><p className="g-vd">Hình minh họa</p>
          {thay && [cu, i].filter((j) => j >= 0).map((j) => <div key={j} className={`g-canh${j === i ? "" : " cu"}`} inert={j !== i}>{j === 0 ? <CanhXu onNay={() => nay(xu.current)} /> : j === 1 ? <CanhCach c={cach} dat={datCach} /> : j === 2 ? <CanhTin /> : <CanhDau d={dong} dat={datDong} />}</div>)}
          {cho && <i className={`g-di${gap ? " gap" : ""}`} aria-hidden="true" style={{ translate: `${cho.x}px 0` }}><s style={{ translate: `0 ${cho.y}px`, scale: cho.c / CO }}><b ref={xu} className="td" key={dong ? "x" : "s"} style={{ rotate: `${cho.goc}deg` }}>{dong ? <Icon n="duyet" /> : <>1.150{cho.c > 74 && <small>triệu</small>}</>}</b></s></i>}
        </div>
      </div>
    </section>
  );
}

/** Khách và số tiền ở đây do nhóm đặt ra để minh họa. */
const VD = ([["Nông sản", 320, 3], ["Bao bì", 540, 6], ["Cơ khí", 1150, 9], ["Dệt may", 880, 15], ["Thực phẩm", 2400, 19], ["Nội thất", 460, 23], ["Vật liệu", 1700, 26]] as const)
  .map(([nganh, t, d], i) => ({ sme_id: `ví dụ ${i + 1}`, nganh, so_tien_thieu: t * 1e6, viec_can_lam: "Gọi khách", han: new Date(Date.UTC(2026, 11, 3 + d)).toISOString().slice(0, 10) }) as unknown as ViecHomNayItem);
function CanhXu({ onNay }: { onNay: () => void }) {
  const K = useMemo(() => sapKhach({ ngay: "2026-12-03", khach: VD } as Parameters<typeof sapKhach>[0] & object), []), [xem, datXem] = useState(RIENG), [sang, datSang] = useState("");
  const the = useRef<HTMLDivElement>(null), [cho, datCho] = useState<{ x: number; t: number; tren: number; day: number; duoi: number }>(), k = K.find((x) => x.sme_id === xem)!;
  const doi = (m: string) => { datSang(m); if (m) datXem(m); };
  // Thẻ đứng trên đỉnh hàng xu, sợi dây thả thẳng xuống xu đang xem.
  useEffect(() => {
    const khung = the.current!.parentElement!, bai = khung.querySelector<HTMLElement>(".bai")!;
    const f = () => {
      if (!the.current) return;
      const xu = [...bai.querySelectorAll<HTMLElement>(".bi")], e = xu.find((b) => b.dataset.m === xem);
      if (!e) return;
      const x = bai.offsetLeft + e.offsetLeft, cao = the.current.offsetHeight, nua = the.current.offsetWidth / 2 + 14;
      const tren = bai.offsetTop + Math.max(48, Math.min(...xu.map((b) => b.offsetTop)) - cao - 40);
      datCho({ x, t: Math.max(nua, Math.min(khung.clientWidth - nua, x)), tren, duoi: tren + cao, day: Math.max(0, bai.offsetTop + e.offsetTop - tren - cao) });
    };
    const a = requestAnimationFrame(() => requestAnimationFrame(f)), o = new ResizeObserver(() => requestAnimationFrame(f));
    o.observe(bai);
    return () => { cancelAnimationFrame(a); o.disconnect(); };
  }, [xem]);
  return <>
    <i className={`g-day${cho ? " co" : ""}`} aria-hidden="true" style={cho && { translate: `${cho.x}px ${cho.duoi}px`, height: cho.day }} />
    <div ref={the} className={`g-the${cho ? " co" : ""}`} aria-live="polite" style={cho && { translate: `calc(${cho.t}px - 50%) ${cho.tren}px` }}><div key={xem}><b className="td">{k.nganh}</b><p>Thiếu <strong>{so(k.so_tien_thieu)} triệu</strong></p><p>Hạn trả {ngay(k.moc)}, còn {k.con} ngày</p></div></div>
    <DongXu viDu K={K} bat="2026-12-03" sang={sang} onSang={doi} onChon={(m, e) => { doi(m); if (m === RIENG) onNay(); else nay(e); const b = e.getBoundingClientRect(); no(b.left + b.width / 2, b.top + b.height / 2, e.classList.contains("gap") ? MAU.gap : MAU.thuong, 14, 0.8); }} />
  </>;
}

const CACH: [string, number, boolean, string][] = [["Giãn rồi vay", 40, true, "Lời còn lại cao nhất"], ["Vay có thế chấp", 34, true, "Phí thấp, cần tài sản"], ["Vay tín chấp", 18, true, "Về nhanh, phí cao"], ["Chờ khách trả", 82, false, "Không mất phí, trễ hạn"]];
function CanhCach({ c, dat }: { c: number; dat: (n: number) => void }) {
  return (
    <div className="g-cach"><em aria-hidden="true"><b>Hạn trả</b></em>
      {CACH.map(([t, d, kip, y], j) => <button type="button" key={t} aria-pressed={c === j} className={kip ? "" : "tre"} style={tt(j)} onClick={() => dat(j)}><span>{t}</span><div><i style={{ width: `${d}%` }} />{c === j && <u data-neo />}<b>{kip ? "Kịp" : "Trễ"}</b></div>{c === j && <small>{y}</small>}</button>)}
    </div>
  );
}

function CanhTin() {
  const [n, dat] = useState(itDong() ? 3 : 0);
  useEffect(() => { if (n > 2) return; const x = setTimeout(() => dat(n + 1), [450, 1500, 1200][n]); return () => clearTimeout(x); }, [n]);
  return (
    <div className="g-chat">
      <div className={`g-hoi1${n > 0 ? " ra" : ""}`}><i data-neo /><p>Chào anh chị, về hóa đơn <mark style={tt(0)}>1.400 triệu</mark>, bên em xin dời ngày trả thêm <mark style={tt(1)}>30 ngày</mark>. Bên em sẽ trả đủ một lần.</p><small>RM đọc lại rồi tự gửi</small></div>
      <div className={`g-dap${n > 2 ? " ra" : ""}`}>{n === 2 && <span className="cho"><i /><i /><i /></span>}<p>Cho chậm 30 ngày, cộng 2% giá trị hóa đơn nhé.</p><small>Dán vào web, AI đọc giúp</small></div>
    </div>
  );
}

function CanhDau({ d, dat }: { d: boolean; dat: (b: boolean) => void }) {
  const r = useRef<HTMLDivElement>(null);
  useEffect(() => { const x = setTimeout(() => dat(true), 2400); return () => clearTimeout(x); }, [dat]);
  useEffect(() => { if (d) nay(r.current, 0.14); }, [d]);
  return (
    <div className="g-to" ref={r}>
      <header><div><b className="td">Kế hoạch dòng tiền</b><small>Bản một trang cho khách</small></div><i data-neo /></header>
      <div className="g-cot" aria-hidden="true">{[42, 38, 46, -58, -52, -44, 30, 40].map((h, j) => <i key={j} className={h < 0 ? "am" : ""} style={{ ...tt(j), height: `${Math.abs(h)}%` }} />)}</div>
      <ol><li>Xin nhà cung cấp giãn 30 ngày</li><li>Nộp đủ hồ sơ vay trong tuần này</li><li>Thu hóa đơn đến hạn để trả nợ</li></ol>
      <p>Đây là gợi ý, chưa phải phê duyệt khoản vay.</p>
      {d ? <strong className="td">Được gửi khách</strong> : <button type="button" className="nut chinh" onClick={() => dat(true)}><Icon n="duyet" />Duyệt kế hoạch</button>}
    </div>
  );
}
