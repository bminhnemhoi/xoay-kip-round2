import { createContext, useContext, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router";
import type { KeHoach } from "../api/types";
import { DongMuc, XuNho } from "../components/chung";
import { Icon } from "../components/Icon";
import { trieu } from "../lib/dinh-dang";
import { ghiDoDang } from "../lib/do-dang";
import { itDong } from "../lib/hat";
import { sapKhach } from "../lib/khach";
import { sanKeHoach, useDanhSach } from "../lib/tai";

export const KhCtx = createContext<KeHoach | null>(null);
export const BUOC = [["ke-hoach", "Kế hoạch"], ["dam-phan", "Xin giãn"], ["duyet", "Duyệt"]] as const;

/** Cảnh xanh rừng phía trên mọi màn. Trong hồ sơ thì có mã khách và ba bước. `anSo`: màn đã hiện số thiếu ở chỗ khác. */
export function Canh({ children, phai, anSo, daDuyet, className = "" }: { children: ReactNode; phai?: ReactNode; anSo?: boolean; daDuyet?: boolean; className?: string }) {
  const { id } = useParams(), r = useRef<HTMLElement>(null), kh = useContext(KhCtx);
  // Hiệu ứng nối màn cần biết vừa rời màn nào.
  useLayoutEffect(() => () => { document.documentElement.dataset.tu = className; }, [className]);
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
      <div className={`dinh${id ? " hs" : ""}`}>
        {id ? <div className="ve"><Link to="/" className="tron lui" viewTransition><Icon n="lui" /><span>Hôm nay</span></Link>
          <p><b className="td">{id}</b>{!anSo && kh && kh.phan_tich.thieu_thuc_te > 0 && <span>Thiếu {trieu(kh.phan_tich.thieu_thuc_te)}</span>}</p></div>
          : <Link to="/gioi-thieu" className="td ten-app" viewTransition><XuNho />Xoay Kịp{__XOAY_KIP_MAU__ && <small>Số mẫu</small>}</Link>}
        {id && <CacBuoc id={id} kh={kh} daDuyet={daDuyet} />}
        <div>{phai}</div>
      </div>
      {children}
    </section>
  );
}

function CacBuoc({ id, kh, daDuyet }: { id: string; kh: KeHoach | null; daDuyet?: boolean }) {
  const { pathname, search } = useLocation(), { data } = useDanhSach();
  const nay = pathname.split("/")[3], i0 = BUOC.findIndex(([d]) => d === nay);
  const duyet = daDuyet ?? data?.khach.find((k) => k.sme_id === id)?.tinh_trang === "da_duyet";
  const hua = !!kh?.loi_hua_da_xac_nhan?.length, canGian = kh?.khuyen_nghi.hanh_dong === "gian_no";
  const xong = [i0 > 0 || duyet, hua, duyet];
  useEffect(() => { if (kh && nay) ghiDoDang(id, nay, search); }, [id, kh, nay, search]);
  return (
    <nav className="buoc3" aria-label="Các bước của hồ sơ"><ol>
      {BUOC.map(([d, n], i) => {
        const phu = i === 1 && kh && !hua && !canGian ? "Không bắt buộc" : "";
        const trong = <><i className="td">{xong[i] && i !== i0 ? <Icon n="duyet" /> : i + 1}</i><span>{n}{phu && <small>{phu}</small>}</span>{xong[i] && <span className="sr-only">, đã xong</span>}</>;
        return <li key={d} className={xong[i] ? "xong" : ""}>{kh ? <Link to={`/ho-so/${id}/${d}${search}`} aria-current={i === i0 ? "step" : undefined} viewTransition>{trong}</Link> : <span aria-disabled="true">{trong}</span>}</li>;
      })}
    </ol></nav>
  );
}

/** Khách kế tiếp chưa duyệt, cùng thứ tự với màn Hôm nay. Luôn mở từ bước đầu; chưa đồng ý thì mở thẻ ở Hôm nay. */
export function useKhachTiep() {
  const { id } = useParams(), { data } = useDanhSach();
  const ds = sapKhach(data), i = ds.findIndex((k) => k.sme_id === id);
  const sau = [...ds.slice(i + 1), ...ds.slice(0, Math.max(0, i))].find((k) => k.tinh_trang !== "da_duyet");
  return sau && { ma: sau.sme_id, toi: sau.dong_y === false ? `/?khach=${sau.sme_id}` : `/ho-so/${sau.sme_id}/ke-hoach` };
}
export function KhachTiep() {
  const sau = useKhachTiep();
  return sau ? <Link className="tron" viewTransition to={sau.toi} onPointerEnter={() => void sanKeHoach(sau.toi)} onFocus={() => void sanKeHoach(sau.toi)}><span>Khách tiếp<span className="dai"> theo</span></span><Icon n="toi" /></Link> : null;
}
