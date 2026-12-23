import { useRef } from "react";
import { Icon } from "../../../components/Icon";
import { CAU_KHACH } from "../hop-dong";
import { useCanh } from "./chuyen-dong";
import { Khung, TieuDe } from "./Khung";

/** Nhìn từ trên xuống: mỗi hàng là một khách, khoảng hở của cầu là số ngày thiếu tiền. Vị trí thẻ do Landing đặt theo máy quay. */
export function MoiSang() {
  const r = useRef<HTMLElement>(null);
  useCanh(r, {
    giua(tl, canh) {
      // Từng thẻ một lệnh riêng: gộp bằng stagger thì chỉ thẻ đầu được giấu sẵn, các thẻ sau hiện rồi giật lùi
      const san = { immediateRender: true };
      canh.querySelectorAll(".l-the-k").forEach((e, i) => tl.fromTo(e, { xPercent: -104 }, { xPercent: 0, duration: 0.3, ease: "power2.out", ...san }, 0.22 + i * 0.09));
      canh.querySelectorAll(".l-ho b").forEach((e, i) => tl.fromTo(e, { scale: 0 }, { scale: 1, duration: 0.16, ease: "back.out(1.8)", ...san }, 0.4 + i * 0.1));
    },
  });
  return (
    <Khung id="moi-sang" nen="sang" r={r}>
      <div className="l-cot" data-roi="trai">
        <TieuDe id="moi-sang">Mỗi sáng, biết gọi khách nào trước</TieuDe>
      </div>
      <ol className="l-khach" data-roi="trai">
        {CAU_KHACH.map((k, i) => (
          <li key={k.ten} style={{ "--i": i } as React.CSSProperties}>
            <div className="l-ga" data-diem={`0,0,${k.z}`}><div className="l-the-k" data-gap={k.con < 12 || undefined}><i className="l-xu">{i + 1}</i><b>{k.ten}</b><span>{k.thieu.toLocaleString("vi-VN")} triệu</span><em>Đến hạn sau {k.con} ngày<i className="sr-only">, thiếu {k.ho} ngày</i></em></div></div>
          </li>
        ))}
        <li style={{ "--i": 3 } as React.CSSProperties}>
          <div className="l-ga" data-diem="0,0,0"><div className="l-the-k" data-xong><i className="l-xu"><Icon n="duyet" /></i><b>Bao bì</b><span>Trả ngày 30/12</span><em>Đã có phương án</em></div></div>
        </li>
      </ol>
      {/* Nhãn trên cầu để riêng: nó đứng theo cây cầu, không trượt ra cùng bảng khách */}
      <ul className="l-khach" aria-hidden="true">{CAU_KHACH.map((k) => <li key={k.ten}><div className="l-ho" data-diem={`0,0,${k.z}`}><b>Thiếu {k.ho} ngày</b></div></li>)}</ul>
    </Khung>
  );
}
