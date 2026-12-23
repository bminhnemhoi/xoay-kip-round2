import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from "react";
import { tt } from "../../components/chung";
import { cong, hoa, ngay } from "../../lib/dinh-dang";
import { dangXemLai } from "../../lib/chuyen-man";
import { itDong } from "../../lib/hat";

export interface BieuDoApi { han: (d: number) => void }
interface Props {
  /** Số dư gốc và số dư sau khi làm theo cách đang xem, đơn vị triệu. */
  goc: number[]; sau: number[];
  /** Thấp nhất và cao nhất của mọi mức giãn. Trục dọc theo số này nên đứng yên khi kéo. */
  mien: readonly [number, number];
  bat: string; soTuan: number; han: number;
  khoan: { ten: string; tien: string } | null;
  ref?: Ref<BieuDoApi>;
}

const tr = (n: number) => Math.round(n).toLocaleString("vi-VN").replace("-", "−");
const noiSo = (v: number) => `${v < 0 ? "thiếu" : "còn"} ${tr(Math.abs(v))} triệu`;
const BUOC = [10, 20, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000];

/** Tính khung nhìn: trục dọc, tuần thấp nhất, tuần hết thiếu. */
function tinh({ mien: [day, dinh], sau, soTuan }: Pick<Props, "mien" | "sau" | "soTuan">) {
  const bien = dinh - Math.min(0, day) || 100, lo = Math.min(0, day) - bien * 0.2, hi = dinh + bien * 0.12;
  const b = BUOC.find((k) => (hi - lo) / k <= 6) ?? 20000, muc: number[] = [];
  for (let v = Math.ceil(lo / b) * b; v <= hi; v += b) muc.push(v);
  let thap = 0;
  sau.slice(0, soTuan).forEach((v, i) => { if (v < sau[thap]!) thap = i; });
  const h = sau.findIndex((v, i) => i > thap && v >= 0);
  return { lo, hi, muc, thap, het: sau[thap]! < 0 && h > 0 && h < soTuan ? h : -1 };
}

/** Số dư dự báo: mỗi tuần một chấm, xanh là còn, đỏ là thiếu. Đổi cách thì đường chạy theo bằng lò xo. */
export function BieuDo(p: Props) {
  const { goc, sau, mien, bat, soTuan, han, khoan } = p;
  const khung = useRef<HTMLDivElement>(null), may = useRef<{ dich: (tuc?: boolean) => void; han: (d: number) => void } | null>(null), moi = useRef(p);
  const c = useMemo(() => tinh({ mien, sau, soTuan }), [mien, sau, soTuan]);
  const N = goc.length, thang = useMemo(() => Array.from({ length: N * 7 }, (_, d) => d).filter((d) => cong(bat, d).endsWith("-01")).map((d) => [d, `Tháng ${Number(cong(bat, d).slice(5, 7))}`] as const), [bat, N]);
  useImperativeHandle(p.ref, () => ({ han: (d) => may.current?.han(d) }), []);

  useEffect(() => {
    const D = khung.current!, S = D.querySelector("svg")!, it = itDong();
    const $ = <T extends Element = SVGElement>(s: string) => D.querySelector<T>(s)!, $$ = (s: string) => [...D.querySelectorAll<SVGElement>(s)];
    const n = moi.current.goc.length;
    let m = tinh(moi.current), tgt: number[] = [], cur: number[] = [], toc: number[] = [], chay = 0, tc = 0, hanVe = moi.current.han, hien = it || dangXemLai() ? 1 : 0;
    let X = (_: number) => 0, Y = (_: number) => 0;
    const lay = () => { m = tinh(moi.current); tgt = [...moi.current.sau, moi.current.soTuan - 1, m.lo, m.hi]; };
    const cham = $$(".cham circle"), truc = $$(".truc text");

    // Nhãn đổi tuần thì trượt sang chỗ mới, không phóng. `buoc` là phần đường đi được trong khung hình này.
    const cho: Record<string, [number, number]> = {}; let buoc = 1, conTruot = false;
    const truot = (ten: string, x: number, y: number) => {
      const c = cho[ten] ??= [x, y];
      c[0] += (x - c[0]) * buoc; c[1] += (y - c[1]) * buoc;
      if (Math.abs(x - c[0]) + Math.abs(y - c[1]) < 0.4) { c[0] = x; c[1] = y; } else conTruot = true;
      return c;
    };

    const ve = () => {
      const w = D.clientWidth, h = D.clientHeight, gon = h < 250, L = 56, R = 22, T = gon ? 34 : 52, B = 28;
      if (!w || !h) return;
      const xm = cur[n]!, lo = cur[n + 1]!, hi = cur[n + 2]!, k = cur.slice(0, n), G = moi.current.goc;
      X = (d) => L + (d / 7 / xm) * (w - L - R); Y = (v) => T + ((hi - v) / (hi - lo)) * (h - T - B);
      const y0 = Y(0), xc = L - 4 + (w - R - L + 6) * hien;
      D.classList.toggle("gon", gon);
      const noi = (a: number[]) => `M${a.map((v, i) => `${X(i * 7).toFixed(1)} ${Y(v).toFixed(1)}`).join("L")}`;
      for (const e of $$(".day,.bong")) e.setAttribute("d", noi(k));
      for (const e of $$(".nen")) e.setAttribute("d", `${noi(k)}L${X((n - 1) * 7)} ${y0}L${X(0)} ${y0}Z`);
      const lech = Math.min(1, Math.max(...k.map((v, i) => Math.abs(v - G[i]!))) / ((hi - lo) * 0.08));
      const cu = $(".cu"); cu.setAttribute("d", noi(G)); cu.style.opacity = String(lech);
      // Nửa bề rộng nhãn ước theo số chữ, khỏi đo lại bố cục ở từng khung hình.
      const nua = (s: string) => (D.querySelector<HTMLElement>(`${s} span`)?.offsetWidth ?? 0) / 2, kep = (x: number, s: string) => { const r = nua(s) + 2; return Math.max(w < 460 ? (s === ".n-thap" ? L + r - 4 : r) : L + r - 20, Math.min(w - r, x)); }, xThap = (() => { const i = m.thap, r = nua(".n-thap") + 24, cho = Y(k[i]!) + 16 > h - B - 30; // hết chỗ bên dưới: đứng cạnh điểm đáy, phía đường dốc hơn
        return kep(X(i * 7) + (cho ? (k[i + 1] ?? -Infinity) > (k[i - 1] ?? -Infinity) ? r : -r : 0), ".n-thap"); })(), yT = Y(k[m.thap]!), hep = yT + 16 > h - B - 30, 
        // Máy hẹp, điểm đáy sát trục số: hai bên không đủ chỗ thì nhãn lên trên đường, không đè trục và không che đường.
        kin = w < 460 && hep && X(m.thap * 7) - 2 * nua(".n-thap") - 24 < L, tranh = [-1, 0, 1, 2, 3].map((d) => Y(k[m.thap + d] ?? 0)),
        yThap = kin ? Math.max(28, Math.min(y0, ...tranh) - 40) : Math.min(h - B - 30, hep ? yT - 12 : yT + 16);
      // Chữ "Nếu không làm gì" nằm dưới đường cũ, ở tuần thiếu nào không chạm nhãn "Thấp nhất".
      const choCu = G.slice(0, moi.current.soTuan - 1).map((v, i) => ({ v, x: Math.max(L + 60, Math.min(w - 70, X(i * 7))), y: Math.min(h - B - 6, Y(v) + 24) }))
        .filter((o) => o.v < 0 && (Math.abs(o.x - xThap) > 158 || o.y < yThap - 6 || o.y > yThap + 46)).sort((a, b) => Number(Math.abs(b.x - xThap) > 158) - Number(Math.abs(a.x - xThap) > 158))[0];
      const tcu = $(".tcu"); tcu.style.opacity = String(choCu && moi.current.soTuan < 10 ? lech : 0);
      if (choCu) { const [x, y] = truot("cu", choCu.x, choCu.y); tcu.setAttribute("x", String(x)); tcu.setAttribute("y", String(y)); }
      const cat = (id: string, y: number, c: number, x = xc) => { const r = $(`#bd-${id} rect`); r.setAttribute("x", String(L - 8)); r.setAttribute("width", String(Math.max(0, x - L + 8))); r.setAttribute("y", String(y)); r.setAttribute("height", String(Math.max(0, c))); };
      cat("tren", -400, y0 + 400); cat("duoi", y0, h + 400); cat("ca", -400, h + 900); cat("goc", -400, h + 900, w - R + 4);
      $(".bong").style.opacity = hien < 1 ? "0" : "1";
      $$(".luoi path").forEach((e) => e.setAttribute("d", `M${L} ${Y(Number(e.dataset.v))}H${w - R}`));
      $$(".ngang text").forEach((e) => { e.setAttribute("x", String(L - 10)); e.setAttribute("y", String(Y(Number(e.dataset.v)) + 4)); });
      $(".khong0").setAttribute("d", `M${L} ${y0}H${w - R}`);
      const rc = Math.max(0, Math.min(1, (16 - xm) / 8)) * 6.5;
      cham.forEach((e, i) => {
        const x = X(i * 7), o = x <= xc && x <= w - R + 4;
        e.setAttribute("cx", String(x)); e.setAttribute("cy", String(Y(k[i]!))); e.setAttribute("r", String(o ? (i === m.thap ? Math.max(8, rc) : rc) : 0)); e.setAttribute("fill", k[i]! < 0 ? "#ff9a82" : "#b6f3cf");
      });
      const thua = (w - L - R) / xm < 50;
      truc.forEach((e) => {
        const d = Number(e.dataset.d), tn = e.classList.contains("tn"), x = X(d);
        e.setAttribute("x", String(x)); e.setAttribute("y", String(h - 8));
        e.style.opacity = x > w - R + 8 || tn !== xm < 12 || (thua && (tn ? (d / 7) % 2 : w < 420 && Number(e.dataset.i) % 2)) ? "0" : "1";
      });
      const dat = (s: string, x: number, y: number) => { const e = D.querySelector<HTMLElement>(s); if (e) e.style.transform = `translate(${x}px,${y}px)`; };
      const xt = X(hanVe), d1 = $(".doc1");
      if (d1) { d1.setAttribute("d", `M${xt} ${T - 8}V${h - B}`); d1.style.opacity = hien < 1 || xt > w ? "0" : "1"; }
      const xTra = kep(xt, ".n-tra"); dat(".n-tra", xTra, 0);
      dat(".n-thap", ...truot("thap", xThap, yThap));
      if (m.het > 0) {
        // Chạm nhãn "Trả ..." thì "Hết thiếu" dạt sang phải nhãn đó.
        const y = Math.max(0, Y(k[m.het]!) - (gon ? 42 : 62)), x = kep(X(m.het * 7), ".n-het"), rH = nua(".n-het"), can = nua(".n-tra") + rH + 6;
        dat(".n-het", ...truot("het", y < (gon ? 30 : 54) && Math.abs(x - xTra) < can ? Math.min(w - rH, xTra + can) : x, y));
      } else delete cho.het;
      const l = $(".loe"); l.setAttribute("cx", String(X(m.thap * 7))); l.setAttribute("cy", String(Y(k[m.thap]!))); l.style.visibility = hien < 1 ? "hidden" : "";
    };
    const nhip = (t: number) => {
      const dt = Math.max(0, Math.min(0.024, (t - tc) / 1000)); tc = t;
      const bien = Math.max(1, tgt[n + 2]! - tgt[n + 1]!);
      let dong = false;
      if (hien < 1) { hien = Math.min(1, hien + dt / 0.9); dong = true; }
      for (let l = 0; l < 2; l++) cur.forEach((v, i) => { toc[i]! += ((tgt[i]! - v) * 230 - toc[i]! * 30) * (dt / 2); cur[i]! += toc[i]! * (dt / 2); });
      cur.forEach((v, i) => {
        const e = i === n ? 0.004 : bien * 0.0004;
        if (Math.abs(tgt[i]! - v) < e && Math.abs(toc[i]!) < e * 8) { cur[i] = tgt[i]!; toc[i] = 0; } else dong = true;
      });
      buoc = 1 - Math.exp(-14 * dt); conTruot = false; ve(); buoc = 1;
      chay = dong || conTruot ? requestAnimationFrame(nhip) : 0;
    };
    const di = () => { if (!chay) { tc = performance.now(); chay = requestAnimationFrame(nhip); } };
    may.current = {
      dich: () => { lay(); if (it) { cur = [...tgt]; ve(); } else di(); },
      han: (d) => { hanVe = d; if (it) ve(); else di(); },
    };
    lay(); cur = [...tgt]; toc = cur.map(() => 0); ve(); if (!it) di();
    const o = new ResizeObserver(ve); o.observe(D);

    // Khung chú thích đuổi theo tuần đang chỉ bằng lò xo, nghiêng theo đà rồi đứng lại.
    const doc = D.querySelector<HTMLElement>(".doc")!, the = doc.firstElementChild as HTMLElement, chu = doc.querySelectorAll("b,small");
    const lx = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, chay: 0, tc: 0 }; let tuan = -1;
    const datDoc = () => { doc.style.transform = `translate(${lx.x}px,${lx.y}px)`; the.style.rotate = `${Math.max(-9, Math.min(9, lx.vx * 0.012))}deg`; };
    const nhay = (t: number) => {
      const dt = Math.max(0, Math.min(0.024, (t - lx.tc) / 1000)) / 2; lx.tc = t;
      for (let l = 0; l < 2; l++) { lx.vx += ((lx.tx - lx.x) * 520 - lx.vx * 27) * dt; lx.vy += ((lx.ty - lx.y) * 520 - lx.vy * 27) * dt; lx.x += lx.vx * dt; lx.y += lx.vy * dt; }
      const xong = Math.abs(lx.tx - lx.x) + Math.abs(lx.ty - lx.y) < 0.4 && Math.abs(lx.vx) + Math.abs(lx.vy) < 6;
      if (xong) Object.assign(lx, { x: lx.tx, y: lx.ty, vx: 0, vy: 0 });
      datDoc(); lx.chay = xong ? 0 : requestAnimationFrame(nhay);
    };
    /** Nhãn nào vướng khung chú thích thì nhường chỗ, nhãn khác giữ nguyên. */
    const nhuong = (rong: number, cao: number) => {
      const b = D.getBoundingClientRect(), x0 = b.left + lx.tx - rong / 2 - 6, y0 = b.top + lx.ty - 6;
      for (const e of D.querySelectorAll<HTMLElement>(".nhan")) { const r = e.firstElementChild!.getBoundingClientRect(); e.classList.toggle("an", r.right > x0 && r.left < x0 + rong + 12 && r.bottom > y0 && r.top < y0 + cao + 16); }
    };
    const re = (e: PointerEvent) => {
      const b = D.getBoundingClientRect(), { sau: s, goc: g, bat: t, soTuan: st } = moi.current;
      const i = Math.max(0, Math.min(st - 1, Math.round((e.clientX - b.left - X(0)) / (X(7) - X(0)))));
      if (i === tuan) return;
      const moiVao = tuan < 0; tuan = i;
      chu[0]!.textContent = `Tuần ${ngay(cong(t, i * 7))}`;
      chu[1]!.textContent = hoa(noiSo(s[i]!));
      chu[2]!.textContent = Math.abs(s[i]! - g[i]!) > 1 ? `Không làm gì: ${noiSo(g[i]!)}` : "";
      const rong = the.offsetWidth, cao = the.offsetHeight, x = Math.max(rong / 2, Math.min(b.width - rong / 2, X(i * 7)));
      // Tránh cả đoạn đường nằm dưới khung, không chỉ riêng chấm đang chỉ.
      const tai = (px: number) => { const u = Math.max(0, Math.min(st - 1, (px - X(0)) / (X(7) - X(0)))), l = Math.floor(u); return Y(s[l]! + ((s[l + 1] ?? s[l]!) - s[l]!) * (u - l)); };
      const quanh = [tai(x - rong / 2), Y(s[i]!), tai(x + rong / 2)], tren = Math.min(...quanh) - cao - 18;
      lx.tx = x; lx.ty = tren >= 0 ? tren : Math.min(b.height - cao, Math.max(...quanh) + 18);
      D.classList.add("ro"); nhuong(rong, cao);
      if (moiVao || it) { Object.assign(lx, { x: lx.tx, y: lx.ty, vx: 0, vy: 0 }); datDoc(); }
      else if (!lx.chay) { lx.tc = performance.now(); lx.chay = requestAnimationFrame(nhay); }
      cham.forEach((c, j) => { c.style.r = j === i ? "11px" : ""; });
    };
    const roi = () => { tuan = -1; D.classList.remove("ro"); D.querySelectorAll(".nhan.an").forEach((e) => e.classList.remove("an")); cham.forEach((c) => { c.style.r = ""; }); };
    D.addEventListener("pointermove", re); D.addEventListener("pointerdown", re); D.addEventListener("pointerleave", roi);
    S.style.opacity = "1";
    return () => { cancelAnimationFrame(chay); cancelAnimationFrame(lx.chay); o.disconnect(); may.current = null; D.removeEventListener("pointermove", re); D.removeEventListener("pointerdown", re); D.removeEventListener("pointerleave", roi); };
  }, [N]);
  useEffect(() => { moi.current = p; may.current?.dich(); }, [goc, sau, mien, soTuan, bat]);

  const thap = sau[c.thap]!;
  return (
    <div ref={khung} className="dat lan">
      <svg role="img" aria-label={`Số dư ${soTuan} tuần, thấp nhất tuần ${ngay(cong(bat, c.thap * 7))}: ${noiSo(thap)}`}>
        <defs>
          <linearGradient id="bd-gx" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#3f9f70" /><stop offset="1" stopColor="#22604a" /></linearGradient>
          <linearGradient id="bd-gd" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#7c2a1b" /><stop offset="1" stopColor="#c8452b" /></linearGradient>
          {["tren", "duoi", "ca", "goc"].map((i) => <clipPath id={`bd-${i}`} key={i}><rect /></clipPath>)}
        </defs>
        <g className="ngang">{c.muc.map((v) => <text key={v} data-v={v} textAnchor="end" className={v < 0 ? "am" : ""}>{tr(v)}</text>)}</g>
        <g clipPath="url(#bd-goc)"><path className="cu" fill="none" stroke="#ff9a82" strokeWidth="2.5" strokeDasharray="3 7" strokeLinecap="round" /></g>
        <g clipPath="url(#bd-tren)"><path className="nen" fill="url(#bd-gx)" /></g><g clipPath="url(#bd-duoi)"><path className="nen" fill="url(#bd-gd)" /></g>
        <g className="luoi" stroke="#e6f2ea" strokeOpacity=".2" strokeDasharray="5 6">{c.muc.map((v) => <path key={v} data-v={v} />)}</g>
        <path className="khong0" stroke="#e6f2ea" strokeOpacity=".75" strokeWidth="1.5" />
        <path className="doc1" stroke="#ffd88f" strokeWidth="2" strokeDasharray="5 5" visibility={khoan ? undefined : "hidden"} />
        <g clipPath="url(#bd-ca)"><path className="bong" fill="none" stroke="#06170f" strokeOpacity=".45" strokeWidth="5" strokeLinejoin="round" transform="translate(0 5)" /></g>
        <g clipPath="url(#bd-tren)"><path className="day" fill="none" stroke="#7fe0a9" strokeWidth="5" strokeLinejoin="round" /></g>
        <g clipPath="url(#bd-duoi)"><path className="day" fill="none" stroke="#ff7d5c" strokeWidth="5" strokeLinejoin="round" /></g>
        <circle className="loe" r="8" style={{ display: thap < 0 ? undefined : "none" }} />
        <g className="cham">{goc.map((_, i) => <circle key={i} stroke="#0e2a1f" strokeWidth="3" />)}</g>
        <g className="truc">
          {goc.slice(0, 12).map((_, i) => <text key={i} className="tn" data-d={i * 7} textAnchor="middle">{ngay(cong(bat, i * 7))}</text>)}
          {thang.map(([d, t], i) => <text key={t} data-d={d} data-i={i} textAnchor="middle">{t}</text>)}
        </g>
        <text className="tcu" textAnchor="middle">Nếu không làm gì</text>
      </svg>
      {c.het > 0 && <div className="nhan n-het" style={tt(2)}><span>Hết thiếu<small>{ngay(cong(bat, c.het * 7))}</small></span></div>}
      {khoan && <div className="nhan n-tra" style={tt(0)}><span><b>Trả {khoan.ten}</b><small>{ngay(cong(bat, han))}<i>, {khoan.tien}</i></small></span></div>}
      <div className={`nhan n-thap${thap < 0 ? "" : " tot"}`} style={tt(1)}><span>{thap < 0 ? `−${tr(-thap)}` : `Thấp nhất ${tr(thap)}`} triệu</span></div>
      <div className="doc" aria-hidden="true"><span><small /><b className="td" /><small /></span></div>
    </div>
  );
}
