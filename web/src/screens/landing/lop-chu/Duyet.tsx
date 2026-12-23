import { useRef } from "react";
import { XuNho } from "../../../components/chung";
import { VI_DU } from "../hop-dong";
import { useCanh } from "./chuyen-dong";
import { Khung, TieuDe } from "./Khung";

const { phaiTra, ngayTra, ngayThu, cach } = VI_DU, { phi, ngay } = cach[0]!;

export function Duyet() {
  const r = useRef<HTMLElement>(null);
  useCanh(r, {
    vao(tl) {
      tl.fromTo(".l-phieu", { rotation: -16, xPercent: -30, yPercent: 18 }, { rotation: -4, xPercent: 0, yPercent: 0, duration: 0.8, ease: "power2.out" }, 0.2);
    },
    giua(tl) {
      tl.fromTo(".l-ky path", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.22, ease: "power1.inOut" }, 0.03);
      // Dấu chạm giấy đúng mốc 0,45; phiếu lún xuống rồi về chỗ.
      tl.fromTo(".l-con-dau", { scale: 2.4, rotation: 12 }, { scale: 1, rotation: -9, duration: 0.18, ease: "power3.in" }, 0.27)
        .fromTo(".l-con-dau", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.03 }, 0.27)
        .to(".l-phieu", { y: 10, rotation: -5.2, duration: 0.04, ease: "power2.out" }, 0.45)
        .to(".l-phieu", { y: 0, rotation: -4, duration: 0.1, ease: "power1.inOut" }, 0.49)
        .fromTo(".l-gui", { xPercent: -72, yPercent: -10, rotation: -4 }, { xPercent: 0, yPercent: 0, rotation: 5, duration: 0.34, ease: "power2.inOut" }, 0.56);
    },
  });
  return (
    <Khung id="duyet" nen="toi" r={r}>
      <div className="l-cot l-phai l-toi" data-roi="phai">
      <TieuDe id="duyet">Bạn duyệt rồi mới gửi khách</TieuDe>
      <p className="l-ta">Kế hoạch thay đổi thì phải duyệt lại. Cho vay hay không vẫn do bộ phận thẩm định của ngân hàng quyết định.</p>
      </div>
      <div className="l-giay" data-roi="xa">
        <div className="l-gui"><small>Tờ gửi khách</small><b>Trả nhà cung cấp</b><b className="l-sl">{ngayThu}/12</b><span>{phaiTra.toLocaleString("vi-VN")} triệu, phí {phi}</span></div>
        <div className="l-phieu">
          <i className="l-kep" aria-hidden="true" />
          <p className="l-dau-to"><XuNho />Phiếu đề xuất</p>
          <p className="l-y"><span>Xin giãn {ngayThu - ngayTra} ngày,</span> <span>phí {phi}</span></p>
          <p className="l-muoi" aria-hidden="true"><span>{ngayTra}/12</span>{Array.from({ length: ngayThu - ngayTra }, (_, i) => <i key={i} />)}<span>{ngayThu}/12</span></p>
          <dl><div><dt>Hóa đơn phải trả</dt><dd>{phaiTra.toLocaleString("vi-VN")} triệu</dd></div><div><dt>Hạn cũ</dt><dd>{ngayTra}/12</dd></div><div><dt>Hạn mới</dt><dd>{ngay.replace(/\D*(?=\d+\/)/, "")}</dd></div></dl>
          <div className="l-ky"><span>Người duyệt</span><svg viewBox="0 0 200 60" aria-hidden="true"><path pathLength={1} d="M6 42C18 8 34 4 32 24S14 58 24 50 46 20 52 28 44 48 56 42 72 22 76 32 72 46 84 40 98 12 104 10 92 50 104 44 122 24 128 32 124 46 136 40 160 26 194 30" /></svg></div>
          <strong className="l-con-dau">Được gửi khách</strong>
        </div>
      </div>
    </Khung>
  );
}
