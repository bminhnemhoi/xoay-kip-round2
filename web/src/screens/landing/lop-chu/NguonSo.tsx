import { useRef, type ReactNode } from "react";
import { Icon } from "../../../components/Icon";
import { VI_DU } from "../hop-dong";
import { useCanh } from "./chuyen-dong";
import { Khung, TieuDe } from "./Khung";

const { phi, tinh } = VI_DU.cach[0]!;
const [goc, tyLe] = tinh.split(" × ") as [string, string];

/** Mỗi vế của phép tính đứng ngay trên nguồn của nó, nối bằng một đường thẳng. */
export function NguonSo() {
  const r = useRef<HTMLElement>(null);
  useCanh(r, {
    giua(tl) {
      ["l-goc", "l-tyle"].forEach((v, i) => {
        const luc = 0.06 + i * 0.26;
        tl.fromTo(`.${v} .l-noi`, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.34, ease: "power1.inOut" }, luc)
          .fromTo(`.${v} .l-nguon`, { clipPath: "inset(0% 0% 110% 0%)" }, { clipPath: "inset(0% -10% -20% 0%)", duration: 0.22, ease: "power2.out" }, luc + 0.32);
      });
    },
  });
  const ve = (lop: string, dau: string, so: string, nguon: ReactNode) => (
    <div className={lop}>
      <b className="l-sl"><i>{dau}</i> {so}</b>
      <svg aria-hidden="true"><line className="l-noi" x1="50%" y1="0" x2="50%" y2="100%" pathLength={1} /></svg>
      <div className="l-nguon">{nguon}</div>
    </div>
  );
  return (
    <Khung id="nguon-so" nen="sang" r={r}>
      <div className="l-cot l-toi" data-roi="trai"><TieuDe id="nguon-so">Bấm vào số nào cũng thấy cách tính</TieuDe></div>
      <div className="l-cot l-phai" data-roi="phai"><div className="l-phep">
        <b className="l-sl">{phi}</b>{" "}
        {ve("l-goc", "=", goc, <><b>Hóa đơn phải trả</b><p><span>Giấy cuộn</span><span>{goc}</span></p><p><span>Hạn trả</span><span>{VI_DU.ngayTra}/12</span></p></>)}{" "}
        {ve("l-tyle", "×", tyLe, <><b>Tin nhắn nhà cung cấp</b><q>…tính thêm <mark>{tyLe}</mark> trên đơn này nhé.</q><small><Icon n="duyet" />Đã xác nhận</small></>)}
      </div></div>
    </Khung>
  );
}
