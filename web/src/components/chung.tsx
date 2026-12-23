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

/** Logo cây cầu: hai trụ, dây võng, mũi tên lấp khoảng hở. Màu trụ và dây đổi theo nền qua --tru, --day (trang-dau.css). */
export const Logo = () => <svg className="logo" viewBox="2 3 96 94" aria-hidden="true"><path fill="var(--tru)" fillRule="evenodd" d="M17.42 79.95L17.42 93.12L17.29 93.77L17.04 94.19L16.53 94.60L15.74 94.80L5.68 94.80L5.04 94.67L4.61 94.42L4.20 93.92L4.00 93.12L4.00 6.88L4.13 6.23L4.38 5.81L4.89 5.40L5.35 5.23L15.90 5.21L16.53 5.40L16.93 5.69L17.38 6.55L17.42 59.82L33.44 59.82L34.05 59.94L34.69 60.37L42.27 68.76L42.69 69.64L42.61 70.45L42.27 71.01L34.69 79.40L34.05 79.83L33.44 79.95ZM72.78 79.94L72.00 79.65L71.45 79.03L71.27 78.21L71.50 77.42L78.27 69.89L71.60 62.50L71.27 61.56L71.45 60.74L72.00 60.12L72.78 59.83L82.58 59.82L82.66 6.39L83.20 5.58L84.10 5.21L94.81 5.27L95.62 5.81L95.87 6.23L96.00 6.88L96.00 93.12L95.72 94.06L95.11 94.60L94.32 94.80L84.26 94.80L83.33 94.52L82.78 93.92L82.59 93.29L82.58 79.95ZM90.56 79.18L90.73 78.99L90.73 60.76L90.56 60.59L88.03 60.59L87.85 60.78L87.86 79.01L88.03 79.18Z" /><path fill="#e9a92f" fillRule="evenodd" d="M90.54 78.99L90.54 60.78L88.05 60.78L88.05 78.99Z" /><path fill="#e8694d" fillRule="evenodd" d="M56.23 78.51L68.83 78.51L77.94 69.89L68.83 61.26L56.23 61.26L65.33 69.89Z" /><path fill="var(--day)" fillRule="evenodd" d="M18.28 11.56L18.43 11.07L18.90 10.73L19.49 10.77L19.87 11.10L23.93 21.23L23.93 56.56L23.68 57.17L23.16 57.42L18.97 57.41L18.53 57.17L18.28 56.65ZM81.72 56.56L81.47 57.17L80.86 57.43L76.76 57.41L76.26 57.11L76.07 56.56L76.07 21.23L80.09 11.17L80.36 10.85L80.84 10.69L81.46 10.94L81.72 11.56ZM25.85 29.16L26.00 28.67L26.39 28.36L26.98 28.34L27.39 28.63L31.49 36.15L31.50 56.56L31.31 57.11L30.81 57.41L26.63 57.42L26.10 57.17L25.87 56.73ZM74.15 56.56L73.90 57.17L73.29 57.43L69.19 57.41L68.69 57.11L68.50 56.56L68.51 36.15L72.56 28.70L72.87 28.41L73.27 28.30L73.89 28.54L74.15 29.16ZM33.42 41.73L33.53 41.31L33.89 40.96L34.39 40.87L34.79 41.03L39.04 46.03L39.07 56.65L38.88 57.11L38.46 57.39L34.20 57.42L33.74 57.23L33.46 56.81ZM66.58 56.56L66.33 57.17L65.72 57.43L61.62 57.41L61.18 57.17L60.93 56.65L60.96 46.03L65.08 41.14L65.70 40.86L66.32 41.11L66.57 41.64ZM40.99 49.31L41.31 48.64L41.69 48.47L42.12 48.49L46.49 50.83L46.65 51.33L46.65 56.56L46.54 56.97L46.26 57.28L45.78 57.43L41.85 57.43L41.45 57.33L41.14 57.04L40.99 56.56ZM53.35 51.33L53.46 50.90L53.77 50.59L55.72 49.75L57.80 48.52L58.31 48.47L58.75 48.70L59.01 49.31L59.01 56.56L58.76 57.17L58.15 57.43L54.13 57.42L53.61 57.17L53.35 56.56ZM40.36 79.95L39.41 79.65L38.87 79.03L38.69 78.21L38.92 77.42L45.68 69.89L38.92 62.35L38.69 61.56L38.80 60.90L39.16 60.33L39.71 59.96L40.36 59.82L57.64 59.82L58.25 59.94L58.88 60.37L66.47 68.76L66.81 69.32L66.89 70.13L66.58 70.88L58.88 79.40L58.25 79.83L57.64 79.95Z" /></svg>;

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
