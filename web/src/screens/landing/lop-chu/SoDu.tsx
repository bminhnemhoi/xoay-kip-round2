import { useRef } from "react";
import { VI_DU } from "../hop-dong";
import { useCanh } from "./chuyen-dong";
import { Khung, TieuDe } from "./Khung";

const { soDu, ngayTra } = VI_DU;
const CAO = 600, THAP = Math.min(...soDu.map(([, v]) => v));
const x = (ngay: number) => ((ngay - 1) / 30) * 100;
const y = (tien: number) => ((CAO - tien) / (CAO - THAP)) * 100;
const soVN = (n: number) => `${n < 0 ? "−" : ""}${Math.abs(n).toLocaleString("vi-VN")}`;

/** Vùng nằm giữa đường số dư và mốc 0, chỉ lấy phần âm. Chỗ đường cắt mốc 0 được tính đúng theo tỷ lệ. */
const vungAm = soDu.flatMap(([d, v], i) => {
  const [dt, vt] = soDu[i - 1] ?? [d, v];
  const cat: [number, number][] = v * vt < 0 ? [[dt + ((d - dt) * vt) / (vt - v), 0]] : [];
  return v < 0 ? [...cat, [d, v] as [number, number]] : cat;
});
const dayAm = soDu.filter(([, v]) => v === THAP).map(([d]) => d);

export function SoDu() {
  const r = useRef<HTMLElement>(null);
  useCanh(r, {
    giua(tl) {
      const DAI = 0.72, luc = (ngay: number) => ((ngay - 1) / 30) * DAI;
      tl.fromTo(".l-ve", { clipPath: "inset(-20% 100% -20% 0%)" }, { clipPath: "inset(-20% 0% -20% 0%)", duration: DAI }, 0);
      // Đầu bút bám đúng đường: khung của nó to bằng biểu đồ nên phần trăm dịch chuyển chính là tọa độ.
      soDu.slice(1).forEach(([d, v], i) => {
        const [dt, vt] = soDu[i]!;
        tl.fromTo(".l-but", { xPercent: x(dt), yPercent: y(vt) }, { xPercent: x(d), yPercent: y(v), duration: luc(d) - luc(dt), immediateRender: i === 0 }, luc(dt));
      });
      tl.fromTo(".l-han", { opacity: 0 }, { opacity: 1, duration: 0.06 }, luc(ngayTra) - 0.06)
        .fromTo(".l-day b", { yPercent: -110 }, { yPercent: 0, duration: 0.2, ease: "power2.out" }, luc(ngayTra))
        .fromTo(".l-day span", { opacity: 0 }, { opacity: 1, duration: 0.1 }, luc(ngayTra) + 0.16);
    },
  });
  return (
    <Khung id="so-du" nen="sang" r={r}>
      <div className="l-so" data-roi="xuong">
      <div className="l-loi-so">
        <TieuDe id="so-du">Thấy số dư âm trước khi tới hạn</TieuDe>
        <p className="l-ta">Lấy tiền đang có, cộng các khoản sắp thu, trừ các khoản sắp chi, tính từng tuần trong 26 tuần tới.</p>
        <p className="l-day"><span className="l-khe"><b className="l-sl">{soVN(THAP)} triệu</b></span><span>Thấp nhất, từ {dayAm[0]}/12 đến {dayAm.at(-1)}/12</span></p>
      </div>
      <figure className="l-bd" role="img" aria-label={`Số dư dự báo trong tháng 12, từ ngày 1 tới 31. Dương tới ngày ${ngayTra - 1}, xuống ${soVN(THAP)} triệu từ ${dayAm[0]}/12 đến ${dayAm.at(-1)}/12, dương lại từ ngày 30.`}>
        {[CAO, 0, -600, THAP].map((v) => <div key={v} className={`l-vach${v ? "" : " l-khong"}`} style={{ top: `${y(v)}%` }}><span>{soVN(v)}{v === CAO && " triệu"}</span></div>)}
        <div className="l-ve">
          <i className="l-thieu" style={{ clipPath: `polygon(${vungAm.map(([d, v]) => `${x(d)}% ${y(v)}%`).join(",")})` }} />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <polyline stroke="#0e2a1f" points={soDu.map(([d, v]) => `${x(d)},${y(v)}`).join(" ")} vectorEffect="non-scaling-stroke" /></svg>
        </div>
        <div className="l-han" style={{ left: `${x(ngayTra)}%` }}><span>Hạn trả {ngayTra}/12</span></div>
        <div className="l-but"><i /></div>
        {[1, 10, 20, 30].map((d) => <span key={d} className="l-ngay" style={{ left: `${x(d)}%` }}>{d}/12</span>)}
      </figure>
      </div>
    </Khung>
  );
}
