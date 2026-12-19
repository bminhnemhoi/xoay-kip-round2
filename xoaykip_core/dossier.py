"""T061: hướng dẫn chuẩn bị hồ sơ vay (FR-027) và cảnh báo tiền gốc của nợ cũ (FR-028).

Đề Topic 1 (phần thực hành ngân hàng): hồ sơ tín dụng theo Thông tư 39/2016 gồm giấy tờ pháp lý, phương án dùng vốn,
tình hình tài chính, nguồn trả nợ và tài sản bảo đảm; tách phần ngân hàng tự lấy được (sao kê, hóa đơn điện tử,
CIC) khỏi phần khách phải đưa thì đỡ qua lại nhiều lần. Khoản vay thường giải ngân thẳng cho người thụ hưởng (nhà
cung cấp) theo chứng từ.

Trạng thái ``co_san`` / ``thieu`` của ``credit_file_items`` là giả lập của BTC, không phải kết quả thẩm định thật.
Dự báo tuần chỉ có tiền lãi của dư nợ hiện hữu, chưa có tiền gốc; lõi không tự bịa lịch trả gốc, chỉ nêu số dư nợ
và câu RM cần hỏi.
"""
from __future__ import annotations

from .data import to_int
from .deadline import channel_clocks
from .eligibility import HOUSEHOLD
from .ledger import Source
from .options import SOURCE_DOCS, Ctx

CUSTOMER_DOCS = {"dk_kd", "dk_hkd", "bctc", "to_khai_thue"}


def _owner(ctx: Ctx, code: str, providers: set[str]) -> tuple[str, str | None]:
    """Ai lấy giấy này: (``ngan_hang`` hoặc ``khach``, ghi chú)."""
    if code == "sao_ke":
        banks = {a["ngan_hang"] for a in ctx.ds.bank_accounts(ctx.sme_id)}
        if banks & providers:
            return "ngan_hang", "tài khoản thanh toán mở tại ngân hàng cho vay: ngân hàng tự trích"
        return "khach", "tài khoản ở ngân hàng khác: khách xin sao kê, hoặc đồng ý cho ngân hàng lấy qua kết nối"
    if code == "uy_quyen_cic":
        return "khach", "khách ký; có ủy quyền thì ngân hàng tự tra cứu CIC"
    if code in ("dk_kd", "dk_hkd"):
        return "khach", "ngân hàng đối chiếu thêm trên cổng đăng ký kinh doanh quốc gia"
    return "khach", None


def prepare(ctx: Ctx, rec: dict, rows: list[dict]) -> dict | None:
    """Khối ``chuan_bi_ho_so``. ``None`` khi khuyến nghị không có khoản vay."""
    if rec["hanh_dong"] not in ("vay", "gian_no") or rec.get("loai_phuong_an") == "khong_vay":
        return None
    ds, L, say = ctx.ds, ctx.led, ctx.say
    choice = next(r for r in rows if r["ma"] == rec["phuong_an"])
    products = [c["ma"] for c in choice["cac_kenh"]] if choice["loai"] == "vay_ghep" else \
        [choice["kenh"]] if choice["loai"] == "gian_va_vay" else [choice["ma"]]
    providers = {ds.products[p]["nha_cung_cap"] for p in products}
    case = ds.case(ctx.sme_id)
    k = "chuan_bi_ho_so"

    bank, cust, missing = [], [], []
    delay = dict(ctx.clock.doc_overrides)
    latest = None
    clocks = [c for c in channel_clocks(ds, ctx.sme_id, ctx.clock) if c.product in products and c.latest_start]
    if choice["loai"] == "gian_va_vay":
        latest = choice.get("bat_dau_cham_nhat")  # theo hạn mới sau khi giãn
    elif clocks:
        latest = min(c.latest_start for c in clocks)
    if latest:
        L.ensure(f"{k}.bat_dau_cham_nhat", latest.isoformat(), "",
                 f"hạn cần tiền − số ngày giải ngân − ngày bổ sung giấy ({ctx.clock.label})",
                 inputs=("ho_so.ngay_bo_sung_giay",))
    for r in ds.credit_file(ctx.sme_id):
        who, note = _owner(ctx, r["ma_ho_so"], providers)
        item = {"ma": r["ma_ho_so"], "ten": r["ten_ho_so"], "trang_thai": r["trang_thai"], "ghi_chu": note}
        (bank if who == "ngan_hang" else cust).append(item)
        if r["ma_ho_so"] == "uy_quyen_cic" and r["trang_thai"] == "co_san":
            bank.append({"ma": "cic", "ten": "Báo cáo CIC", "trang_thai": "ngan_hang_tra_cuu",
                         "ghi_chu": "tra cứu sau khi khách đồng ý (bước ghi nhận đồng ý của Xoay Kịp)"})
        if r["trang_thai"] == "thieu":
            days = delay.get(r["ma_ho_so"], ctx.clock.doc_days)
            L.put(f"{k}.con_thieu.{r['ma_ho_so']}.so_ngay", days, "ngày",
                  "số ngày xử lý giấy (mặc định của cách đếm, RM sửa được)")
            L.put(f"{k}.con_thieu.{r['ma_ho_so']}.ten", r["ten_ho_so"], "", "tên giấy còn thiếu",
                  sources=(Source("credit_file_items", ctx.sme_id, f"ten_ho_so (ma_ho_so = {r['ma_ho_so']})"),))
            missing.append({"ma": r["ma_ho_so"], "ten": r["ten_ho_so"], "ai_lam": who, "so_ngay": days,
                            "bat_dau_cham_nhat": latest,
                            "ma_phep_tinh": {"so_ngay": f"{k}.con_thieu.{r['ma_ho_so']}.so_ngay"}})
    if to_int(case["co_hoa_don_dien_tu"]):
        bank.append({"ma": "hoa_don_dien_tu", "ten": "Dữ liệu hóa đơn điện tử", "trang_thai": "ngan_hang_tra_cuu",
                     "ghi_chu": "lấy khi khách đồng ý"})
    for p in products:
        doc = SOURCE_DOCS.get(ds.products[p]["nguon_tai_san"])
        if doc and doc not in [c["ten"] for c in cust]:
            cust.append({"ma": f"nguon_{ds.products[p]['nguon_tai_san']}", "ten": doc, "trang_thai": "can_chuan_bi",
                         "ghi_chu": f"theo nguồn tài trợ của {p}"})
    cust.append({"ma": "chung_tu_giai_ngan", "ten": "Hóa đơn hoặc hợp đồng nhà cung cấp làm chứng từ giải ngân",
                 "trang_thai": "can_chuan_bi", "ghi_chu": "tiền vay chuyển thẳng cho nhà cung cấp theo chứng từ"})

    if "phan_tich.nguyen_nhan.ma_hoa_don" in L.entries:
        purpose = say("Trả hóa đơn {phan_tich.nguyen_nhan.ma_hoa_don} của {phan_tich.nguyen_nhan.nha_cung_cap} đến hạn "
                      "{phan_tich.nguyen_nhan.han:ngay}; giải ngân thẳng cho nhà cung cấp theo chứng từ")
    else:
        purpose = "Bù thiếu hụt vốn lưu động trong các tuần số dư dưới mức an toàn"
    names = ", ".join(f"{{{k}.con_thieu.{m['ma']}.ten}}" for m in missing)
    if missing:
        L.ensure(f"{k}.so_giay_thieu", len(missing), "giấy", "số giấy còn thiếu", inputs=("ho_so.so_giay_thieu",))
        cond = say(f"Đủ điều kiện hồ sơ {' + '.join(products)} theo tiêu chí sản phẩm nếu bổ sung {{{k}.so_giay_thieu}} giấy: "
                   f"{names}; chưa phải kết quả thẩm định")
    else:
        cond = f"Đủ điều kiện hồ sơ {' + '.join(products)} theo tiêu chí sản phẩm; chưa phải kết quả thẩm định"
    return {"san_pham": products, "ngan_hang_tu_lay": bank, "khach_dua": cust, "con_thieu": missing,
            "bat_dau_cham_nhat": latest, "muc_dich": purpose, "nguon_tra": rec["nguon_tra"],
            "nguon_tra_du": rec["nguon_tra_du"], "dieu_kien_kem": cond, "ho_kinh_doanh": household(ctx),
            "ma_phep_tinh": {"bat_dau_cham_nhat": f"{k}.bat_dau_cham_nhat"} if latest else {}}


def household(ctx: Ctx) -> dict | None:
    """Hộ kinh doanh thường không lập báo cáo tài chính: nói rõ đang đánh giá bằng gì."""
    case = ctx.ds.case(ctx.sme_id)
    if case["loai_hinh"] != HOUSEHOLD:
        return None
    L, say = ctx.led, ctx.say
    k = "chuan_bi_ho_so.ho_kinh_doanh"
    L.ensure("ho_so.so_thang_lich_su", 12, "tháng", "số tháng lịch sử của doanh thu, EBITDA, lãi đã trả (12/2025–11/2026)",
             sources=(Source("monthly_financials", ctx.sme_id, "thang"),))
    L.ensure(f"{k}.thu_qua_tai_khoan_12_thang", ctx.ds.statement_inflow_12m(ctx.sme_id), "VND",
             "tổng tiền khách trả vào tài khoản 12 tháng qua",
             sources=(Source("bank_transactions", ctx.sme_id, "so_tien_vnd (huong = ghi_co, loai = thu_khach_hang)"),))
    L.ensure(f"{k}.doanh_thu_12_thang", to_int(case["doanh_thu_12_thang_vnd"]), "VND", "doanh thu 12 tháng của hồ sơ",
             sources=(ctx.src("doanh_thu_12_thang_vnd"),))
    basis = [say("Dòng tiền qua tài khoản: khách trả vào {chuan_bi_ho_so.ho_kinh_doanh.thu_qua_tai_khoan_12_thang:trieu} "
                 "trong {ho_so.so_thang_lich_su} tháng, so với doanh thu khai {chuan_bi_ho_so.ho_kinh_doanh.doanh_thu_12_thang:trieu}"),
             "Hóa đơn điện tử (máy tính tiền)" if to_int(case["co_hoa_don_dien_tu"]) else
             "Chưa dùng hóa đơn điện tử: chỉ còn dựa vào sao kê và tờ khai thuế",
             "Tờ khai thuế khoán hoặc kê khai"]
    return {"khong_bao_cao_tai_chinh": True,
            "cach_danh_gia": "Hộ kinh doanh không lập báo cáo tài chính như doanh nghiệp; đánh giá bằng dòng tiền tài "
                             "khoản, hóa đơn điện tử và tờ khai thuế",
            "can_cu": basis}


def principal_warning(ctx: Ctx) -> dict | None:
    """FR-028: dự báo chưa gồm tiền gốc nợ cũ. ``None`` khi không có dư nợ."""
    case = ctx.ds.case(ctx.sme_id)
    debt = to_int(case["du_no_hien_huu_vnd"])
    if debt <= 0:
        return None
    L, say = ctx.led, ctx.say
    interest = sum(to_int(r["so_tien_moi_ky_vnd"]) for r in ctx.ds.recurring(ctx.sme_id) if r["loai"] == "lai_vay")
    L.ensure("no_goc.lai_thang", interest, "VND", "tiền lãi vay mỗi tháng đã nằm trong dự báo",
             sources=(Source("recurring_expenses", ctx.sme_id, "so_tien_moi_ky_vnd (loai = lai_vay)"),))
    text = say("Dự báo đã có tiền lãi khoảng {no_goc.lai_thang:trieu} mỗi tháng nhưng chưa có tiền gốc của dư nợ "
               "{phan_tich.du_no:trieu}. Hỏi khách lịch trả gốc trong {phan_tich.so_tuan_du_bao} tuần tới trước khi chốt "
               "số vay; gốc đến hạn trong kỳ thì nhu cầu thật lớn hơn")
    return {"du_no": debt, "lai_trong_du_bao_thang": interest, "cau_hoi": text,
            "ma_phep_tinh": {"du_no": "phan_tich.du_no", "lai_trong_du_bao_thang": "no_goc.lai_thang"}}
