import { useState } from "react";
import { tt } from "../../components/chung";
import { Icon } from "../../components/Icon";
import { nay } from "../../lib/hat";

/** Số minh họa, cộng trừ khớp nhau: 2.060 - 820 = 1.240 triệu. */
interface Khuc { ten: string; so: number; giay: string; dong: [string, string][] }
const CO: Khuc[] = [
  { ten: "Số dư", so: 310, giay: "Sao kê tài khoản", dong: [["Số dư đầu kỳ", "310 triệu"]] },
  { ten: "Sắp thu", so: 510, giay: "Hóa đơn phải thu", dong: [["Cửa hàng A", "290 triệu"], ["Cửa hàng B", "220 triệu"]] },
];
const CHI: Khuc[] = [
  { ten: "Tiền hàng", so: 1400, giay: "Hóa đơn nhà cung cấp", dong: [["Hạt nhựa, 20 tấn", "1.400 triệu"], ["Hạn trả", "17 ngày nữa"]] },
  { ten: "Lương", so: 480, giay: "Lịch chi hằng tháng", dong: [["Lương tháng 12", "480 triệu"]] },
  { ten: "Xưởng", so: 180, giay: "Lịch chi hằng tháng", dong: [["Thuê xưởng", "120 triệu"], ["Tiền điện", "60 triệu"]] },
];
const TONG = 2060, f = (n: number) => n.toLocaleString("vi-VN");

/** Bấm số thiếu thì nó tách thành hai thanh, bấm một khúc thì ra tờ giấy gốc. */
export function TachSo() {
  const [mo, datMo] = useState(false), [k, datK] = useState<Khuc | null>(null);
  const thanh = (ten: string, ds: Khuc[], cl: string) => (
    <div className={`g-thanh2 ${cl}`}><span>{ten}<b className="td">{f(ds.reduce((a, x) => a + x.so, 0))}</b></span>
      <div>{ds.map((x, j) => <button type="button" key={x.ten} style={{ ...tt(j), width: `${(x.so / TONG) * 100}%` }} aria-pressed={k === x} aria-label={`${x.ten} ${f(x.so)} triệu, xem giấy gốc`} onClick={(e) => { nay(e.currentTarget, 0.5); datK(k === x ? null : x); }}><span>{x.ten}</span><b>{f(x.so)}</b></button>)}</div></div>
  );
  return (
    <section className="g-tach" id="nguon-so" tabIndex={-1}>
      <div>
        <h2 className="td">Bấm vào số nào cũng ra nguồn</h2>
        <p>Trong web, con số nào ở phần khuyến nghị cũng mở được công thức và dòng dữ liệu gốc. Thử với số này.</p>
        <button type="button" className={`g-so${mo ? " mo1" : ""}`} aria-expanded={mo} onClick={() => { datMo(!mo); datK(null); }}><small>Dự báo thiếu</small><b className="td">1.240</b><span>triệu</span></button>
      </div>
      <div className={`g-ra${mo ? " mo1" : ""}`}>
        <button type="button" className="g-thieu" tabIndex={mo ? -1 : 0} onClick={() => { datMo(!mo); datK(null); }}><span className="td">{mo ? "Thiếu 1.240" : "Bấm để tách con số"}</span></button>
        <div className="g-nguon" inert={!mo}>{thanh("Có", CO, "co")}{thanh("Phải chi", CHI, "chi")}</div>
        <div className="g-giay" inert={!mo} key={k?.ten ?? ""}>{k ? <article><header className="td"><Icon n="giay" />{k.giay}</header><dl>{k.dong.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></article> : <p>2.060 trừ 820 còn thiếu 1.240 triệu. Bấm một khúc để xem giấy gốc.</p>}</div>
      </div>
    </section>
  );
}
