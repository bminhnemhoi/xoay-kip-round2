import { useEffect, useRef, useState } from "react";
import { DongMuc, tt } from "../../components/chung";
import { Icon } from "../../components/Icon";
import { MAU, no } from "../../lib/hat";

type Quyet = "nhan" | "gia" | "hoi";
interface Tin { ai: string; doan: (string | [string])[]; so: [string, string][]; /** Vị trí trên thước, trần ở giữa. */ x: number | null; ket: string; nen: Quyet }
/** Ba kiểu trả lời hay gặp, viết để minh họa. */
const TIN: Tin[] = [
  { ai: "Xưởng bao bì", doan: ["Cho em chậm ", ["30 ngày"], ", ", ["không tính thêm"], " đâu."], so: [["Giãn", "30 ngày"], ["Phụ phí", "0%"]], x: 4, ket: "Dưới giá trần", nen: "nhan" },
  { ai: "Nhà máy hạt nhựa", doan: ["Chậm ", ["30 ngày"], " được, mà phải cộng ", ["2%"], " giá trị hóa đơn."], so: [["Giãn", "30 ngày"], ["Phụ phí", "2%"]], x: 80, ket: "Vượt giá trần", nen: "gia" },
  { ai: "Đại lý vật tư", doan: [["Chắc được"], " á em, cuối tuần anh báo lại."], so: [["Độ chắc", "Chưa chắc"]], x: null, ket: "Chưa có số ngày để so", nen: "hoi" },
];
const QUYET: Record<Quyet, [string, string]> = {
  nhan: ["Nhận", "Đã ghi vào nhật ký. Kế hoạch tính lại theo hạn mới."],
  gia: ["Trả giá", "Web soạn tin xin mức thấp hơn. Giá trần không lộ trong tin."],
  hoi: ["Hỏi lại", "Lời hứa chưa chắc thì chưa vào kế hoạch. Hồ sơ vay vẫn làm song song."],
};

/** AI đọc tin, code so với giá trần, RM quyết. Bấm một tin để xem cả ba việc. */
export function DocTin() {
  const [i, dat] = useState(1), [q, datQ] = useState<Quyet | "">(""), [thay, datThay] = useState(false), r = useRef<HTMLDivElement>(null), t = TIN[i]!;
  // Chờ cuộn tới nơi mới chạy, không thì người xem lỡ mất.
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => { if (e!.isIntersecting) { datThay(true); o.disconnect(); } }, { threshold: 0.35 });
    o.observe(r.current!);
    return () => o.disconnect();
  }, []);
  return (
    <section className="g-doc" id="ai" tabIndex={-1}>
      <header><h2 className="td">AI đọc tin, code tính số, RM quyết</h2><p>Nhà cung cấp trả lời mỗi người một kiểu. Bấm một tin để xem web xử lý.</p></header>
      <div className="g-hai" ref={r}>
        <div className="g-tin" role="group" aria-label="Tin trả lời mẫu">{TIN.map((x, j) => <button type="button" key={x.ai} aria-pressed={i === j} onClick={() => { dat(j); datQ(""); datThay(true); }}><small>{x.ai}</small><span>{x.doan.map((d) => typeof d === "string" ? d : d[0]).join("")}</span></button>)}</div>
        <div className={`g-doc1${thay ? " chay" : ""}`} key={`${i}${thay}`}><DongMuc />
          <blockquote><span>{t.doan.map((d, j) => typeof d === "string" ? d : <mark key={j} style={tt(t.doan.slice(0, j).filter((x) => typeof x !== "string").length)}>{d[0]}</mark>)}</span></blockquote>
          <ol>
            <li style={tt(0)}><h3>AI đọc</h3><dl>{t.so.map(([n, v], j) => <div key={n} style={tt(j)}><dt>{n}</dt><dd className="td">{v}</dd></div>)}</dl></li>
            <li style={tt(1)}><h3>Code so</h3><div className={`g-thuoc${t.x === null ? " chua" : ""}`}><i /><i /><em>Giá trần</em>{t.x !== null && <b className={`td${t.x > 50 ? " vuot" : ""}`} style={{ left: `${t.x}%` }}>{t.so[1]![1]}</b>}<strong className={`k-${t.nen}`}>{t.ket}</strong></div></li>
            <li style={tt(2)}><h3>RM quyết</h3><div className="g-quyet"><div>{(Object.keys(QUYET) as Quyet[]).map((k) => <button type="button" key={k} aria-pressed={q === k} className={`nut${t.nen === k ? " nen" : ""}`} onClick={(e) => { datQ(k); const b = e.currentTarget.getBoundingClientRect(); no(b.left + b.width / 2, b.top, MAU.nut, 12, 0.7); }}>{q === k && <Icon n="duyet" />}{QUYET[k][0]}{t.nen === k && !q && <small>Gợi ý</small>}</button>)}</div>
              <p role="status" key={q}>{q ? QUYET[q][1] : "RM chọn khác gợi ý cũng được."}</p></div></li>
          </ol>
        </div>
      </div>
    </section>
  );
}
