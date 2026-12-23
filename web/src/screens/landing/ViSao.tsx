import { useRef } from "react";
import { VI_DU } from "./hop-dong";
import { useCanh } from "./lop-chu/chuyen-dong";
import { TieuDe } from "./lop-chu/Khung";

const { phaiTra, thuVe, ngayTra, ngayThu } = VI_DU, trieu = (n: number) => `${n.toLocaleString("vi-VN")} triệu`;

/** Cảnh 2: hai mố đặc đỡ hai đầu cầu, mỗi mố một mốc ngày. Khoảng nước ở giữa là số ngày thiếu tiền. Mép mố do Landing đặt theo máy quay. */
export function ViSao() {
  const r = useRef<HTMLElement>(null);
  useCanh(r, {
    giua(tl) {
      const len = { yPercent: 0, duration: 0.26, ease: "power2.out", immediateRender: true };
      tl.fromTo(".l-trai-m", { yPercent: 104 }, { ...len }, 0).fromTo(".l-phai-m", { yPercent: 104 }, { ...len }, 0.1)
        .fromTo(".l-khoang i", { scaleX: 0 }, { scaleX: 1, duration: 0.2, ease: "power2.inOut" }, 0.36)
        .fromTo(".l-khoang b", { scale: 0 }, { scale: 1, duration: 0.16, ease: "back.out(1.7)" }, 0.48);
    },
    ra(tl) {
      tl.to(".l-dinh", { y: () => innerHeight, duration: 1 }, 0)
        .to(".l-trai-m", { xPercent: -104, duration: 0.45, ease: "power1.in" }, 0).to(".l-phai-m", { xPercent: 104, duration: 0.45, ease: "power1.in" }, 0)
        .to(".l-khoang", { scale: 0, duration: 0.2, ease: "power1.in" }, 0).to(".l-td", { yPercent: -420, duration: 0.4, ease: "power1.in" }, 0);
    },
  });
  return (
    <section id="vi-sao" ref={r} className="l-canh l-vi" aria-labelledby="l-td-vi-sao" data-nen="sang">
      <div className="l-dinh">
        <TieuDe id="vi-sao"><span>Tiền ra trước,</span> <span>tiền vào sau</span></TieuDe>
        <div className="l-mo-cau l-trai-m"><b className="l-sl">{ngayTra}</b><p><strong>Tiền ra</strong> Trả nhà cung cấp {trieu(phaiTra)}</p></div>
        <p className="l-khoang"><i aria-hidden="true" /><b>{ngayThu - ngayTra} ngày thiếu tiền</b></p>
        <div className="l-mo-cau l-phai-m"><b className="l-sl">{ngayThu}</b><p><strong>Tiền vào</strong> Khách trả {trieu(thuVe)}</p></div>
      </div>
    </section>
  );
}
