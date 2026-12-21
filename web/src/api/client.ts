// Gọi đủ 10 endpoint trong contracts/api.md. Lỗi trả về dạng { ma, thong_bao }.
import type {
  BanChoKhach, DocTinBody, DocTinResult, DongYBody, DongYResult, DuyetBody, DuyetResult, KeHoach, KeHoachQuery,
  LoiApi, LoiHuaResult, NhatKyItem, NhapLoiHuaBody, PhepTinh, ViecHomNay,
} from "./types";

const GOC = __XOAY_KIP_API__;

export class ApiError extends Error {
  readonly ma: string;
  readonly thong_bao: string;
  readonly status: number;
  readonly truong: string[];
  readonly cau_vi_pham: string[];

  constructor(status: number, body: Partial<LoiApi> & { ma?: string; thong_bao?: string }) {
    const thongBao = body.thong_bao ?? "Hệ thống chưa xử lý được yêu cầu. Thử lại sau.";
    super(thongBao);
    this.name = "ApiError";
    this.status = status;
    this.ma = body.ma ?? "loi_khong_ro";
    this.thong_bao = thongBao;
    this.truong = body.truong ?? [];
    this.cau_vi_pham = body.cau_vi_pham ?? (body as { vi_pham?: string[] }).vi_pham ?? [];
  }
}

async function goi<T>(duong: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${GOC}${duong}`, {
      ...init,
      headers: { Accept: "application/json", ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers },
    });
  } catch {
    throw new ApiError(0, { ma: "loi_mang", thong_bao: "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại." });
  }
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new ApiError(res.status, { ma: "loi_khong_ro", thong_bao: "Máy chủ trả về dữ liệu không đọc được." });
    }
  }
  if (!res.ok) throw new ApiError(res.status, (data ?? {}) as Partial<LoiApi>);
  return data as T;
}

const post = <T>(duong: string, body: unknown, method = "POST") =>
  goi<T>(duong, { method, body: body === undefined ? undefined : JSON.stringify(body) });

export const thamSo = (query: KeHoachQuery) => {
  const q = new URLSearchParams();
  for (const [ma, ngay] of Object.entries(query.giay ?? {})) q.append("giay", `${ma}:${ngay}`);
  if (query.tinh_huong) q.set("tinh_huong", query.tinh_huong);
  if (query.chon) q.set("chon", query.chon);
  const qs = q.toString();
  return qs ? `?${qs}` : "";
};

const hoSo = (smeId: string) => `/ho-so/${encodeURIComponent(smeId)}`;

export const api = {
  /** 1. Danh sách khách trong danh mục, đã xếp theo hạn. Không có nhóm nợ CIC. */
  viecHomNay(): Promise<ViecHomNay> {
    return goi<ViecHomNay>("/viec-hom-nay");
  },

  /** 2. Ghi nhận khách đồng ý dùng dữ liệu và tra cứu CIC. */
  dongY(smeId: string, body: DongYBody): Promise<DongYResult> {
    return post<DongYResult>(`${hoSo(smeId)}/dong-y`, body);
  },

  /** 3. Kế hoạch và plan_hash. */
  keHoach(smeId: string, query: KeHoachQuery = {}): Promise<KeHoach> {
    return goi<KeHoach>(`${hoSo(smeId)}/ke-hoach${thamSo(query)}`);
  },

  /** 4. Công thức và dữ liệu gốc của một con số. */
  phepTinh(smeId: string, ma: string, query: KeHoachQuery = {}): Promise<PhepTinh> {
    return goi<PhepTinh>(`${hoSo(smeId)}/phep-tinh/${encodeURIComponent(ma)}${thamSo(query)}`);
  },

  /** 11. RM đánh dấu đã gửi yêu cầu giãn cho nhà cung cấp. */
  daNhanNcc(smeId: string): Promise<{ sme_id: string; luc: string }> {
    return post(`${hoSo(smeId)}/da-nhan-ncc`, undefined);
  },

  /** 5. Đọc tin nhà cung cấp (bộ đọc AI hoặc theo luật). */
  docTin(smeId: string, body: DocTinBody, query: KeHoachQuery = {}): Promise<DocTinResult> {
    return post<DocTinResult>(`${hoSo(smeId)}/doc-tin${thamSo(query)}`, body);
  },

  /** 6. RM nhập tay kết quả đàm phán. */
  nhapLoiHua(smeId: string, body: NhapLoiHuaBody, query: KeHoachQuery = {}): Promise<LoiHuaResult> {
    return post<LoiHuaResult>(`${hoSo(smeId)}/loi-hua${thamSo(query)}`, body);
  },

  /** 7a. RM xác nhận lời hứa; web tải lại kế hoạch. */
  xacNhanLoiHua(smeId: string, id: number): Promise<LoiHuaResult> {
    return post<LoiHuaResult>(`${hoSo(smeId)}/loi-hua/${id}/xac-nhan`, undefined);
  },

  /** 7b. RM bỏ lời hứa. */
  boLoiHua(smeId: string, id: number): Promise<LoiHuaResult> {
    return post<LoiHuaResult>(`${hoSo(smeId)}/loi-hua/${id}/bo`, undefined);
  },

  /** 8. Duyệt hoặc trả lại kế hoạch, gắn với plan_hash. */
  duyet(smeId: string, body: DuyetBody, query: KeHoachQuery = {}): Promise<DuyetResult> {
    return post<DuyetResult>(`${hoSo(smeId)}/duyet${thamSo(query)}`, body);
  },

  /** 9. Tóm tắt một trang cho khách, chỉ mở sau khi RM duyệt đúng bản hiện tại. */
  banChoKhach(smeId: string, query: KeHoachQuery = {}): Promise<BanChoKhach> {
    return goi<BanChoKhach>(`${hoSo(smeId)}/ban-cho-khach${thamSo(query)}`);
  },

  /** 10. Nhật ký hành động trên hồ sơ. */
  nhatKy(smeId: string): Promise<NhatKyItem[]> {
    return goi<NhatKyItem[]>(`${hoSo(smeId)}/nhat-ky`);
  },
};

export function laLoiApi(e: unknown): e is ApiError {
  return e instanceof ApiError;
}
