import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "@fontsource-variable/bricolage-grotesque/opsz.css";
import "./styles/chung.css";
import "./styles/hom-nay.css";
import "./styles/trang-dau.css";
import "./styles/vao-cua.css";
import "./styles/ke-hoach.css";
import "./styles/phan-tich.css";
import "./styles/dam-phan.css";
import "./styles/duyet.css";
import { App } from "./app/App";
import { nhanBamSom } from "./lib/bam-som";
import { hoiPhien } from "./lib/phien";

nhanBamSom();
void hoiPhien();

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
