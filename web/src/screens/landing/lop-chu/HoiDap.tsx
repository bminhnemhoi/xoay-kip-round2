import { useLayoutEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Icon } from "../../../components/Icon";
import { TieuDe } from "./Khung";

const HOI = [
  ["Xoay Kịp dùng để làm gì?", "Giúp nhân viên quan hệ khách hàng (RM) biết sớm doanh nghiệp nào sắp thiếu tiền, so sánh các cách xử lý và chuẩn bị hồ sơ trước hạn trả."],
  ["AI làm phần nào?", "AI chỉ đọc tin nhắn của nhà cung cấp để lấy số ngày giãn và mức phí. Số tiền, lãi và ngày đến hạn do chương trình tính theo công thức cố định."],
  ["Các gói vay được xếp hạng thế nào?", "Theo bốn tiêu chí: bù được bao nhiêu phần thiếu, tốn bao nhiêu, tiền có về kịp hạn không và kỳ hạn có hợp không. Ngân hàng nào cũng chấm theo cùng một công thức."],
  ["Khi nào thì khuyên không vay?", "Khi hồ sơ có từ hai trong năm cảnh báo rủi ro, ví dụ kinh doanh đang lỗ hoặc có nợ quá hạn. Xoay Kịp nêu rõ từng cảnh báo và việc nên làm thay vì vay thêm."],
  ["Ai là người quyết định?", "Bạn chọn và duyệt kế hoạch, ngân hàng thẩm định khoản vay. Xoay Kịp không tự gửi tin cho khách hay nhà cung cấp."],
  ["Dữ liệu trong bản dùng thử có thật không?", "Không. Hồ sơ khách là dữ liệu giả lập. Tra cứu CIC và kết nối ngân hàng cũng là mô phỏng."],
] as const;

export function HoiDap() {
  const r = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(".l-tam", { rotation: 6 }, { rotation: 0, ease: "power1.out", scrollTrigger: { trigger: r.current, start: "top bottom", end: "top 12%", scrub: true } });
      });
    }, r);
    return () => ctx.revert();
  }, []);
  return (
    <section id="hoi-dap" ref={r} className="l-hoi-dap" data-nen="toi" aria-labelledby="l-td-hoi-dap">
      <div className="l-tam">
        <TieuDe id="hoi-dap">Câu hỏi thường gặp</TieuDe>
        {/* Mở một mục làm trang dài ra, các mốc cuộn phía dưới phải đo lại. */}
        <div>{HOI.map(([h, d], i) => <details key={h} name="l-hoi" open={i === 0} onToggle={() => ScrollTrigger.refresh()}><summary>{h}<Icon n="cong" /></summary><p>{d}</p></details>)}</div>
      </div>
    </section>
  );
}
