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

export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === "mau" ? [mauApi()] : [])],
  server: {
    proxy: mode === "mau" ? undefined : { "/api": "http://127.0.0.1:8000" },
  },
  define: {
    __XOAY_KIP_MAU__: JSON.stringify(mode === "mau"),
  },
}));
