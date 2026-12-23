// API số mẫu chạy ngay trong app Android: không cần máy chủ, không cần mạng. Tắt app là về như ban đầu.
import { taoApiMau } from "./api";

const tep = import.meta.glob<string>("./*.json", { eager: true, query: "?raw", import: "default" });
const ma = import.meta.glob("./{bo-sung,tinh,du-lieu,lib}.mjs");
const api = taoApiMau({ co: (t) => `./${t}` in tep, docJson: (t) => JSON.parse(tep[`./${t}`]!), nap: (t) => ma[`./${t}`]!() });

/** Cùng cách gọi với `fetch`, trả lời từ bộ số mẫu. */
export function layTrongApp(duong: string, init?: RequestInit): Promise<Response> {
  return new Promise((xong, hong) => {
    const req = { url: duong, method: init?.method ?? "GET", async *[Symbol.asyncIterator]() { if (init?.body) yield String(init.body); } };
    const res = { statusCode: 200, setHeader() {}, end: (b?: string) => xong(new Response(b ?? null, { status: res.statusCode })) };
    api(req, res, () => xong(new Response(JSON.stringify({ ma: "chua_co", thong_bao: "Không có trang này." }), { status: 404 }))).catch(hong);
  });
}
