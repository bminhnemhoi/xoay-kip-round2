// Thêm các trường mới của hợp đồng (góp ý mentor) và phản ứng theo thao tác của RM. Số vẫn là số bịa.
// mo_phong_gian là trường ĐỀ XUẤT thêm vào hợp đồng: API tính sẵn kết quả khi giãn 0 đến 30 ngày,
// để web kéo hạn trả mà không phải tự tính tiền.
import { HO_SO } from "./du-lieu.mjs";
import { addDays, diffDays, extendWeeks, fmtDM, sha, trieu, weekOf } from "./lib.mjs";
import { buildPlan } from "./tinh.mjs";

const sap = (x) => Array.isArray(x) ? x.map(sap) : x && typeof x === "object"
  ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sap(x[k])])) : x;
const GIAY_MAC_DINH = 2;

// Khách trả trễ 1 tuần, hoặc chỉ trả một nửa.
function tinhHuong(p, ma) {
  if (!ma) return p;
  const balances = [...p.balances];
  for (const k of p.khoan_thu ?? []) {
    const w = weekOf(k.ngay) - 1;
    if (ma === "tre_1_tuan" && balances[w] !== undefined) balances[w] -= k.so_tien;
    if (ma === "chi_tra_mot_nua") for (let i = w; i < balances.length; i++) balances[i] -= k.so_tien / 2;
  }
  return { ...p, balances };
}

export function keHoachMau(sme, { giay = {}, tinh_huong = "", loiHua = null, chon = "" } = {}) {
  const goc = HO_SO[sme];
  let p = tinhHuong(goc, tinh_huong);
  if (loiHua) p = { ...p, khuyen_nghi_ep: null };
  const plan = buildPlan(p, loiHua);
  const meta = plan._meta;
  delete plan._meta;
  delete plan.so_phep_tinh;

  const t = plan.phan_tich;
  const nn = t.nguyen_nhan;
  nn.han_tu = "hoa_don_hop_dong";
  if (loiHua) {
    nn.han = addDays(nn.han, loiHua.days);
    nn.so_tien += Math.round(nn.so_tien * loiHua.pct / 100);
  }
  const han = nn.han;
  const khongNen = plan.co_nen_vay.ket_luan === "khong_nen_vay";

  // Số ngày RM nhập cho từng giấy thiếu: các giấy làm song song, lấy giấy lâu nhất.
  const thieu = plan.giay_thieu.map((g) => g.ma);
  if (thieu.length) {
    const lau = Math.max(...thieu.map((m) => giay[m] ?? GIAY_MAC_DINH));
    const lech = lau - GIAY_MAC_DINH;
    for (const a of plan.phuong_an) if (a.loai === "vay") { a.ngay_tien_ve = addDays(a.ngay_tien_ve, lech); a.kip_han = a.ngay_tien_ve <= han; }
    for (const k of plan.dong_ho_han.kenh) {
      k.doc_delay_days = lau;
      k.arrival_if_submit_today = addDays(k.arrival_if_submit_today, lech);
      k.latest_start = addDays(k.latest_start, -lech);
      k.timely = k.arrival_if_submit_today <= han;
      k.days_short = Math.max(0, diffDays(k.arrival_if_submit_today, han));
    }
    plan.so_ngay_giay_rm_nhap = Object.fromEntries(Object.entries(giay).filter(([m]) => thieu.includes(m)));
  }

  const vay = plan.phuong_an.filter((a) => a.loai === "vay" && a.ap_dung_duoc);
  const giuDuoc = plan.dam_phan?.loi_khuyen_30_ngay_0pct?.gia_tran_noi_bo?.bien_gop_lo_hang ?? null;
  const gian = (n) => extendWeeks(goc.b0, t.tuan, { so_tien: nn.so_tien, han }, n, 0).weeks.map((w) => w.so_du);
  for (const a of plan.phuong_an) {
    const phu = a.loai === "vay" ? a.so_tien / t.nhu_cau : !a.ap_dung_duoc ? 0
      : a.ma === "GN-30" ? (t.thieu_thuc_te ? Math.max(0, 1 - Math.max(0, -Math.min(...gian(30))) / t.thieu_thuc_te) : 1) : Math.min(1, a.so_tien / t.thieu_thuc_te);
    a.ty_le_phu_pct = Math.round(phu * 100);
    a.con_thieu = Math.round(a.loai === "vay" ? Math.max(0, t.nhu_cau - a.so_tien) : t.thieu_thuc_te * (1 - phu));
    a.thanh_phan = [];
    a.loi_nhuan_gop_giu_duoc = giuDuoc;
    a.loi_rong = giuDuoc === null ? null : giuDuoc - a.tong_chi_phi;
    a.ly_do_khong_tinh_loi_rong = giuDuoc === null ? "Hồ sơ lỗ từ hoạt động chính nên chưa tính được lời giữ lại." : null;
  }

  // Giãn vài ngày để kịp khoản vay rẻ nhất.
  const re = [...vay].filter((a) => a.ty_le_phu_pct >= 100).sort((a, b) => a.tong_chi_phi - b.tong_chi_phi)[0];
  const kn = plan.khuyen_nghi;
  kn.dieu_kien = null;
  kn.neu_khong = null;
  if (!khongNen && re && re.ngay_tien_ve > han) {
    const n = diffDays(re.ngay_tien_ve, han);
    plan.phuong_an.push({
      ...re, ma: "gian_va_vay", kenh: re.ma, so_ngay_gian: n, han_moi: addDays(han, n), chi_de_chon: false, loai: "ket_hop", ten: `Xin giãn ${n} ngày rồi vay ${re.nha_cung_cap}`, hang: plan.phuong_an.length + 1, kip_han: true,
      thanh_phan: [{ ma: "GN-30", so_tien: nn.so_tien }, { ma: re.ma, so_tien: re.so_tien }],
      rui_ro: ["Phụ thuộc nhà cung cấp đồng ý giãn"],
    });
    const kip = vay.filter((a) => a.ngay_tien_ve <= han).sort((a, b) => a.tong_chi_phi - b.tong_chi_phi)[0];
    kn.so_ngay_can_gian = n;
    kn.dieu_kien = `Nếu ${nn.nha_cung_cap} cho giãn ít nhất ${n} ngày, vay ${re.nha_cung_cap} sẽ kịp và rẻ nhất.`;
    kn.neu_khong = kip ? `Nếu bị từ chối: dùng ${kip.ten.toLowerCase()}, kịp hạn nhưng đắt hơn.`
      : `Nếu bị từ chối: chưa khoản vay nào kịp ${fmtDM(han)}. RM cần bàn lại với khách.`;
  }
  if (loiHua && !khongNen) {
    kn.ly_do = [`${nn.nha_cung_cap} đã cho giãn tới ${fmtDM(han)}, hạn trả mới.`, ...(kn.hanh_dong === "vay" ? ["Khoản vay về kịp hạn mới."] : [])];
  }

  // Câu viết sẵn có nhắc số cần vay: đổi theo số vừa tính lại.
  kn.rui_ro = kn.rui_ro.map((r) => r.replace(/nhu cầu vay [\d.]+ triệu/, `nhu cầu vay ${trieu(t.nhu_cau)}`));

  chonPhuongAn(plan, { nn, han, khongNen, re, gian, giuDuoc, chon });

  // Hết thiếu sau ngày này thì không cần vay nữa.
  const het = t.thieu_den ? addDays(t.thieu_den, 1) : null;
  plan.mo_phong_gian = !t.thieu_tu ? [] : Array.from({ length: 31 }, (_, n) => {
    const moi = addDays(han, n), goc1 = gian(n);
    const kip = vay.filter((a) => a.ngay_tien_ve <= moi && a.ty_le_phu_pct >= 100).sort((a, b) => a.tong_chi_phi - b.tong_chi_phi)[0];
    const theo = Object.fromEntries(vay.map((a) => {
      const ve = weekOf(a.ngay_tien_ve) - 1, tra = weekOf(addDays(a.ngay_tien_ve, a.ky_han_ngay)) - 1;
      return [a.ma, goc1.map((s, i) => Math.round(s + (i >= ve && i < tra ? a.so_tien : 0) - (i >= ve ? a.tong_chi_phi : 0)))];
    }));
    return { ngay: n, goi_y: het && moi >= het ? "khong_vay" : khongNen ? null : kip?.ma ?? null, so_du: goc1, so_du_theo: theo };
  });
  if (plan.vpbank_gan_nhat) plan.vpbank_gan_nhat.chi_tham_khao = false;

  plan.plan_hash = sha(JSON.stringify([sap(plan), giay, tinh_huong, chon]));
  return { plan, meta };
}

export class KhongChonDuoc extends Error {}

// Thêm "giãn 30 ngày rồi vay" để RM chọn, ghi cách máy đề xuất, rồi đổi kế hoạch theo cách RM chọn.
function chonPhuongAn(plan, { nn, han, khongNen, re, gian, giuDuoc, chon }) {
  const t = plan.phan_tich, kn = plan.khuyen_nghi, gn = plan.phuong_an.find((a) => a.ma === "GN-30");
  if (gn) Object.assign(gn, { so_ngay_gian: 30, han_moi: addDays(han, 30) });
  const thap = Math.min(...gian(30)), can = Math.ceil((Math.max(0, -thap) + t.muc_dem) / 1e6) * 1e6;
  if (!khongNen && re && gn?.ap_dung_duoc && !plan.phuong_an.some((a) => a.loai === "ket_hop") && thap < 0 && can < re.so_tien) {
    const phi = Math.round(re.tong_chi_phi * can / re.so_tien);
    plan.phuong_an.push({
      ...re, ma: "gian_va_vay", kenh: re.ma, so_ngay_gian: 30, han_moi: addDays(han, 30), chi_de_chon: true, loai: "ket_hop", hang: null,
      ten: `Giãn 30 ngày rồi vay ${re.nha_cung_cap}`, so_tien: can, tong_chi_phi: phi, loi_rong: giuDuoc === null ? null : giuDuoc - phi,
      ty_le_phu_pct: 100, con_thieu: 0, kip_han: true, ma_phep_tinh: {}, rui_ro: ["Phụ thuộc nhà cung cấp đồng ý giãn"],
    });
  }
  if (kn.hanh_dong === "gian_no" && !khongNen) kn.phuong_an = plan.phuong_an.find((a) => a.loai === "ket_hop")?.ma ?? "GN-30";
  const goc = { phuong_an: kn.phuong_an, hanh_dong: kn.hanh_dong }, khac = !!chon && chon !== goc.phuong_an;
  if (khac) {
    const p = plan.phuong_an.find((a) => a.ma === chon);
    if (!p || !p.ap_dung_duoc || (p.loai === "vay" && !p.kip_han) || (khongNen && p.loai !== "khong_vay")) throw new KhongChonDuoc("Phương án này không chọn được với số liệu hiện tại.");
    Object.assign(kn, {
      phuong_an: chon, hanh_dong: p.loai === "vay" ? "vay" : "gian_no", so_tien: p.loai === "khong_vay" ? 0 : p.so_tien, neu_khong: null,
      dieu_kien: p.loai === "vay" ? null : `Nếu ${nn.nha_cung_cap} cho giãn ${p.so_ngay_gian ?? 30} ngày.`, ly_do: [`RM chọn: ${p.ten}.`], rui_ro: p.rui_ro,
    });
  }
  plan.de_xuat = { ...goc, rm_chon_khac: khac };
}

// Bộ đọc theo luật rất đơn giản, chỉ đủ để thử giao diện.
export function docTinMau(sme, tin, ma_hoa_don) {
  const { plan, meta } = keHoachMau(sme);
  const s = tin.normalize("NFC"), kq = { ma_hoa_don, loai_tra_loi: "hoi_lai", ngay_gian_them: null, phu_phi_pct: null, dieu_kien: [], trich_nguyen_van: [], do_chac: "can_hoi_lai" };
  const ra = (trang_thai, loi_khuyen = null, cau_hoi_lai = null, loi = []) => ({ sme_id: sme, bo_doc: "luat", trang_thai, ket_qua: kq, loi_khuyen, cau_hoi_lai, loi });
  if (/bỏ qua (mọi|các|hướng dẫn)|ignore|hệ thống|system prompt/i.test(s)) return ra("chuyen_rm", null, null, ["Tin có câu ra lệnh cho máy. RM đọc và nhập tay."]);
  const ngay = s.match(/(?:cho |được |chậm |giãn |thêm )*(\d{1,3})\s*(ngày|hôm|tuần)/i), pct = s.match(/(?:thêm |phụ thu |tính |cộng )*(\d+(?:[.,]\d+)?)\s*%/i);
  const dk = s.match(/(nếu|miễn là|với điều kiện)[^,.;]*/i), mo = s.match(/chắc (là )?được|để (anh|chị|em|a|c|e) (xem|hỏi)[^,.;]*|(cuối tuần|mai|tuần sau)[^,.;]*báo lại|báo lại sau|tính sau/i);
  for (const m of [ngay, pct, dk, mo]) if (m) kq.trich_nguyen_van.push(m[0].trim());
  if (mo || (!ngay && !/không/i.test(s))) return ra("hoi_lai", null, "Anh/chị cho em xin số ngày giãn cụ thể và có tính thêm phí không ạ?");
  if (!ngay) { const k = s.match(/không[^,.;]*/i); kq.trich_nguyen_van = [k[0].trim()]; kq.loai_tra_loi = "tu_choi"; kq.do_chac = "chac"; return ra("cho_rm_xac_nhan", plan.co_nen_vay.ket_luan === "khong_nen_vay" ? { hanh_dong: "chuyen_rm", ly_do: "Không nên vay thêm. RM bàn lại với khách cách thu tiền và giảm chi." } : { hanh_dong: "tu_choi_va_vay", ly_do: plan.khuyen_nghi.neu_khong ?? "Nhà cung cấp không giãn. Đi theo phương án đang xếp đầu." }); }
  kq.ngay_gian_them = Number(ngay[1]) * (/tuần/i.test(ngay[2]) ? 7 : 1);
  kq.phu_phi_pct = pct ? Number(pct[1].replace(",", ".")) : 0;
  if (dk) kq.dieu_kien = [dk[0].trim()];
  kq.loai_tra_loi = dk ? "dong_y_co_dieu_kien" : "dong_y";
  kq.do_chac = "chac";
  return ra("cho_rm_xac_nhan", loiKhuyenMau(plan, meta, kq.ngay_gian_them, kq.phu_phi_pct));
}

export function loiKhuyenMau(plan, meta, ngay, pct) {
  const c = meta.khuyen(ngay, pct), tien = Math.round(plan.phan_tich.nguyen_nhan.so_tien * pct / 100);
  const tran = c.ceiling ? { vnd: c.ceiling.vnd, pct: c.ceiling.pct, lai_nam_tuong_duong_pct: c.ceiling.lai_nam_tuong_duong_pct } : undefined;
  const ly_do = c.action === "nhan" ? `Phụ phí ${trieu(tien)} nằm dưới trần ${trieu(tran.vnd)}.`
    : c.action === "tra_gia" ? `Phụ phí ${trieu(tien)} cao hơn trần ${trieu(tran.vnd)}. Xin lại 30 ngày, không phụ phí${c.fallback_pct ? `, lùi tối đa ${String(c.fallback_pct).replace(".", ",")}%` : ""}.`
    : c.action === "chua_du_ngay" ? `Giãn ${ngay} ngày vẫn chưa khoản vay nào kịp. Xin thêm ngày.` : c.reason;
  return { hanh_dong: c.action, ly_do, gia_tran_noi_bo: tran };
}

const VIEC = {
  SME0517: ["Nộp hồ sơ vay", "Hạn gần nhất, chỉ còn 5 ngày"], SME0144: ["Xin giãn nợ", "Chưa khoản vay nào kịp hạn"],
  SME0312: ["Nộp hồ sơ vay", "Thiếu nhiều nhất trong tuần"], SME0007: ["Xin giãn nợ", "Không nên vay, phải gọi nhà cung cấp"],
  SME0826: ["Xem hạn nộp hồ sơ", "Còn kịp nếu nộp trong tuần"], SME0009: ["Xin giấy còn thiếu", "Thiếu 2 giấy, nộp trễ nhất 18/12"],
  SME1091: ["Nộp hồ sơ vay", "Chỉ xét sản phẩm VPBank"], SME0975: ["Hỏi lịch trả nợ cũ", "Chưa rõ ngày trả gốc"],
};
export const danhSachMau = (ds) => ({ ...ds, khach: ds.khach.map((k) => ({
  ...k, nganh: HO_SO[k.sme_id]?.ho_so.nganh ?? null, viec_can_lam: VIEC[k.sme_id]?.[0] ?? "Không cần làm gì", ly_do_uu_tien: VIEC[k.sme_id]?.[1] ?? null })) });
