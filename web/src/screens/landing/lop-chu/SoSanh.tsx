import { useRef } from "react";
import { VI_DU } from "../hop-dong";
import { useCanh } from "./chuyen-dong";
import { Khung, TieuDe } from "./Khung";

const CACH = VI_DU.cach.map((c) => ({ ...c, so: parseFloat(c.phi.replace(",", ".")) }));
const DAT_NHAT = Math.max(...CACH.map((c) => c.so));

/** Bốn cách là bốn nhịp mặt cầu nối liền, cuộn thì cả dải trượt ngang. Màu nhịp trùng màu đốt cầu 3D. */
export function SoSanh() {
  const r = useRef<HTMLElement>(null);
  useCanh(r, {
    vao(tl) {
      tl.fromTo(".l-thuoc i", { scaleX: 0 }, { scaleX: 1, duration: 0.4, ease: "power2.out", stagger: 0.05 }, 0.4);
    },
    giua(tl) {
      const DAI = 0.16;
      CACH.slice(1).forEach((_, i) => {
        const luc = (i + 1) / CACH.length - DAI / 2, chung = { duration: DAI, ease: "power2.inOut" };
        tl.to(".l-dai", { xPercent: (-100 * (i + 1)) / CACH.length, ...chung }, luc)
          .to(".l-dang", { yPercent: 100 * (i + 1), ...chung }, luc)
          // Tên cách mới vào chậm hơn nhịp của nó một chút, nên thấy lớp trước lớp sau.
          .fromTo(`.l-dai li:nth-child(${i + 2}) h3`, { xPercent: 22 }, { xPercent: 0, ...chung }, luc);
      });
    },
  });
  return (
    <Khung id="so-sanh" nen="sang" r={r}>
      <div className="l-cot">
      <TieuDe id="so-sanh">Bốn cách <span className="l-lien">xử lý,</span> <span className="l-lien">cách nào</span> rẻ mà kịp hạn?</TieuDe>
      <div className="l-thuoc" aria-hidden="true">
        <p>Chi phí, triệu đồng</p>
        <div><b className="l-dang" />{CACH.map((c, i) => <div key={c.ten} data-c={i}><span>{c.ten}</span><u><i style={{ width: `${(c.so / DAT_NHAT) * 100}%` }} /></u><b>{c.so.toLocaleString("vi-VN")}</b></div>)}</div>
      </div>
      </div>
      <div className="l-nhip" data-roi="xuong"><ol className="l-dai">{CACH.map((c, i) => (
        <li key={c.ten} data-c={i}>
          <h3>{c.ten}</h3>
          <p className="l-gia"><b className="l-sl">{c.phi}</b>{i === 0 && <span>Chi phí thấp nhất mà vẫn kịp hạn</span>}</p>
          <p className="l-khi">{c.ngay}</p>
          <p className="l-tinh">{c.tinh}</p>
        </li>
      ))}</ol></div>
    </Khung>
  );
}
