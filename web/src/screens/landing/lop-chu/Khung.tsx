import { useRef, type ReactNode, type RefObject } from "react";
import { CANH, type TenCanh } from "../hop-dong";
import { useCanh, useQuetSang } from "./chuyen-dong";

/** Tấm trượt ra hướng nào khi rời cảnh, ghi ở `data-roi`. Không tấm nào mờ dần: mờ thì thấy xuyên qua, rối mắt. */
const ROI = { trai: { xPercent: -106 }, phai: { xPercent: 106 }, tren: { yPercent: -220 }, xuong: { yPercent: 112 }, xa: { xPercent: -200 } } as const;

/** Khung một cảnh: cao theo hợp đồng để khớp với máy quay 3D, bên trong là một màn đứng yên. */
export function Khung({ id, nen, r, children }: { id: TenCanh; nen: "toi" | "sang"; r: RefObject<HTMLElement | null>; children: ReactNode }) {
  // Hết cảnh thì màn cũ đứng yên cho tấm của cảnh sau trượt đè lên; tấm nào cảnh sau không che tới thì tự trượt ra mép.
  useCanh(r, {
    ra(tl, canh) {
      tl.to(".l-ghim", { y: () => innerHeight, duration: 1 }, 0);
      canh.querySelectorAll<HTMLElement>("[data-roi]").forEach((e) => tl.to(e, { ...ROI[e.dataset.roi as keyof typeof ROI], duration: 0.5, ease: "power1.in" }, 0));
    },
  });
  return (
    <section id={id} ref={r} className={`l-canh l-${id}`} data-nen={nen} aria-labelledby={`l-td-${id}`} style={{ height: `${CANH[id] * 100}svh` }}>
      <div className="l-ghim">{children}</div>
    </section>
  );
}

export function TieuDe({ id, children }: { id: TenCanh; children: ReactNode }) {
  const r = useRef<HTMLHeadingElement>(null);
  useQuetSang(r);
  return <h2 id={`l-td-${id}`} ref={r} className="l-td">{children}</h2>;
}
