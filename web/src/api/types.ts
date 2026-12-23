// Kiểu TypeScript theo specs/001-xoay-kip-mvp/contracts/api.md.
// Tiền là số nguyên VND, ngày là chuỗi YYYY-MM-DD, phần trăm tính theo đơn vị 1 = 1%.

export type MaLoi =
  | "chua_dong_y"
  | "chua_duyet"
  | "khong_thay_ho_so"
  | "ke_hoach_da_doi"
  | "cau_chu_khong_an_toan"
  | "ai_khong_san_sang"
  | "thieu_dataset"
  | "du_lieu_sai"
  | "chua_co";

export interface LoiApi {
  ma: MaLoi | string;
  thong_bao: string;
  truong?: string[];
  cau_vi_pham?: string[];
}

// ---------- Tài khoản RM ----------

export interface TaiKhoan {
  ten: string;
  email: string | null;
  rm_id: string;
  /** Vào bằng "Dùng thử": không có tài khoản, việc làm ghi dưới tên RM giả lập. */
  dung_thu: boolean;
}
export interface TrangThaiVao { tai_khoan: TaiKhoan | null; can_ma_moi: boolean; cho_dung_thu: boolean }
export interface VaoBody { email: string; mat_khau: string; giu: boolean }
export interface DangKyBody extends VaoBody { ten: string; ma_moi: string }

// ---------- 1. Việc hôm nay ----------

export interface ViecHomNayItem {
  sme_id: string;
  nganh?: string;
  han: string | null;
  /** Đầu tuần tài khoản bắt đầu thiếu; muộn hơn `han` nghĩa là hóa đơn đó vẫn trả đủ. */
  thieu_tu?: string | null;
  so_tien_thieu: number;
  viec_can_lam: string;
  ly_do_uu_tien?: string | null;
  dong_y?: boolean;
  tinh_trang?: TinhTrang;
  /** Đầu vào của bản đã duyệt, để mở lại đúng bản đó. */
  dau_vao?: KeHoachQuery | null;
}

/** Hồ sơ đang ở bước nào. */
export type TinhTrang = "can_goi" | "cho_ncc" | "cho_duyet" | "da_duyet" | "on_dinh";

export interface ViecHomNay {
  ngay: string;
  khach: ViecHomNayItem[];
}

// ---------- 2. Đồng ý ----------

export interface DongYBody {
  dung_du_lieu: boolean;
  tra_cuu_cic: boolean;
}

export interface DongYResult {
  sme_id: string;
  dung_du_lieu: boolean;
  tra_cuu_cic: boolean;
  rm_id: string;
  luc: string;
}

// ---------- 3. Kế hoạch ----------

export type CachDemNgay = "tham_chieu" | "lich_co_giay" | "than_trong";

export interface HoSoTomTat {
  loai_hinh: string;
  nganh: string;
  pham_vi_tu_van: string;
  nhom_no_cic: number;
  ngay_chi_trong_yeu: string;
  so_ngay_co_the_tu_xoay: number;
}

export interface DongTien {
  so_du_cuoi_tuan: number[];
  so_du_thap_nhat: number;
  tuan_thap_nhat: number;
  tuan_am_dau_tien: number | null;
  muc_an_toan: number;
  nhu_cau_von: number;
}

export interface TuanPhanTich {
  tuan: number;
  tu: string;
  den: string;
  thu: number;
  chi: number;
  so_du: number;
  am: boolean;
}

export interface NguyenNhanThieu {
  ma_hoa_don: string;
  nha_cung_cap: string;
  so_tien: number;
  han: string;
  han_tu?: "hoa_don_hop_dong" | "khach_tu_khai";
}

export interface PhanTich {
  tuan: TuanPhanTich[];
  thieu_thuc_te: number;
  muc_dem: number;
  nhu_cau: number;
  thieu_tu: string | null;
  thieu_den: string | null;
  nguyen_nhan: NguyenNhanThieu | null;
  phai_thu: number;
  phai_tra: number;
  chi_dinh_ky_thang: number;
  du_no: number;
  han_muc_tong: number;
  han_muc_con: number;
  /** Nguyên nhân phụ, đã viết thành câu. */
  nguyen_nhan_khac: string[];
  khoan_phai_thu: { ma: string; khach: string; so_tien: number; han_hop_dong: string; ngay_du_kien: string }[];
  khoan_phai_tra: { ma: string; nha_cung_cap: string; so_tien: number; han: string; nhan_tin_cay: string }[];
  chi_dinh_ky: { loai: string; so_tien_thang: number; ngay_trong_thang: number; nhan_tin_cay: string }[];
  gia_dinh: string[];
  ma_phep_tinh?: Record<string, string>;
}

/** Kết quả xét một sản phẩm (xoaykip_core.eligibility.Verdict). */
export interface SanPhamKetQua {
  sme_id: string;
  product: string;
  ten?: string;
  eligible: boolean;
  condition: number | null;
  code: string;
  reason: string;
  evidence: Record<string, unknown>;
}

export interface GiayThieu {
  ma: string;
  ten: string;
}

/** Một khoản vay đã tính (xoaykip_core.reference.Option). */
export interface PhuongAnVayCore {
  product: string;
  group: string;
  provider: string;
  source: string;
  amount: number;
  coverage: number;
  rate: number;
  fee_pct: number;
  start: string;
  end: string;
  days: number;
  tenor: number;
  cost: number;
  disbursement_days: number;
  arrival: string;
  deadline: string | null;
  timely: boolean;
  score: number;
}

export interface QuyetDinhCore {
  ma_quyet_dinh: string;
  nhu_cau: number;
  co_vay: boolean;
  phuong_an?: PhuongAnVayCore;
}

export interface RutDungNgay extends QuyetDinhCore {
  ngay_can_tien: string | null;
  tiet_kiem: number;
}

export interface TinHieu {
  code: string;
  name: string;
  on: boolean;
  detail: string;
  evidence: Record<string, unknown>;
}

export interface CoNenVay {
  ket_luan: "co_the_vay" | "khong_nen_vay";
  so_tin_hieu: number;
  nguong: number;
  tin_hieu: TinHieu[];
}

export interface DongHoTomTat {
  cach_dem: string;
  co_kenh_kip: boolean;
  kenh_tot_nhat: string | null;
  can_xin_gian_toi_thieu_ngay: number | null;
  cau: string;
}

export interface KenhDongHo {
  product: string;
  clock: CachDemNgay | string;
  clock_label: string;
  coverage: number;
  missing_docs: number;
  doc_delay_days: number;
  arrival_if_submit_today: string;
  deadline: string | null;
  latest_start: string | null;
  latest_full_submission: string | null;
  timely: boolean;
  days_short: number;
}

export interface DongHoHan {
  tom_tat: Record<CachDemNgay, DongHoTomTat>;
  kenh: KenhDongHo[];
}

export interface GiaTranNoiBo {
  vnd: number;
  pct: number;
  lai_nam_tuong_duong_pct: number | null;
  chi_phi_vay_khong_gian: number;
  chi_phi_vay_sau_gian: number;
  bien_gop_lo_hang: number;
  ma_hoa_don: string;
}

export type HanhDongDamPhan = "nhan" | "tra_gia" | "tu_choi_va_vay" | "chua_du_ngay" | "khong_can_gian" | "khong_de_xuat_gian" | "chuyen_rm";

export interface LoiKhuyenDamPhan {
  action: HanhDongDamPhan;
  reason: string;
  offer_days: number;
  offer_pct: number;
  surcharge_vnd: number;
  counter_days: number | null;
  counter_pct: number | null;
  fallback_pct: number | null;
  gia_tran_noi_bo?: GiaTranNoiBo;
}

export interface TinXinGian {
  van_ban: string;
  hop_le: boolean;
  vi_pham: string[];
  ma_phep_tinh: string[];
}

export interface DamPhan {
  loi_khuyen_30_ngay_0pct: LoiKhuyenDamPhan;
  tin_xin_gian?: TinXinGian;
}

export interface DongSoVoiThamChieu {
  item: string;
  reference: string;
  xoay_kip: string;
  why: string;
  delta_vnd: number | null;
}

export type LoaiPhuongAn = "vay" | "khong_vay" | "ket_hop";

export interface PhuongAn {
  ma: string;
  loai: LoaiPhuongAn;
  ten: string;
  nha_cung_cap: string | null;
  hang: number | null;
  /** Dòng giãn: số ngày cần xin. Dòng giãn rồi vay: thêm mã khoản vay. */
  so_ngay_gian?: number;
  kenh?: string;
  han_moi?: string;
  /** Chỉ để RM chọn, máy không tự đề xuất. */
  chi_de_chon?: boolean;
  la_vpbank: boolean;
  ap_dung_duoc: boolean;
  ly_do_khong_ap_dung: string | null;
  so_tien: number;
  tong_chi_phi: number;
  ngay_tien_ve: string | null;
  kip_han: boolean;
  /** Ngày tiền phải về: hạn trả cộng số ngày khách tự xoay được. */
  han_can_tien?: string | null;
  ky_han_ngay: number;
  ty_le_phu_pct?: number;
  con_thieu?: number;
  thanh_phan?: { ma: string; so_tien: number }[];
  loi_nhuan_gop_giu_duoc?: number | null;
  loi_rong?: number | null;
  ly_do_khong_tinh_loi_rong?: string | null;
  tai_san: string;
  giay_to: string[];
  rui_ro: string[];
  /** Cách thu đúng hạn: những hóa đơn khách cần được nhắc. */
  cac_hoa_don?: { ma: string; khach: string; so_tien: number; han_hop_dong: string; ngay_du_kien: string }[];
  ma_phep_tinh: Record<string, string>;
}

export interface VpbankGanNhat {
  ma: string;
  chenh_chi_phi: number | null;
  som_hon_ngay?: number | null;
  /** Mã phương án đang được đem so. */
  so_voi?: string;
  tot_hon_khi: string;
  tot_hon_khi_ds?: string[];
  dieu_kien_chan: string | null;
  chi_tham_khao?: boolean;
}

export type HanhDongKhuyenNghi = "vay" | "khong_vay" | "gian_no" | "khong_can_lam_gi";

export interface NguonTraNo {
  ma: string;
  so_tien: number;
  ngay: string;
}

export interface KhuyenNghi {
  hanh_dong: HanhDongKhuyenNghi;
  phuong_an: string | null;
  so_tien: number;
  ngay: string | null;
  /** Ngày dự kiến trả hết khoản vay. */
  ngay_tra?: string | null;
  dieu_kien?: string | null;
  neu_khong?: string | null;
  /** Đề xuất thêm vào hợp đồng: số ngày ít nhất cần xin để kịp khoản vay rẻ nhất. */
  so_ngay_can_gian?: number;
  nguon_tra: NguonTraNo[];
  nguon_tra_du: boolean;
  ly_do: string[];
  rui_ro: string[];
  loi_ich: string[];
  viec_thay_the: string[];
  /** Câu RM phải hỏi khách trước khi chốt. */
  cau_hoi_rm?: string[];
  nop_ho_so_cham_nhat?: string | null;
}

export interface ChuanBiHoSo {
  ngan_hang_tu_lay: string[];
  khach_dua: string[];
  con_thieu: string[];
  muc_dich: string;
  bat_dau_cham_nhat?: string | null;
  dieu_kien_kem: string | null;
}

export interface CanhBaoNoGoc {
  du_no: number;
  lai_trong_du_bao_thang?: number;
  cau_hoi: string;
  ma_phep_tinh?: Record<string, string>;
}

export interface CanhBaoLech {
  noi_dung: string;
  so_a: number;
  so_b: number;
}

/**
 * Đề xuất thêm vào hợp đồng, chờ Luân chốt: kết quả khi giãn hạn trả 0 đến 30 ngày.
 * Thiếu trường này thì web vẫn so kịp hay trễ, chỉ không vẽ được đường số dư sau kế hoạch.
 */
export interface MoPhongGian {
  ngay: number;
  /** Mã phương án nên chọn ở mức giãn này, "khong_vay", hoặc null khi chưa cách nào kịp. */
  goi_y: string | null;
  so_du: number[];
  so_du_theo: Record<string, number[]>;
}

export interface KeHoach {
  sme_id: string;
  ngay_danh_gia: string;
  cach_dem_ngay: CachDemNgay | string;
  nhan_cach_dem: string;
  so_ngay_giay_rm_nhap: Record<string, number>;
  cic_tu_nhom: number;
  ho_so: HoSoTomTat;
  dong_tien: DongTien;
  ket_luan?: "khong_can_von";
  phan_tich: PhanTich;
  san_pham: SanPhamKetQua[];
  giay_thieu: GiayThieu[];
  tham_chieu?: QuyetDinhCore;
  rut_dung_ngay?: RutDungNgay;
  co_nen_vay?: CoNenVay;
  dong_ho_han?: DongHoHan;
  dam_phan?: DamPhan;
  so_voi_tham_chieu?: DongSoVoiThamChieu[];
  plan_hash: string;
  phuong_an: PhuongAn[];
  vpbank_gan_nhat: VpbankGanNhat | null;
  khuyen_nghi: KhuyenNghi;
  /** Cách máy đề xuất. `khuyen_nghi` theo cách RM chọn. */
  de_xuat?: { phuong_an: string | null; hanh_dong: HanhDongKhuyenNghi; rm_chon_khac: boolean };
  chuan_bi_ho_so: ChuanBiHoSo;
  canh_bao_no_goc: CanhBaoNoGoc;
  canh_bao_lech: CanhBaoLech[];
  mo_phong_gian?: MoPhongGian[];
  /** Lời hứa giãn nợ RM đã xác nhận, đã nằm trong dự báo. */
  loi_hua_da_xac_nhan?: { ma_hoa_don: string; nha_cung_cap: string; ngay_gian_them: number; phu_phi_vnd: number; han_moi: string }[];
}

export interface KeHoachQuery {
  /** Số ngày RM sửa cho từng giấy, ví dụ { bctc: 5 }. */
  giay?: Record<string, number>;
  /** Tình huống xấu: "tre_1_tuan" | "chi_tra_mot_nua". */
  tinh_huong?: string;
  /** Mã cách RM chọn; bỏ trống là theo đề xuất. */
  chon?: string;
}

// ---------- 4. Phép tính ----------

export interface PhepTinh {
  ma: string;
  gia_tri: number | string | null;
  don_vi: string;
  cong_thuc: string;
  dau_vao: string[];
  nguon: string[];
}

// ---------- 5, 6, 7. Đọc tin và lời hứa ----------

export type BoDoc = "luat" | "local" | "api" | "nhap_tay";
export type TrangThaiDocTin = "cho_rm_xac_nhan" | "hoi_lai" | "chuyen_rm";
export type LoaiTraLoi = "dong_y" | "dong_y_co_dieu_kien" | "tu_choi" | "hoi_lai";
export type DoChac = "chac" | "khong_chac" | "can_hoi_lai";

export interface KetQuaDocTin {
  ma_hoa_don: string;
  loai_tra_loi: LoaiTraLoi;
  ngay_gian_them: number | null;
  phu_phi_pct: number | null;
  dieu_kien: string[];
  trich_nguyen_van: string[];
  do_chac: DoChac;
}

export interface LoiKhuyenDocTin {
  hanh_dong: HanhDongDamPhan;
  ly_do: string;
  phu_thu_vnd?: number;
  vuot_tran_vnd?: number;
  /** Mức xin lại khi trả giá. */
  tra_gia?: { ngay: number; pct: number };
  /** Trần ứng với đúng số ngày nhà cung cấp cho, chỉ RM thấy. */
  gia_tran_noi_bo?: Pick<GiaTranNoiBo, "vnd" | "pct" | "lai_nam_tuong_duong_pct">;
}

export interface DocTinResult {
  id: number;
  bo_doc: BoDoc;
  trang_thai: TrangThaiDocTin;
  ket_qua: KetQuaDocTin;
  loi_khuyen: LoiKhuyenDocTin | null;
  cau_hoi_lai: string | null;
  loi: string[];
}

export interface DocTinBody {
  tin_nhan: string;
  ma_hoa_don: string;
}

export type NhapLoiHuaBody = KetQuaDocTin;

export type TrangThaiLoiHua = "cho_rm_xac_nhan" | "da_xac_nhan" | "da_bo";

export interface LoiHuaResult extends Omit<DocTinResult, "trang_thai"> {
  sme_id: string;
  trang_thai: TrangThaiLoiHua;
  nguon: "ai" | "nhap_tay";
  luc: string;
}

// ---------- 8. Duyệt ----------

export type QuyetDinhDuyet = "duyet" | "tra_lai";

export interface DuyetBody {
  plan_hash: string;
  quyet_dinh: QuyetDinhDuyet;
  ghi_chu: string;
  /** Bắt buộc khi duyệt cách khác đề xuất. */
  ly_do_chon?: string;
}

export interface DuyetResult {
  id: number;
  sme_id: string;
  plan_hash: string;
  quyet_dinh: QuyetDinhDuyet;
  ghi_chu: string;
  rm_id: string;
  luc: string;
}

// ---------- 9. Bản cho khách ----------

export interface BanChoKhach {
  sme_id: string;
  plan_hash: string;
  cam_ket: string;
  hanh_dong: HanhDongKhuyenNghi;
  tieu_de: string;
  cac_buoc: string[];
  nhom_viec: { viec: string; y_con: string[] }[];
  luu_y: string[];
  ngay: string;
  so_tien_thieu?: number;
  thieu_tu?: string | null;
  thieu_den?: string | null;
  khoan_tra?: NguyenNhanThieu | null;
}

// ---------- 10. Nhật ký ----------

export interface NhatKyItem {
  id: number;
  sme_id: string;
  hanh_dong: string;
  chi_tiet: string | Record<string, unknown>;
  rm_id: string;
  luc: string;
}
