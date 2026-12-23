import { useRef, type ReactNode } from "react";
import { useCanh } from "./chuyen-dong";
import { Khung, TieuDe } from "./Khung";
import { TEN_APP } from "./ten-app";

export function Ket({ dungThu }: { dungThu: ReactNode }) {
  const r = useRef<HTMLElement>(null);
  useCanh(r, {
    vao(tl) { tl.fromTo(".l-td span:last-child", { xPercent: 14 }, { xPercent: 0, duration: 0.7, ease: "power2.out" }, 0.3); },
  });
  return (
    <Khung id="ket" nen="sang" r={r}>
      <TieuDe id="ket"><span>Xử lý trước</span> <span>khi tới hạn</span></TieuDe>
      <div className="l-moi"><p>Có sẵn khách mẫu, không cần tài khoản.</p>{dungThu}</div>
      <footer className="l-chan"><b>{TEN_APP}</b><span>Đội Fprinciples, Hack4Biz 2026</span><span>Số liệu trong trang là ví dụ minh họa</span></footer>
    </Khung>
  );
}
