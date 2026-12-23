import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { ApiError } from "../api/client";
import { ngay } from "../lib/dinh-dang";
import { Icon } from "./Icon";

export const tt = (i: number) => ({ "--i": i }) as CSSProperties;

/** Số trượt lên như bảng giờ tàu, chỉ khi vừa đổi. Luôn là số thật, không chạy qua số sai. */
export function Chay({ v, f = String }: { v: number; f?: (n: number) => string }) {
  const [s, dat] = useState({ v, doi: false });
  if (s.v !== v) dat({ v, doi: true });
  return <span className={`lat${s.doi ? " doi" : ""}`}><span key={v}>{f(v)}</span></span>;
}

// Đường đồng mức cho nền, tính một lần.
const vong = (cx: number, cy: number, n: number, b: number, p: number) => Array.from({ length: n }, (_, k) => {
  const R = b * (k + 1);
  return Array.from({ length: 73 }, (_, i) => {
    const a = (i / 72) * 6.28318, r = R * (1 + 0.16 * Math.sin(2 * a + p + k * 0.05) + 0.1 * Math.sin(3 * a + p * 2) + 0.05 * Math.sin(5 * a + k * 0.2));
    return `${i ? "L" : "M"}${(cx + r * 1.5 * Math.cos(a)).toFixed(0)} ${(cy + r * Math.sin(a)).toFixed(0)}`;
  }).join("") + "Z";
}).join("");
const DUONG = vong(1180, 170, 15, 30, 1) + vong(330, 520, 12, 32, 4);
export const DongMuc = () => <svg className="dongmuc" viewBox="0 0 1600 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d={DUONG} vectorEffect="non-scaling-stroke" /></svg>;

/** Đồng xu có dấu tích, cùng hình với biểu tượng trên tab. */
export const XuNho = () => <svg className="g-xunho" viewBox="29 28 50 55" aria-hidden="true"><circle cx="54" cy="58" r="25" fill="#2c7451" /><circle cx="54" cy="53" r="25" fill="#a5edc3" /><circle cx="54" cy="53" r="20.5" fill="#8be0ae" /><path d="M44 53.5l7.5 7.5 13-14.5" fill="none" stroke="#08251a" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** Vùng cuộn duy nhất của màn: ẩn thanh cuộn, mờ mép nào còn nội dung. */
export function Cuon({ children, className = "", nhan }: { children: ReactNode; className?: string; nhan: string }) {
  const r = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const e = r.current!;
    const xem = () => { e.classList.toggle("con", e.scrollHeight - e.clientHeight - e.scrollTop > 4); e.classList.toggle("qua", e.scrollTop > 4); };
    const o = new ResizeObserver(xem);
    o.observe(e);
    for (const c of e.children) o.observe(c);
    e.addEventListener("scroll", xem, { passive: true });
    return () => { o.disconnect(); e.removeEventListener("scroll", xem); };
  }, []);
  return <div ref={r} className={`cuon ${className}`} tabIndex={0} role="region" aria-label={nhan}><div>{children}</div></div>;
}

/** Các mốc ngày của một phương án, theo thứ tự thời gian. */
export const Moc = ({ m }: { m: [iso: string, viec: string][] }) => <ol className="mocs">{[...m].sort((a, b) => a[0].localeCompare(b[0])).map(([d, v]) => <li key={v}><time className="td" dateTime={d}>{ngay(d)}</time><span>{v}</span></li>)}</ol>;

export function Hop({ mo, tieuDe, onDong, children, rong, tu, dau }: { /** Hàng dưới tiêu đề, đứng yên khi nội dung cuộn. */ dau?: ReactNode; /** Điểm vừa bấm: hộp nở ra từ đó. */ tu?: [number, number] | null; mo: boolean; tieuDe: string; onDong: () => void; children: ReactNode; rong?: boolean }) {
  const r = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (mo && !r.current?.open) r.current?.showModal();
    if (!mo && r.current?.open) r.current.close();
  }, [mo]);
  return (
    <dialog ref={r} className={`${rong ? "rong" : ""}${tu ? " no1" : ""}`} style={tu ? { "--ox": `${tu[0] - innerWidth / 2}px`, "--oy": `${tu[1] - innerHeight / 2}px` } as CSSProperties : undefined} aria-label={tieuDe} onClose={onDong} onClick={(e) => { if (e.target === r.current) onDong(); }}>
      {mo && <div className="hop"><header><h2 className="td">{tieuDe}</h2><button type="button" className="x" aria-label="Đóng" onClick={onDong}><Icon n="dong" /></button></header>{dau}<div className="than">{children}</div></div>}
    </dialog>
  );
}

/** Tiền sắp về để trả nợ: mỗi hóa đơn một dòng, số thẳng cột. */
export const BangNguon = ({ dong }: { dong: [string, string, string][] }) => (
  <table className="nguonve"><tbody>{dong.map(([ma, ve, tien]) => <tr key={ma}><th scope="row">{ma}</th><td>{ve}</td><td>{tien}</td></tr>)}</tbody></table>
);

export const Vong = ({ d, gap }: { d: number; gap?: boolean }) => (
  <span className={`vong td${gap ? " gap" : ""}`} style={{ "--d": Math.max(0, Math.min(14, d)) } as CSSProperties}><span className="sr-only">Còn {d} ngày</span><span aria-hidden="true">{d}<small>ngày</small></span></span>
);

export const DangTai = ({ chu }: { chu: string }) => (
  <div className="o khungxam" aria-busy="true"><span role="status" className="sr-only">{chu}</span><i className="xam" /><i className="xam lon" /><i className="xam" /><i className="xam" /></div>
);

export const BaoLoi = ({ loi, thuLai, children }: { loi: ApiError; thuLai?: () => void; children?: ReactNode }) => (
  <div className="o baoloi" role="alert">
    <h1 className="td">{loi.ma === "khong_thay_ho_so" ? "Không có hồ sơ này" : "Chưa tải được"}</h1>
    <p>{loi.thong_bao}</p>
    <div className="nhomnut">{children}{thuLai && <button type="button" className="nut chinh" onClick={thuLai}>Thử lại</button>}</div>
  </div>
);
