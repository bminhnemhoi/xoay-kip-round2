import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { ViecHomNayItem } from "../../api/types";
import { Canh } from "../../app/Canh";
import { BaoLoi, Cuon, DangTai, tt, Vong } from "../../components/chung";
import { Icon, type TenIcon } from "../../components/Icon";
import { cach, cong, hoa, HOM_NAY, ngay, so } from "../../lib/dinh-dang";
import { itDong, MAU, nay, no } from "../../lib/hat";
import { useDanhSach } from "../../lib/tai";

type Khach = ViecHomNayItem & { han: string; con: number };
type Nhom = "nay" | "sau" | "on";
/** API trả việc cần làm bằng câu dài; màn này chỉ cần nhãn ngắn: làm gì, trước ngày nào, còn thiếu gì. */
function viecNgan({ viec_can_lam: v, ly_do_uu_tien: l }: ViecHomNayItem): { n: TenIcon; ten: string; phu: string } {
  const giay = `${v} ${l ?? ""}`.match(/thiếu (\d+) giấy/)?.[1], nop = `${v} ${l ?? ""}`.match(/chậm nhất (\d\d\/\d\d)/)?.[1];
  const phu = [nop && `muộn nhất ${nop}`, giay && `thiếu ${giay} giấy`].filter(Boolean).join(", ");
  if (/không nên vay/i.test(v)) return { n: "canh", ten: "Không nên vay", phu: "" };
  if (/xin (?:nhà cung cấp )?(?:giãn|dời)/i.test(v)) { const d = v.match(/ít nhất (\d+) ngày/)?.[1]; return { n: "gian", ten: d ? `Xin giãn từ ${d} ngày` : "Xin giãn hạn trả", phu }; }
  if (/hồ sơ/i.test(v)) { const noi = v.match(/hồ sơ vay ([^.;,(]+)/)?.[1]?.trim(); return { n: "vay", ten: `Làm hồ sơ vay${noi ? ` ${noi}` : ""}`, phu }; }
  return { n: "goi", ten: /^Gọi khách/.test(v) ? "Gọi khách" : hoa(v), phu };
}
const THU = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

export function Today() {
  const { data, loi, taiLai } = useDanhSach();
  const nav = useNavigate();
  const [tab, datTab] = useState<Nhom>("nay"), [tu, datTu] = useState(""), [chon, datChon] = useState("");
  const the = useRef<HTMLElement>(null);
  const { K, yen } = useMemo(() => ({
    K: (data?.khach ?? []).filter((k): k is ViecHomNayItem & { han: string } => !!k.han).map((k): Khach => ({ ...k, con: cach(k.han, data!.ngay) })).sort((a, b) => a.con - b.con),
    yen: (data?.khach ?? []).filter((k) => !k.han),
  }), [data]);
  const nhom = { nay: K.filter((k) => k.con <= HOM_NAY), sau: K.filter((k) => k.con > HOM_NAY) };
  const xem = K.find((k) => k.sme_id === chon) ?? K[0];
  const viec = xem && viecNgan(xem);
  const t = tu.trim().toLowerCase(), hop = (k: ViecHomNayItem) => k.sme_id.toLowerCase().includes(t);
  const loc = t ? K.filter(hop) : tab === "on" ? [] : nhom[tab], locYen = t ? yen.filter(hop) : tab === "on" ? yen : [];
  const maLa = /^sme\d{3,}$/.test(t) && !loc.some((k) => k.sme_id.toLowerCase() === t) && !locYen.some((k) => k.sme_id.toLowerCase() === t) ? t.toUpperCase() : "";

  const chonKhach = (m: string, bong?: HTMLElement) => {
    const k = K.find((x) => x.sme_id === m)!;
    datChon(m);
    nay(the.current, 0.3);
    if (!bong) return nay(document.querySelector(`.bi[data-m="${m}"]`), 1);
    const r = bong.getBoundingClientRect();
    no(r.left + r.width / 2, r.top + r.height / 2, k.con <= HOM_NAY ? MAU.gap : MAU.thuong, 14, 0.8);
    datTu("");
    datTab(k.con <= HOM_NAY ? "nay" : "sau");
    setTimeout(() => {
      const e = document.querySelector<HTMLElement>(`.k[data-m="${m}"]`), c = e?.closest<HTMLElement>(".cuon");
      if (e && c && innerWidth > 760) c.scrollTo({ top: e.offsetTop - c.clientHeight / 2 + e.offsetHeight / 2, behavior: itDong() ? "auto" : "smooth" });
      nay(e, 0.4);
    });
  };

  if (!data) return <Canh><title>Hôm nay, Xoay Kịp</title><div className="giua">{loi ? <BaoLoi loi={loi} thuLai={() => void taiLai()} /> : <DangTai chu="Đang tải danh sách" />}</div></Canh>;
  return (
    <>
      <title>Hôm nay, Xoay Kịp</title>
      <Canh className="m-nay" chon={xem?.sme_id} phai={<span className="tron ngay">{THU[new Date(`${data.ngay}T00:00:00Z`).getUTCDay()]}, {ngay(data.ngay)}</span>}>
        <div className="trai">
          <h1 className="td vao">{nhom.nay.length ? `${nhom.nay.length} khách cần gọi hôm nay` : "Hôm nay không ai cần gọi gấp"}</h1>
          {xem && <section ref={the} className="goi o vao" style={tt(1)} aria-live="polite">
            <div className="ai"><Vong d={xem.con} /><div><h2 className="td">{xem.sme_id}</h2><p>Còn {xem.con} ngày</p></div></div>
            <dl className="o2"><div><dt>Đang thiếu</dt><dd className="td">{so(xem.so_tien_thieu)} triệu</dd></div><div><dt>Hạn trả</dt><dd className="td">{ngay(xem.han)}</dd></div></dl>
            <p className="viec"><Icon n={viec!.n} /><span>{viec!.ten}{viec!.phu && <small>{hoa(viec!.phu)}</small>}</span></p>
            <Link className="nut chinh" viewTransition to={`/ho-so/${xem.sme_id}/ke-hoach`}><Icon n="ke" />Mở kế hoạch</Link>
          </section>}
        </div>
        <Bong K={K} bat={data.ngay} chon={xem?.sme_id} soNay={nhom.nay.length} onChon={chonKhach} />
      </Canh>
      <section className="mat m-nay">
        <div className="dau">
          <div className="tab" role="group" aria-label="Nhóm khách">
            {([["nay", "Hôm nay", nhom.nay.length], ["sau", "Theo dõi", nhom.sau.length], ["on", "Ổn", yen.length]] as const).map(([m, n, c]) =>
              <button type="button" key={m} aria-pressed={!t && tab === m} onClick={() => { datTab(m); datTu(""); }}>{n}<b className="td">{c}</b></button>)}
          </div>
          <form className="tim" role="search" onSubmit={(e) => { e.preventDefault(); const m = maLa || loc[0]?.sme_id || locYen[0]?.sme_id; if (t && m) void nav(`/ho-so/${m}/ke-hoach`); }}>
            <Icon n="kinh" /><label className="sr-only" htmlFor="tim">Tìm mã khách</label>
            <input id="tim" type="search" autoComplete="off" placeholder="Mã khách, ví dụ SME0144" value={tu} onChange={(e) => datTu(e.target.value)} />
          </form>
        </div>
        <Cuon key={t ? "tim" : tab} nhan="Danh sách khách" className="ds">
          {loc.length > 0 && <div className="luoi">{loc.map((k) => (
            <button type="button" className="k" key={k.sme_id} data-m={k.sme_id} aria-current={k === xem ? "true" : undefined} onClick={() => chonKhach(k.sme_id)}>
              <Vong d={k.con} gap={k.con <= HOM_NAY} /><span className="m">{k.sme_id}</span><span className="t td">{so(k.so_tien_thieu)} tr</span>
              <ViecDong k={k} /><span className="h">hạn {ngay(k.han)}</span>
            </button>))}</div>}
          {locYen.length > 0 && <div className="yen">{locYen.map((k) => <Link className="the xanh" key={k.sme_id} to={`/ho-so/${k.sme_id}/ke-hoach`}>{k.sme_id}</Link>)}</div>}
          {maLa ? <p className="trong">{maLa} ngoài danh sách của bạn. <Link to={`/ho-so/${maLa}/ke-hoach`}>Mở hồ sơ {maLa}</Link></p>
            : !loc.length && !locYen.length && <p className="trong">{t ? "Không thấy mã này. Nhập đủ mã, ví dụ SME0144." : "Nhóm này chưa có khách."}</p>}
        </Cuon>
        <p className="sr-only" role="status">{loc.length + locYen.length} khách</p>
      </section>
    </>
  );
}

function ViecDong({ k }: { k: ViecHomNayItem }) {
  const v = viecNgan(k);
  return <span className="v"><Icon n={v.n} /><span>{v.ten}{v.phu && `, ${v.phu}`}</span></span>;
}

/** Độ dày cạnh xu. */
const canhXu = (c: number) => Math.round(Math.max(3, Math.min(9, c * 0.07)));

/** Mỗi đồng xu là một khách: càng trái càng gấp, càng to càng thiếu nhiều. */
function Bong({ K, bat, chon, soNay, onChon }: { K: Khach[]; bat: string; chon?: string; soNay: number; onChon: (m: string, e: HTMLElement) => void }) {
  const r = useRef<HTMLDivElement>(null), [[w, h], datC] = useState<[number, number]>([0, 0]), [meo, datMeo] = useState<Khach | null>(null), [lan, datLan] = useState(true);
  useLayoutEffect(() => {
    const e = r.current!, o = new ResizeObserver(() => datC([e.clientWidth, e.clientHeight]));
    o.observe(e);
    return () => o.disconnect();
  }, []);
  useEffect(() => { const x = setTimeout(() => datLan(false), 2000); return () => clearTimeout(x); }, []);
  const D = Math.max(28, Math.min(60, (K.at(-1)?.con ?? 0) + 2)), vi = (d: number) => Math.max(0, Math.min(D, d)) / D;
  const vt = useMemo(() => {
    const ra = new Map<string, { c: number; y: number }>(), nho = w < 460;
    if (!w) return ra;
    let he = nho ? 1.25 : Math.min(h * 0.0066, w * 0.0024);
    for (let lap = 0; lap < 16; lap++) { // xu to đặt trước, xu sau nhích lên tới khi không chạm ai
      const dat: { x: number; y: number; c: number }[] = [];
      let cao = 0;
      for (const k of [...K].sort((a, b) => b.so_tien_thieu - a.so_tien_thieu)) {
        const c = Math.max(nho ? 30 : 32, Math.sqrt(k.so_tien_thieu / 1e6) * he), x = (Math.max(0, Math.min(D, k.con)) / D) * w;
        let y = c / 2;
        while (dat.some((p) => Math.hypot(p.x - x, Math.max(0, Math.abs(p.y - y) - 9)) < (p.c + c) / 2 + 3)) y += 2;
        dat.push({ x, y, c });
        ra.set(k.sme_id, { c, y: y - c / 2 });
        cao = Math.max(cao, y + c / 2 + 10);
      }
      if (cao < h - 52) break;
      he *= 0.93;
    }
    return ra;
  }, [K, w, h, D]);
  const pm = meo && vt.get(meo.sme_id);
  // Bảng chú thích nằm ngay trên xu; vướng xu khác thì nhích lên, tối đa 120px.
  const xMeo = meo ? Math.min(w - 100, Math.max(100, vi(meo.con) * w)) : 0, yGoc = pm ? h - pm.y - pm.c - canhXu(pm.c) - 8 : 0;
  const vuong = (y: number) => K.some((k) => { const p = vt.get(k.sme_id); if (!p || k === meo) return false; const tren = h - p.y - p.c - canhXu(p.c); return Math.abs(vi(k.con) * w - xMeo) < p.c / 2 + 108 && tren < y - 6 && tren + p.c + canhXu(p.c) > y - 70; });
  let yMeo = yGoc;
  while (yMeo > yGoc - 120 && yMeo > 64 && vuong(yMeo)) yMeo -= 4;
  if (vuong(yMeo)) yMeo = yGoc;
  const vach = `${((HOM_NAY + 0.5) / D) * 100}%`;
  return (
    <div ref={r} className="bai" role="group" aria-label="Khách theo ngày đến hạn. Đồng xu càng to, thiếu càng nhiều">
      <div className="nen1" style={{ width: vach }} />
      <div className="vach1" style={{ left: vach }}><span className="b1">Gọi hôm nay<b className="td">{soNay}</b></span><span className="b2">Theo dõi<b className="td">{K.length - soNay}</b></span></div>
      {K.map((k) => { const p = vt.get(k.sme_id); return p && p.y > 2 ? <i key={k.sme_id} className={`cong${k.con <= HOM_NAY ? " gap" : ""}`} style={{ left: `${vi(k.con) * 100}%`, height: p.y + 6 }} /> : null; })}
      {K.map((k, i) => {
        const p = vt.get(k.sme_id);
        if (!p) return null;
        const e = canhXu(p.c);
        const mo = () => datMeo(k);
        return (
          <button type="button" key={k.sme_id} data-m={k.sme_id} className={`bi${p.c < 46 ? " vua be" : p.c < 88 ? " vua" : ""}${k.con <= HOM_NAY ? " gap" : ""}`} aria-pressed={k.sme_id === chon} aria-label={`${k.sme_id}, còn ${k.con} ngày, thiếu ${so(k.so_tien_thieu)} triệu`}
            style={{ left: `${vi(k.con) * 100}%`, bottom: p.y + e + 1, width: p.c, height: p.c, ["--e" as string]: `${e}px`, ["--k" as string]: `${Math.max(3, p.c * 0.055)}px`, ["--c" as string]: `${p.c}px`, animation: lan ? undefined : "none", animationDelay: lan ? `${Math.min(i, 30) * 40}ms` : undefined }}
            onClick={(e) => onChon(k.sme_id, e.currentTarget)} onPointerEnter={mo} onPointerLeave={() => datMeo(null)} onFocus={mo} onBlur={() => datMeo(null)}>
            {p.c >= 34 && <span>{p.c >= 88 ? k.sme_id : k.sme_id.slice(3)}</span>}{p.c >= 50 && <b className="td">{so(k.so_tien_thieu)}</b>}
          </button>
        );
      })}
      {Array.from({ length: Math.floor(D / 7) + 1 }, (_, i) => i * 7).map((d) => <span key={d} className="moc" style={{ left: `${vi(d) * 100}%` }}>{d ? ngay(cong(bat, d)) : "Nay"}</span>)}
      {meo && pm && <div className="meo" style={{ left: xMeo, top: Math.max(64, yMeo) }}>{meo.sme_id}: thiếu {so(meo.so_tien_thieu)} triệu<small>Còn {meo.con} ngày, hạn {ngay(meo.han)}</small></div>}
    </div>
  );
}
