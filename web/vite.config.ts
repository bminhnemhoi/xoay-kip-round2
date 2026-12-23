import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { taoApiMau } from "./mau-gia/api";
import { nguonNode } from "./mau-gia/nguon-node";

// Chế độ `pnpm mau` (vite --mode mau) gắn API số mẫu vào máy chủ dev. Bản build thật không có nó.
const mauApi = (): Plugin => ({
  name: "xoay-kip-mau-api",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use(taoApiMau(nguonNode));
  },
});

// Tải trước phông chữ Latin và tiếng Việt, để chữ có dấu không hiện bằng phông khác rồi mới đổi.
const taiPhong = (): Plugin => ({
  name: "xoay-kip-tai-phong",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler: (_, { bundle }) => Object.keys(bundle ?? {}).filter((f) => /(be-vietnam-pro-(latin|vietnamese)-(500|700)|bricolage-grotesque-(latin|vietnamese)-opsz)-normal-[\w-]+\.woff2$/.test(f))
      .map((f) => ({ tag: "link", attrs: { rel: "preload", as: "font", type: "font/woff2", href: `/${f}`, crossorigin: true }, injectTo: "head" as const })),
  },
});

// `pnpm app` (vite build --mode app) đóng gói cho Android. Mặc định app mang theo bộ số mẫu và chạy không cần mạng;
// đặt XOAYKIP_API=https://<máy chủ>/api thì app gọi máy chủ đó.
const apiCuaApp = () => {
  const goc = process.env.XOAYKIP_API;
  if (!goc) return "/api";
  if (!goc.startsWith("https://")) throw new Error("XOAYKIP_API phải bắt đầu bằng https://");
  return goc.replace(/\/$/, "");
};

export default defineConfig(({ mode }) => ({
  plugins: [react(), taiPhong(), ...(mode === "mau" ? [mauApi()] : [])],
  resolve: mode === "app" ? { alias: { "node:crypto": resolve(import.meta.dirname, "mau-gia/bam.ts") } } : {},
  server: {
    proxy: mode === "mau" ? undefined : { "/api": "http://127.0.0.1:8000" },
  },
  define: {
    __XOAY_KIP_MAU__: JSON.stringify(mode === "mau" || (mode === "app" && process.env.XOAYKIP_SO_THAT !== "1")),
    __XOAY_KIP_TRONG_APP__: JSON.stringify(mode === "app" && !process.env.XOAYKIP_API),
    __XOAY_KIP_APP__: JSON.stringify(mode === "app"),
    __XOAY_KIP_API__: JSON.stringify(mode === "app" ? apiCuaApp() : "/api"),
  },
}));
