import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { api, ApiError } from "../api/client";
import type { KeHoach, KeHoachQuery } from "../api/types";

const nho = new Map<string, unknown>();

/** Tải dữ liệu, giữ số cũ trong lúc tải lại. `khoa` đổi thì tải lại. */
export function useTai<T>(khoa: string, goi: () => Promise<T>) {
  const [s, dat] = useState<{ data: T | null; loi: ApiError | null; dang: boolean }>(() => ({ data: (nho.get(khoa) as T) ?? null, loi: null, dang: true }));
  const ham = useRef(goi), luot = useRef(0);
  useEffect(() => { ham.current = goi; });
  const taiLai = useCallback(async () => {
    const l = ++luot.current;
    dat((c) => ({ ...c, dang: true }));
    try {
      const data = await ham.current();
      nho.set(khoa, data);
      if (l === luot.current) dat({ data, loi: null, dang: false });
    } catch (e) {
      const loi = e instanceof ApiError ? e : new ApiError(0, {});
      nho.delete(khoa);
      if (l === luot.current) dat((c) => ({ data: loi.status === 403 || loi.status === 404 ? null : c.data, loi, dang: false }));
    }
  }, [khoa]);
  useEffect(() => { void taiLai(); return () => { luot.current++; }; }, [taiLai]);
  return { ...s, taiLai };
}

export const useDanhSach = () => useTai("viec-hom-nay", () => api.viecHomNay());

/** Số ngày giấy và tình huống nằm trong địa chỉ trang, nên mở lại vẫn đúng kế hoạch đang xem. */
export function useThamSo() {
  const [q, datQ] = useSearchParams();
  const giay = Object.fromEntries(q.getAll("giay").map((x) => x.split(":")).filter((x) => x[0] && /^\d+$/.test(x[1] ?? "")).map(([m, n]) => [m!, Number(n)]));
  const query: KeHoachQuery = { giay, tinh_huong: q.get("tinh_huong") ?? undefined, chon: q.get("chon") ?? undefined };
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

export function useKeHoach(id: string) {
  const { query, doi } = useThamSo();
  const t = useTai<KeHoach>(`ke-hoach/${id}/${JSON.stringify(query)}`, () => api.keHoach(id, query));
  // Số liệu đổi làm cách đã chọn không còn dùng được: quay về đề xuất.
  const hong = t.loi?.ma === "khong_chon_duoc" && !!query.chon;
  useEffect(() => { if (hong) doi({ chon: undefined }); }, [hong]);
  return { ...t, query, doi };
}
