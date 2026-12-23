import { useRef } from "react";
import { Icon } from "../../../components/Icon";
import { useCanh } from "./chuyen-dong";
import { Khung, TieuDe } from "./Khung";

/** Tâm của phần tử so với màn của cảnh. Đo bằng offset nên không dính các phép dịch chuyển đang chạy. */
const tam = (el: HTMLElement, goc: HTMLElement) => {
  let x = el.offsetWidth / 2, y = el.offsetHeight / 2;
  for (let e: HTMLElement | null = el; e && e !== goc; e = e.offsetParent as HTMLElement | null) { x += e.offsetLeft; y += e.offsetTop; }
  return { x, y };
};

const O = [["Được giãn", "10 ngày"], ["Phí", "1%"]] as const;

export function DocTinNhan() {
  const r = useRef<HTMLElement>(null);
  useCanh(r, {
    vao(tl) {
      tl.fromTo(".l-tin", { rotation: -5, yPercent: 24 }, { rotation: 0, yPercent: 0, duration: 0.7, ease: "power2.out" }, 0.3);
    },
    giua(tl, canh) {
      const man = canh.querySelector<HTMLElement>(".l-ghim")!;
      const chu = [...canh.querySelectorAll<HTMLElement>(".l-tin mark")], the = [...canh.querySelectorAll<HTMLElement>(".l-the")];
      the.forEach((t, i) => {
        const m = chu[i]!, o = t.parentElement!, luc = 0.16 + i * 0.15, DAI = 0.34;
        const lech = (truc: "x" | "y") => () => tam(m, man)[truc] - tam(o, man)[truc];
        const co = () => parseFloat(getComputedStyle(m).fontSize) / parseFloat(getComputedStyle(t).fontSize);
        // Vòng bay cao theo quãng đường: bay ngang thì vồng nhiều, rơi thẳng xuống (điện thoại) thì vồng ít.
        const vong = () => -Math.min(innerHeight * 0.16, 28 + Math.abs(lech("x")()) * 0.16);
        tl.fromTo(m.querySelector("i"), { scaleX: 0 }, { scaleX: 1, duration: 0.1, ease: "power1.out" }, 0.02 + i * 0.05)
          .fromTo(t, { opacity: 0 }, { opacity: 1, duration: 0.004 }, luc)
          .fromTo(t, { x: lech("x") }, { x: 0, duration: DAI, ease: "sine.inOut" }, luc)
          .fromTo(t, { y: lech("y") }, { y: 0, duration: DAI, ease: "sine.inOut" }, luc)
          .fromTo(t, { scale: co }, { scale: 1, duration: DAI, ease: "power1.in" }, luc)
          .to(t.firstElementChild, { y: vong, duration: DAI / 2, ease: "sine.out" }, luc)
          .to(t.firstElementChild, { y: 0, duration: DAI / 2, ease: "sine.in" }, luc + DAI / 2)
          // Chữ trong tin mờ đi lúc số đang bay, về lại khi số đã vào ô: con số lấy từ đúng câu này.
          .to(m, { opacity: 0.3, duration: 0.05 }, luc)
          .to(m, { opacity: 1, duration: 0.08 }, luc + DAI);
      });
      tl.fromTo(".l-the .l-xac", { clipPath: "inset(0% 100% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.12, ease: "power2.inOut" }, 0.76);
      // Hai nhãn khác chữ nên đổi hẳn một lần, không quét ngang để khỏi lộ chữ chồng nhau.
      tl.set(".l-tt .l-xac", { opacity: 0 }, 0).set(".l-tt .l-xac", { opacity: 1 }, 0.82);
    },
  });
  return (
    <Khung id="doc-tin" nen="sang" r={r}>
      <div className="l-cot">
      <TieuDe id="doc-tin">AI đọc tin nhắn, bạn xác nhận</TieuDe>
      <blockquote className="l-tin">
        <header><i aria-hidden="true">NC</i><b>Nhà cung cấp giấy</b><time>08:42</time></header>
        <p>Bên em cho anh chậm <mark><i />10 ngày</mark>, tính thêm <mark><i />1%</mark> trên đơn này nhé.</p>
      </blockquote>
      <p className="l-ta">Tin viết chưa rõ thì có sẵn câu để hỏi lại. Bạn xác nhận xong, số mới được đưa vào kế hoạch.</p>
      </div>
      <div className="l-cot l-phai" data-roi="phai"><div className="l-nhan">
        <p className="l-dau-to">Phiếu ghi nhận</p>
        <dl>{O.map(([ten, so]) => <div key={ten}><dt>{ten}</dt><dd><span className="l-the"><b>{so}<i className="l-xac" aria-hidden="true">{so}</i></b></span></dd></div>)}</dl>
        <p className="l-tt"><span aria-hidden="true"><Icon n="cho" />Chờ bạn xác nhận</span><span className="l-xac"><Icon n="duyet" />Đã xác nhận</span></p>
      </div></div>
    </Khung>
  );
}
