import { useEffect, useRef, type ReactNode } from "react";
import { Link, NavLink, useLocation, useParams } from "react-router";
import { DongMuc } from "../components/chung";
import { Icon, type TenIcon } from "../components/Icon";
import { itDong } from "../lib/hat";
import { useDanhSach } from "../lib/tai";

const KHOA = "xoay-kip-dang-xem";
const docMa = () => { try { return sessionStorage.getItem(KHOA) ?? ""; } catch { return ""; } };
const MUC: [TenIcon, string, string][] = [["nay", "Hôm nay", "/"], ["ke", "Kế hoạch", "ke-hoach"], ["dam", "Đàm phán", "dam-phan"], ["duyet", "Duyệt", "duyet"]];

/** Cảnh xanh rừng phía trên mọi màn, có menu. `chon` là khách đang chọn ở màn Hôm nay. */
export function Canh({ children, phai, chon, className = "" }: { children: ReactNode; phai?: ReactNode; chon?: string; className?: string }) {
  const { id } = useParams(), { search } = useLocation(), r = useRef<HTMLElement>(null);
  const ma = id ?? chon ?? docMa();
  useEffect(() => { try { if (id) sessionStorage.setItem(KHOA, id); } catch { /* trình duyệt chặn lưu */ } }, [id]);
  useEffect(() => {
    if (itDong() || !matchMedia("(hover:hover)").matches) return;
    const e = r.current!, s = e.querySelector<SVGElement>(":scope > .dongmuc")!;
    const f = (m: PointerEvent) => { s.style.transform = `translate(${(0.5 - m.clientX / innerWidth) * 28}px,${(0.5 - m.clientY / innerHeight) * 18}px)`; };
    e.addEventListener("pointermove", f, { passive: true });
    return () => e.removeEventListener("pointermove", f);
  }, []);
  return (
    <section ref={r} className={`canh ${className}`}>
      <DongMuc />
      <div className="dinh">
        <Link to="/" className="td ten-app" viewTransition>Xoay Kịp{__XOAY_KIP_MAU__ && <small>Số giả</small>}</Link>
        <nav className="thuoc" aria-label="Màn chính">
          {MUC.map(([i, n, d]) => d === "/" || ma
            ? <NavLink key={n} to={d === "/" ? "/" : `/ho-so/${ma}/${d}${id ? search : ""}`} end viewTransition><Icon n={i} /><span>{n}</span></NavLink>
            : <span key={n} className="tat" aria-disabled="true"><Icon n={i} /><span>{n}</span></span>)}
        </nav>
        <div>{phai}</div>
      </div>
      {children}
    </section>
  );
}

export function KhachTiep() {
  const { id } = useParams(), { pathname } = useLocation(), { data } = useDanhSach();
  const ds = data?.khach.filter((k) => k.han) ?? [], i = ds.findIndex((k) => k.sme_id === id), sau = ds[(i + 1) % ds.length];
  if (!sau || sau.sme_id === id) return null;
  return <Link className="tron" viewTransition to={`/ho-so/${sau.sme_id}/${pathname.split("/")[3] ?? "ke-hoach"}`}><span>Khách tiếp<span className="dai"> theo</span></span><Icon n="toi" /></Link>;
}
