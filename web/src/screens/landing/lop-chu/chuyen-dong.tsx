import { useLayoutEffect, type RefObject } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

gsap.registerPlugin(ScrollTrigger, SplitText);

/** Máy bật giảm chuyển động thì không dựng gì cả: CSS đã là trạng thái cuối. */
const CHO_DONG = "(prefers-reduced-motion: no-preference)";

/** Phông về sau lần đo đầu thì vị trí lệch, nên đo lại một lần. */
let daCho = false;
const doLaiKhiCoPhong = () => {
  if (daCho || document.fonts.status === "loaded") return;
  daCho = true;
  void document.fonts.ready.then(() => ScrollTrigger.refresh());
};

type Dung = (tl: gsap.core.Timeline, canh: HTMLElement) => void;

/**
 * Gắn chuyển động của một cảnh vào cuộn. Trong mỗi hàm, mốc thời gian chạy từ 0 tới 1.
 * `giua`: lúc cảnh đứng yên trên màn. `vao`: lúc cảnh trượt từ mép dưới lên. `ra`: lúc cảnh trôi khỏi mép trên.
 */
export function useCanh(ref: RefObject<HTMLElement | null>, { vao, giua, ra }: { vao?: Dung; giua?: Dung; ra?: Dung }) {
  useLayoutEffect(() => {
    const canh = ref.current!;
    const ctx = gsap.context(() => {
      gsap.matchMedia().add(CHO_DONG, () => {
        const gan = (dung: Dung | undefined, start: string, end: string) => {
          if (!dung) return;
          const tl = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: canh, start, end, scrub: true, invalidateOnRefresh: true } });
          dung(tl, canh);
          tl.set({}, {}, 1);
        };
        gan(vao, "top bottom", "top top");
        gan(giua, "top top", "bottom bottom");
        gan(ra, "bottom bottom", "bottom top");
      });
    }, canh);
    doLaiKhiCoPhong();
    return () => ctx.revert();
    // Chuyển động dựng một lần cho cả đời của cảnh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/**
 * Tiêu đề hiện theo từng chữ cái: nhạt, một vệt sáng ấm quét qua, rồi đậm.
 * Tiêu đề nằm sẵn trên màn lúc mở trang thì tự quét một lượt, còn lại chạy theo cuộn.
 * SplitText đặt `aria-label` nguyên câu lên thẻ và ẩn các mảnh, nên trình đọc màn hình đọc liền câu.
 */
export function useQuetSang(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const td = ref.current!;
    const ctx = gsap.context(() => {
      gsap.matchMedia().add(CHO_DONG, () => {
        const { chars } = SplitText.create(td, { type: "words,chars", charsClass: "l-cc", aria: "auto" });
        for (const c of chars) (c as HTMLElement).dataset.c = c.textContent ?? "";
        const moc = td.closest("section") ?? td;
        const sanTren = moc.getBoundingClientRect().top + scrollY < innerHeight * 0.5;
        // Tiêu đề không có mảng nền thì đợi lên gần chỗ đứng mới hiện, để khỏi chạy xuyên qua cây cầu
        const coNen = !!td.closest(".l-cot,.l-so,.l-tam");
        const tl = gsap.timeline(sanTren ? {} : { scrollTrigger: { trigger: moc, start: coNen ? "top 72%" : "top 22%", end: coNen ? "top 4%" : "top -14%", scrub: true } });
        const buoc = { each: 0.03 };
        tl.fromTo(chars, { opacity: coNen ? 0.12 : 0 }, { opacity: 1, duration: 0.3, ease: "power1.in", stagger: buoc }, 0)
          .fromTo(chars, { "--vet": 0 }, { "--vet": 1, duration: 0.22, ease: "sine.out", stagger: buoc }, 0.08)
          .to(chars, { "--vet": 0, duration: 0.4, ease: "sine.inOut", stagger: buoc }, 0.34);
      });
    }, td);
    doLaiKhiCoPhong();
    return () => ctx.revert();
  }, [ref]);
}
