import type { ReactNode } from "react";
import "@fontsource-variable/archivo/wdth.css";
import "../../../styles/landing-chu.css";
import { DocTinNhan } from "./DocTinNhan";
import { Duyet } from "./Duyet";
import { HoiDap } from "./HoiDap";
import { Ket } from "./Ket";
import { MoiSang } from "./MoiSang";
import { NguonSo } from "./NguonSo";
import { SoDu } from "./SoDu";
import { SoSanh } from "./SoSanh";

export { useQuetSang } from "./chuyen-dong";
export { TEN_APP } from "./ten-app";

/** Lớp chữ của cảnh 3 tới 9, nền trong suốt để thấy cầu 3D phía sau. */
export function LopChu({ dungThu }: { dungThu: ReactNode }) {
  return <><SoDu /><DocTinNhan /><SoSanh /><NguonSo /><Duyet /><MoiSang /><HoiDap /><Ket dungThu={dungThu} /></>;
}
