import "../../styles/landing.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { Link, useNavigate } from "react-router";
import { XuNho } from "../../components/chung";
import { cong } from "../../lib/cong";
import { dungThu, usePhien } from "../../lib/phien";
import { sanDanhSach } from "../../lib/tai";
import { taoDuongMay, trangThaiDau } from "./canh/duong-may";
import { CANH, type TenCanh } from "./hop-dong";
import { LopChu } from "./lop-chu/LopChu";
import { TEN_APP as TEN } from "./lop-chu/ten-app";
import { MoDau } from "./MoDau";
import { ViSao } from "./ViSao";

gsap.registerPlugin(ScrollTrigger);
const TEN_CANH = Object.keys(CANH) as TenCanh[];
/** Đã mở trang này một lần trong phiên thì khỏi diễn màn chờ. */
let daMo = false;
const kep = (v: number) => Math.min(1, Math.max(0, v));

export default function Landing() {
  const { tk, choDungThu } = usePhien(), nav = useNavigate(), [gui, datGui] = useState(false), [loi, datLoi] = useState("");
  const goc = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), cuon = useRef<Lenis | null>(null), lapTay = useRef(0);
  const [ve, datVe] = useState<"tai" | "xong" | "tinh">("tai"), [giam] = useState(() => matchMedia("(prefers-reduced-motion:reduce)").matches);

  const [mo, datMo] = useState(daMo || giam);
  // Che trước lần vẽ đầu, để không thấy trang lúc cảnh 3D còn trống
  useLayoutEffect(() => { if (!daMo) { cong.che(); return () => { if (!daMo) cong.bo(); }; } }, []);

  useEffect(() => {
    const g = goc.current!, cv = canvas.current!, nhe = matchMedia("(max-width:760px),(pointer:coarse)").matches;
    let canh: import("./canh/cau-canh").CanhCau | null = null, troi: typeof import("./canh/moi-truong") | null = null, huy = false, song = true;
    const lenis = giam ? null : new Lenis({ lerp: 0.105, wheelMultiplier: 0.95, anchors: false });
    cuon.current = lenis;
    lenis?.on("scroll", ScrollTrigger.update);
    if (!daMo) lenis?.stop();
    gsap.ticker.lagSmoothing(0);

    const st = trangThaiDau(), chuot = { x: 0, y: 0, mx: 0, my: 0 };
    let may = taoDuongMay(innerWidth < innerHeight), moc: { i: number; dau: number; dai: number }[] = [], nen = "", troiCu = "", xeT = -29;
    const nhan = [...g.querySelectorAll<HTMLElement>("#moi-sang [data-diem]")].map((e) => ({ e, d: e.dataset.diem!.split(",").map(Number) as [number, number, number] }));
    const viSao = g.querySelector<HTMLElement>("#vi-sao")!;
    const do_ = () => {
      may = taoDuongMay(innerWidth < innerHeight);
      moc = TEN_CANH.map((t, i) => { const e = g.querySelector<HTMLElement>(`#${t}`)!; return { i, dau: e.offsetTop, dai: e.offsetHeight }; });
    };
    /** Đang ở cảnh thứ mấy, cộng phần đã đi trong cảnh đó. */
    const viTri = (y: number) => { const m = moc.findLast((k) => y >= k.dau - 1) ?? moc[0]!; const cuoi = m.i === moc.length - 1; return m.i + kep((y - m.dau) / Math.max(1, m.dai - (cuoi ? innerHeight : 0))); };

    const khung = (t: number, ms: number) => {
      lenis?.raf(t * 1000);
      if (!song) return;
      const y = lenis ? lenis.scroll : scrollY, x = viTri(y);
      baoTrang(x, y);
      if (!canh || !troi) return;
      may(x, st);
      // Màn rộng mà thấp: màn đầu ngắm hẹp lại, để cáp hai bên không chạm tiêu đề
      const ty = innerWidth / innerHeight;
      if (x < 1 && ty > 1.5) st.goc *= 1 - (1 - Math.pow(1.5 / ty, 0.6)) * (1 - kep((x - 0.4) / 0.6));
      // Rời màn đầu thì cầu trở về lúc chưa xử lý, để kể tiếp từ đầu
      if (x < 1) st.lap = lapTay.current * (1 - kep((x - 0.4) / 0.45));
      // Đủ mười đốt thì xe chạy qua. Kéo ngược lại lúc xe đang giữa cầu thì đốt chờ xe qua hẳn rồi mới nhấc.
      if (x < 1.9) {
        const giay = Math.min(ms, 50) / 1000, du = st.lap > 9.98;
        if (xeT > -24 && xeT < 24) { xeT += giay * (du ? 20 : 46); st.lap = 10; }
        else if (du && xeT >= -29) xeT = Math.min(110, xeT + giay * 20);
        else if (xeT > 24) xeT = -90;
        else xeT = xeT < -29 ? Math.min(-29, xeT + giay * 34) : -29;
        st.xe = xeT; st.chan = kep((st.lap - 9.6) / 0.4);
      } else xeT = -29;
      if (!nhe) {
        chuot.x += (chuot.mx - chuot.x) * 0.045; chuot.y += (chuot.my - chuot.y) * 0.045;
        const xa = Math.hypot(st.px - st.tx, st.pz - st.tz) * 0.018;
        st.px += chuot.x * xa; st.py += chuot.y * xa * 0.5;
      }
      canh.ve(st, giam ? 8 : t);
      // Hai mố ở cảnh hai mốc ngày đứng thẳng dưới hai mép cầu hở
      if (x > 0.8 && x < 2.3) {
        const a = canh.diem(-20, -1.9, 4.5), b = canh.diem(20, -1.9, 4.5);
        viSao.style.setProperty("--ga", `${(a.x * innerWidth).toFixed(1)}px`); viSao.style.setProperty("--gb", `${((1 - b.x) * innerWidth).toFixed(1)}px`); viSao.style.setProperty("--gy", `${(a.y * innerHeight).toFixed(1)}px`);
      }
      // Thẻ tên và số ngày hở bám theo từng cây cầu
      if (x > 6.7 && x < 8.6) {
        // Lúc rời cảnh, màn vẫn được GSAP giữ đứng yên nên nhãn không phải bù; chỉ khi giảm chuyển động nó mới trôi thật
        const s = moc[7]!, tren = Math.max(s.dau - y, giam ? Math.min(0, s.dau + s.dai - innerHeight - y) : 0);
        for (const { e, d } of nhan) { const p = canh.diem(...d); e.style.setProperty("--x", `${p.x * innerWidth}px`); e.style.setProperty("--y", `${p.y * innerHeight - tren}px`); }
      }
      const m = troi.mauTroi(st.gio), cao = may3d() ?? 1;
      const moi = `${m.dinh}|${m.giua}|${m.chan}|${cao.toFixed(3)}`;
      if (moi !== troiCu) { troiCu = moi; g.style.setProperty("--dinh", m.dinh); g.style.setProperty("--giua", m.giua); g.style.setProperty("--chan", m.chan); g.style.setProperty("--cao", `${(cao * 100).toFixed(1)}%`); }
    };
    /** Phần trang cần biết đang ở cảnh nào. Chạy cả khi máy không dựng được 3D. */
    const baoTrang = (x: number, y: number) => {
      g.style.setProperty("--di", kep(y / Math.max(1, document.documentElement.scrollHeight - innerHeight)).toFixed(4));
      const n = g.querySelector<HTMLElement>(`#${TEN_CANH[Math.min(TEN_CANH.length - 1, Math.floor(x + 0.12))]}`)?.dataset.nen ?? "sang";
      if (giam) g.dataset.canh = String(Math.min(2, Math.round(x)));
      if (n !== nen) { nen = n; g.dataset.nen = n; }
      // Dải nền đầu trang chỉ hiện khi tấm hỏi đáp đã chạm mép trên
      g.toggleAttribute("data-hoi", TEN_CANH[Math.floor(x)] === "hoi-dap");
    };
    const may3d = () => canh?.chanTroi();

    const chuotDi = (e: PointerEvent) => { chuot.mx = (e.clientX / innerWidth - 0.5) * 2; chuot.my = -(e.clientY / innerHeight - 0.5) * 2; };
    const co = () => { do_(); canh?.datCo(); };
    const an = () => { song = !document.hidden; };
    addEventListener("resize", co); addEventListener("pointermove", chuotDi, { passive: true }); document.addEventListener("visibilitychange", an);
    const ro = new ResizeObserver(do_); ro.observe(g);
    do_();
    gsap.ticker.add(khung);

    // Mở cổng khi cảnh sẵn sàng. Mạng chậm quá bảy giây thì mở luôn, cảnh 3D hiện sau.
    let bac = 0;
    const buoc = () => { cong.tien(++bac / 13); };
    const moCong = () => { clearTimeout(hen); if (huy || daMo) return; daMo = true; void cong.mo(() => { datMo(true); lenis?.start(); }); };
    const hen = setTimeout(moCong, 7000);
    void Promise.all([import("./canh/cau-canh"), import("./canh/moi-truong"), document.fonts.ready]).then(async ([a, b]) => {
      buoc();
      const c = await a.taoCanhCau(cv, nhe, buoc);
      // Lướt thử các góc máy lúc cầu còn ẩn, để card đồ họa dịch xong vật liệu trước lần cuộn đầu
      const nhap = trangThaiDau();
      for (const x of [9.5, 7.5, 6.3, 5.3, 4.12, 3.3, 1.5, 0.7, 0]) {
        if (huy) break;
        may(x, nhap); if (x === 0.7) nhap.lap = 4.5;
        c.ve(nhap, 0); buoc();
        await new Promise((r) => setTimeout(r));
      }
      if (huy) { c.huy(); return; }
      troi = b; canh = c; do_();
      if (import.meta.env.DEV) Object.assign(window, { __l: { st, lenis, moc, lapTay } });
      datVe("xong"); ScrollTrigger.refresh(); moCong();
    }).catch(() => { if (!huy) { datVe("tinh"); moCong(); } });

    const ctx = gsap.context(() => {
      if (giam) return;
      gsap.to(".l-ten", { yPercent: -13, autoAlpha: 0, ease: "none", scrollTrigger: { trigger: "#mo-dau", start: "8% top", end: "37% top", scrub: true } });
      gsap.timeline({ defaults: { ease: "power1.in" }, scrollTrigger: { trigger: "#mo-dau", start: "8% top", end: "36% top", scrub: true } })
        // Xong trước khi màn đầu bắt đầu trôi (37%), rồi ẩn hẳn: không ẩn thì tờ lịch bị kéo ngược lên cảnh hai
        .to(".l-gioi", { xPercent: -125 }, 0).to(".l-keo", { yPercent: 140 }, 0).set(".l-gioi,.l-keo", { autoAlpha: 0 });
    }, g);
    return () => {
      huy = true; clearTimeout(hen); gsap.ticker.remove(khung); ctx.revert(); ro.disconnect();
      removeEventListener("resize", co); removeEventListener("pointermove", chuotDi); document.removeEventListener("visibilitychange", an);
      lenis?.destroy(); cuon.current = null; canh?.huy();
    };
  }, [giam]);

  const toi = useCallback((e: MouseEvent<HTMLAnchorElement>, m: TenCanh) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    const s = document.getElementById(m)!, y = s.offsetTop;
    if (cuon.current) cuon.current.scrollTo(y, { duration: 1.6, easing: (t) => 1 - Math.pow(1 - t, 4) }); else scrollTo({ top: y });
    s.tabIndex = -1; s.focus({ preventScroll: true });
  }, []);
  /** Khép cổng, đổi sang trang kia, rồi mở cổng ra. Lỗi thì mở lại đúng chỗ cũ. */
  const sang = async (duong: string, truoc?: () => Promise<unknown>) => {
    if (gui) return;
    datGui(true); datLoi("");
    const khep = cong.khep();
    try {
      cong.tien(0.4);
      await truoc?.(); cong.tien(0.7);
      if (duong === "/") await sanDanhSach();
      await khep; cong.tien(1);
      await cong.lien();
      await nav(duong, { state: duong === "/" ? { moi: true } : undefined });
      requestAnimationFrame(() => requestAnimationFrame(() => { void cong.mo(); }));
    } catch { await khep; datGui(false); await cong.mo(); datLoi("Chưa vào được. Kiểm tra mạng rồi thử lại."); }
  };
  const di = (duong: string) => (e: MouseEvent) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return; e.preventDefault(); void sang(duong); };
  const nut = tk ? <Link className="l-nut" to="/" onClick={di("/")}>Vào bảng việc</Link> : choDungThu
    ? <button type="button" className="l-nut" aria-disabled={gui || undefined} onClick={() => void sang("/", dungThu)}>Dùng thử</button>
    : <Link className="l-nut" to="/dang-nhap" onClick={di("/dang-nhap")}>Dùng thử</Link>;

  return (
    <div className="g-trang l-trang" ref={goc} data-nen="sang" data-ve={ve} data-mo={mo || undefined} style={{ "--di": 0 } as CSSProperties}>
      <title>{`${TEN}, trợ lý vốn lưu động cho nhân viên ngân hàng`}</title>
      <div className="l-troi" aria-hidden="true" />
      <canvas ref={canvas} className="l-canvas" aria-hidden="true" />
      <div className="l-truoc">
        <h1 id="l-h1" className="l-ten"><small>Trợ lý vốn lưu động cho nhân viên ngân hàng</small> <span>Biết trước ngày</span> <span>khách thiếu tiền</span></h1>
      </div>
      <header className="l-dau">
        <a href="#mo-dau" className="l-hieu" onClick={(e) => toi(e, "mo-dau")}><span className="l-vong"><XuNho /></span>{TEN}</a>
        <div className="l-goi">{nut}</div>
      </header>
      <main>
        <MoDau lapTay={lapTay} san={ve === "xong" && mo} giam={giam} dungThu={nut} />
        <ViSao />
        <LopChu dungThu={nut} />
      </main>
      <p className="l-loi" role="alert">{loi}</p>
    </div>
  );
}
