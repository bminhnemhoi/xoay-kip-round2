import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { taoApiMau } from "./mau-gia/api";

// Chế độ `pnpm mau` (vite --mode mau) gắn API số mẫu vào máy chủ dev. Bản build thật không có nó.
const mauApi = (): Plugin => ({
  name: "xoay-kip-mau-api",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use(taoApiMau());
  },
});

// `pnpm app` (vite build --mode app) đóng gói cho Android. App không nằm cùng máy chủ nên cần địa chỉ API đầy đủ.
const apiCuaApp = () => {
  const goc = process.env.XOAYKIP_API;
  if (!goc?.startsWith("https://")) throw new Error("Đặt XOAYKIP_API=https://<máy chủ>/api trước khi đóng gói app.");
  return goc.replace(/\/$/, "");
};

export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === "mau" ? [mauApi()] : [])],
  server: {
    proxy: mode === "mau" ? undefined : { "/api": "http://127.0.0.1:8000" },
  },
  define: {
    __XOAY_KIP_MAU__: JSON.stringify(mode === "mau" || (mode === "app" && process.env.XOAYKIP_SO_THAT !== "1")),
    __XOAY_KIP_APP__: JSON.stringify(mode === "app"),
    __XOAY_KIP_API__: JSON.stringify(mode === "app" ? apiCuaApp() : "/api"),
  },
}));
