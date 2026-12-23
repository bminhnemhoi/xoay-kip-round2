// Chạy riêng API số mẫu, không cần Vite: node mau-gia/may-chu.ts (mặc định 127.0.0.1:8290).
import { createServer } from "node:http";
import { taoApiMau } from "./api.ts";
import { nguonNode } from "./nguon-node.ts";

const api = taoApiMau(nguonNode);
const cong = Number(process.env.PORT ?? 8290);

createServer((req, res) => {
  const hong = (status: number, ma: string, thong_bao: string) => {
    if (res.headersSent) return res.end();
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ ma, thong_bao }));
  };
  api(req, res, () => hong(404, "chua_co", "Không có trang này.")).catch((e) => {
    console.error(e);
    hong(500, "loi_he_thong", "Hệ thống gặp lỗi. Thử lại sau.");
  });
}).listen(cong, "127.0.0.1", () => console.log(`API số mẫu: http://127.0.0.1:${cong}`));
