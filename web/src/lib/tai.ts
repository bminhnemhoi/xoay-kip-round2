import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "react-router";
import { api, ApiError, lanGhi } from "../api/client";
import type { KeHoach, KeHoachQuery, ViecHomNay } from "../api/types";

/** Chỉ giữ dữ liệu khi tải lại trong cùng ngữ cảnh. Không dùng lại bản duyệt từ lần mở trước. */
export function useTai<T>(khoa: string, goi: () => Promise<T>, nhom = khoa, /** Bản đang giữ: vẽ ngay. Còn mới thì khỏi gọi lại, cũ thì vẽ trước rồi hỏi lại máy chủ. */ san?: () => { data: T; moi: boolean } | null) {
  const [giu] = useState(() => san?.() ?? null);
  const [s, dat] = useState<{ nhom: string; data: T | null; loi: ApiError | null; dang: boolean }>(() => ({ nhom, data: giu?.data ?? null, loi: null, dang: !giu }));
  const ham = useRef(goi), luot = useRef(0), boQua = useRef(!!giu?.moi);
  useEffect(() => { ham.current = goi; });
  const taiLai = useCallback(async () => {
    const l = ++luot.current;
    dat((c) => ({ ...c, dang: true }));
    try {
      const data = await ham.current();
      if (l === luot.current) dat({ nhom, data, loi: null, dang: false });
    } catch (e) {
      const loi = e instanceof ApiError ? e : new ApiError(0, {});
      if (l === luot.current) dat({ nhom, data: null, loi, dang: false });
    }
  }, [khoa, nhom]);
  useEffect(() => { if (boQua.current) boQua.current = false; else void taiLai(); return () => { luot.current++; }; }, [taiLai]);
  if (s.nhom !== nhom) return { data: null, loi: null, dang: true, taiLai };
  return { data: s.data, loi: s.loi, dang: s.dang, taiLai };
}

/** Danh sách việc: một bản cho cả trang. Vào màn mới thì vẽ ngay bản vừa có rồi hỏi lại máy chủ một lần. */
interface Kho { data: ViecHomNay | null; loi: ApiError | null; dang: boolean }
let kho: Kho = { data: null, loi: null, dang: true }, dangGoi: Promise<void> | null = null, luc = 0, ghi = 0;
const nghe = new Set<() => void>();
const datKho = (k: Kho) => { kho = k; nghe.forEach((f) => f()); };
function taiDanhSach(): Promise<void> {
  // Đang gọi dở mà vừa có lần ghi mới thì bản sắp về đã cũ: gọi lại.
  if (dangGoi && ghi === lanGhi) return dangGoi;
  const g = ghi = lanGhi, p: Promise<void> = api.viecHomNay().then((data): Kho => ({ data, loi: null, dang: false }), (e): Kho => ({ data: null, loi: e instanceof ApiError ? e : new ApiError(0, {}), dang: false }))
    .then((k) => { if (dangGoi !== p) return; dangGoi = null; luc = g === lanGhi ? performance.now() : 0; datKho(k); });
  return dangGoi = p;
}
export function useDanhSach() {
  const s = useSyncExternalStore((f) => { nghe.add(f); return () => { nghe.delete(f); }; }, () => kho);
  // Nhiều chỗ trên một màn cùng hỏi trong vòng một giây thì chỉ gọi một lần.
  useEffect(() => { if (!luc || ghi !== lanGhi || performance.now() - luc > 1000) void taiDanhSach(); }, []);
  return { ...s, taiLai: taiDanhSach };
}

/** Tải danh sách trước khi sang bảng việc, đợi tối đa hai giây rồi cứ sang. */
export const sanDanhSach = () => Promise.race([taiDanhSach(), new Promise<void>((r) => setTimeout(r, 2000))]);

/** Đổi người dùng: bỏ danh sách và kế hoạch đang giữ. */
export function quenDuLieu() { dangGoi = null; luc = 0; keHoachGiu.clear(); datKho({ data: null, loi: null, dang: true }); }

/** Số ngày giấy và tình huống nằm trong địa chỉ trang, nên mở lại vẫn đúng kế hoạch đang xem. */
const docThamSo = (q: URLSearchParams) => {
  const giay = Object.fromEntries(q.getAll("giay").map((x) => x.split(":")).filter((x) => x[0] && /^\d+$/.test(x[1] ?? "")).map(([m, n]) => [m!, Number(n)]));
  return { giay, tinh_huong: q.get("tinh_huong") ?? undefined, chon: q.get("chon") ?? undefined } satisfies KeHoachQuery;
};
export function useThamSo() {
  const [q, datQ] = useSearchParams(), query = docThamSo(q), { giay } = query;
  const doi = (moi: KeHoachQuery) => datQ((c) => {
    const r = new URLSearchParams(c), g = moi.giay ?? giay, t = "tinh_huong" in moi ? moi.tinh_huong : query.tinh_huong, h = "chon" in moi ? moi.chon : query.chon;
    r.delete("giay"); r.delete("tinh_huong"); r.delete("chon");
    for (const [m, n] of Object.entries(g)) r.append("giay", `${m}:${n}`);
    if (t) r.set("tinh_huong", t);
    if (h) r.set("chon", h);
    return r;
  }, { replace: true });
  return { query, doi };
}

/** Kế hoạch vừa xem hoặc tải sẵn khi rê vào nút: quay lại là hiện ngay, không qua khung trống. Có ghi mới thì bỏ. */
const keHoachGiu = new Map<string, { data: KeHoach; luc: number; ghi: number }>();
async function taiKeHoach(id: string, q: KeHoachQuery): Promise<KeHoach> {
  const ghi = lanGhi, khoa = khoaKH(id, q), data = await api.keHoach(id, q);
  keHoachGiu.delete(khoa); keHoachGiu.set(khoa, { data, luc: performance.now(), ghi });
  if (keHoachGiu.size > 12) keHoachGiu.delete(keHoachGiu.keys().next().value!);
  return data;
}
const khoaKH = (id: string, q: KeHoachQuery) => `${id}/${JSON.stringify(q)}`;
export async function sanKeHoach(duong: string) {
  const m = /^\/ho-so\/([^/?]+)\/[\w-]+(\?.*)?$/.exec(duong);
  if (!m) return;
  const query = docThamSo(new URLSearchParams(m[2] ?? "")), giu = keHoachGiu.get(khoaKH(m[1]!, query));
  if (giu?.ghi === lanGhi && performance.now() - giu.luc < 5000) return;
  try { await taiKeHoach(m[1]!, query); } catch { /* màn kế hoạch tự gọi lại và báo lỗi */ }
}
const layGiu = (khoa: string) => { const m = keHoachGiu.get(khoa); return m?.ghi === lanGhi ? { data: m.data, moi: performance.now() - m.luc < 15_000 } : null; };

export function useKeHoach(id: string) {
  const { query, doi } = useThamSo();
  // Giữ hộp sửa ngày giấy mở trong lúc tính lại, nhưng ẩn số cũ ngay khi đổi tình huống.
  const nhom = `ke-hoach/${id}/${query.tinh_huong ?? ""}`;
  const t = useTai<KeHoach>(JSON.stringify(query), () => taiKeHoach(id, query), nhom, () => layGiu(khoaKH(id, query)));
  // Số liệu đổi làm cách đã chọn không còn dùng được: quay về đề xuất.
  const hong = t.loi?.ma === "khong_chon_duoc" && !!query.chon;
  useEffect(() => { if (hong) doi({ chon: undefined }); }, [hong]);
  return { ...t, query, doi };
}
