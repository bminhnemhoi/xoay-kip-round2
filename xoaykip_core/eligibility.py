"""Evaluate (phần ràng buộc): 10 điều kiện sản phẩm ở Phụ lục A của đề Topic 1.

Một sản phẩm KHÔNG đủ điều kiện nếu vướng bất kỳ điều kiện nào. Hàm trả về điều
kiện vướng đầu tiên kèm bằng chứng (giá trị trường của hồ sơ và của sản phẩm), để
màn hình RM và lớp giải thích nêu được "vì sao bị loại" mà không phải đoán.

Số tiền và kỳ hạn KHÔNG nằm ở đây: Phụ lục A nói chúng phụ thuộc nhu cầu vốn đội
tự tính và được chấm theo phán đoán, không cố định.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from .data import Dataset, to_float, to_int

HOUSEHOLD = "Hộ kinh doanh"
HARD_COLLATERAL = {"bat_dong_san", "may_moc", "so_tiet_kiem"}
INVENTORY_OR_HARD = HARD_COLLATERAL | {"hang_ton", "hang_ton_kho"}
AGRI_ASSETS = {"dat_nong_nghiep", "kho_nong_san"}

# Trường hồ sơ làm "nguồn tài trợ" cho từng loại nguon_tai_san (điều kiện 9).
SOURCE_FIELD = {
    "han_muc_hien_huu": "han_muc_chua_dung_vnd",
    "khoan_phai_thu": "cong_no_xac_nhan_vnd",
    "chuoi_cung_ung": "cong_no_xac_nhan_vnd",
    "don_hang": "chi_phi_don_hang_vnd",
    "chung_tu_xuat": "chung_tu_xuat_vnd",
    "san_tmdt": "doanh_thu_san_cho_ve_vnd",
    "tsbd_cung": "gia_tri_tsbd_vnd",
    "hang_ton_hoac_tsbd": "gia_tri_tsbd_vnd",
    "nong_san": "gia_tri_tsbd_vnd",
}
UNSECURED = {"tin_chap"}

# Câu lý do viết đúng như cột ly_do của practice_set, để đối chiếu tự động.
REASON = {
    "ok": "Đạt điều kiện hồ sơ",
    "c1_scope": "Sản phẩm ngoài phạm vi tư vấn của hồ sơ",
    "c1_only_household": "Sản phẩm chỉ dành cho hộ kinh doanh",
    "c1_only_business": "Sản phẩm chỉ dành cho doanh nghiệp",
    "c2_overdue": "Đang có nợ quá hạn - kênh không nhận hồ sơ mới",
    "c2_cic": "Nhóm nợ CIC {cic} vượt trần {cap}",
    "c3_age": "Chưa đủ số tháng hoạt động",
    "c4_revenue": "Doanh thu 12 tháng dưới mức tối thiểu",
    "c5_industry": "Sản phẩm không áp dụng cho ngành này",
    "c6_einvoice": "Chưa dùng hóa đơn điện tử",
    "c6_main_bank": "Ngân hàng chính không phải VPBank",
    "c7_scf": "Người mua chưa mở chương trình tài trợ chuỗi",
    "c8_hard": "Thiếu tài sản bảo đảm cứng",
    "c8_inventory": "Không có hàng tồn hoặc tài sản mà sản phẩm nhận",
    "c8_agri": "Không có tài sản nông nghiệp mà sản phẩm nhận",
    "c9_marketplace": ("Doanh thu sàn đang bị giữ nên dùng kênh ứng doanh thu sàn, "
                       "không dùng tín chấp chung"),
    "c9_no_source": "Không có nguồn tài trợ phù hợp với sản phẩm",
    # Practice set ghi điều kiện 10 bằng cùng câu với điều kiện 9.
    "c10_rev": "Không có nguồn tài trợ phù hợp với sản phẩm",
}


@dataclass(frozen=True)
class Verdict:
    sme_id: str
    product: str
    eligible: bool
    condition: int | None  # số điều kiện Phụ lục A bị vướng; None nếu đạt
    code: str
    reason: str
    evidence: dict = field(default_factory=dict)


def _verdict(case: dict, p: dict, cond: int | None, code: str, **evidence) -> Verdict:
    text = REASON[code].format(**evidence) if "{" in REASON[code] else REASON[code]
    return Verdict(case["sme_id"], p["ma_san_pham"], cond is None, cond, code, text, evidence)


def in_scope(case: dict, p: dict) -> bool:
    """Điều kiện 1, phần phạm vi tư vấn (đề mục 5.1)."""
    if case["pham_vi_tu_van"] == "thi_truong":
        return p["pham_vi"] != "tu_van_vpbank"
    return p["nha_cung_cap"] == "VPBank"


def check(case: dict, p: dict) -> Verdict:
    household = case["loai_hinh"] == HOUSEHOLD
    tsbd = case["loai_tsbd"]

    # 1. Phạm vi tư vấn và phân khúc
    if not in_scope(case, p):
        return _verdict(case, p, 1, "c1_scope", pham_vi_tu_van=case["pham_vi_tu_van"],
                        pham_vi=p["pham_vi"], nha_cung_cap=p["nha_cung_cap"])
    if household and p["doi_tuong"] == "doanh_nghiep":
        return _verdict(case, p, 1, "c1_only_business", loai_hinh=case["loai_hinh"])
    if not household and p["doi_tuong"] == "ho_kinh_doanh":
        return _verdict(case, p, 1, "c1_only_household", loai_hinh=case["loai_hinh"])

    # 9a. Định tuyến kênh: tiền sàn đang chờ thì không xét nhóm tín chấp cho nhu cầu này.
    # Practice set kiểm luật này TRƯỚC điều kiện 2 (SME0270, SME0632, SME0728 × P-TCB-OD).
    source = p["nguon_tai_san"]
    marketplace = to_int(case["doanh_thu_san_cho_ve_vnd"])
    if marketplace > 0 and source in UNSECURED:
        return _verdict(case, p, 9, "c9_marketplace", doanh_thu_san_cho_ve=marketplace)

    # 2. CIC và nợ quá hạn
    if to_int(case["no_qua_han"]) == 1:
        return _verdict(case, p, 2, "c2_overdue", no_qua_han=1)
    cic, cap = to_int(case["nhom_no_cic"]), to_int(p["cic_toi_da"])
    if cic > cap:
        return _verdict(case, p, 2, "c2_cic", cic=cic, cap=cap)

    # 3. Thời gian hoạt động
    if (to_float(case["so_thang_hoat_dong"]) < to_float(p["so_thang_hoat_dong_toi_thieu"])
            or to_float(case["so_nam_hoat_dong"]) < to_float(p["so_nam_hoat_dong_toi_thieu"])):
        return _verdict(case, p, 3, "c3_age", so_thang=case["so_thang_hoat_dong"],
                        toi_thieu_thang=p["so_thang_hoat_dong_toi_thieu"],
                        so_nam=case["so_nam_hoat_dong"],
                        toi_thieu_nam=p["so_nam_hoat_dong_toi_thieu"])

    # 4. Doanh thu 12 tháng
    rev, floor = to_int(case["doanh_thu_12_thang_vnd"]), to_int(p["doanh_thu_toi_thieu_vnd"])
    if rev < floor:
        return _verdict(case, p, 4, "c4_revenue", doanh_thu=rev, toi_thieu=floor)

    # 5. Ngành
    if p["nganh_ap_dung"] != "all" and case["ma_nganh"] not in p["nganh_ap_dung"].split("|"):
        return _verdict(case, p, 5, "c5_industry", ma_nganh=case["ma_nganh"],
                        nganh_ap_dung=p["nganh_ap_dung"])

    # 6. Điều kiện riêng của hai sản phẩm VPBank
    if p["ma_san_pham"] == "P-VPB-OD-HDDT" and to_int(case["co_hoa_don_dien_tu"]) == 0:
        return _verdict(case, p, 6, "c6_einvoice", co_hoa_don_dien_tu=0)
    if p["ma_san_pham"] == "P-VPB-LIMIT" and case["ngan_hang_chinh"] != "VPBank":
        return _verdict(case, p, 6, "c6_main_bank", ngan_hang_chinh=case["ngan_hang_chinh"])

    # 7. Chương trình chuỗi cung ứng
    if to_int(p["yeu_cau_chuong_trinh_scf"]) == 1 and to_int(case["co_chuong_trinh_chuoi"]) == 0:
        return _verdict(case, p, 7, "c7_scf", co_chuong_trinh_chuoi=0)

    # 8. Tài sản bảo đảm theo yêu cầu
    need = p["yeu_cau_tsbd"]
    if need == "cung" and tsbd not in HARD_COLLATERAL:
        return _verdict(case, p, 8, "c8_hard", loai_tsbd=tsbd)
    if need == "hang_ton" and tsbd not in INVENTORY_OR_HARD:
        return _verdict(case, p, 8, "c8_inventory", loai_tsbd=tsbd)
    if need == "dat_nong_nghiep" and tsbd not in AGRI_ASSETS:
        return _verdict(case, p, 8, "c8_agri", loai_tsbd=tsbd)

    # 9. Nguồn tài trợ khớp với sản phẩm
    if marketplace > 0 and source == "khoan_phai_thu":
        # Bao thanh toán không nhận phải thu của sàn: practice set ghi là "không có nguồn".
        return _verdict(case, p, 9, "c9_no_source", nguon=source,
                        truong="doanh_thu_san_cho_ve_vnd", gia_tri=marketplace)
    if source in SOURCE_FIELD:
        value = to_int(case[SOURCE_FIELD[source]])
        if value <= 0:
            return _verdict(case, p, 9, "c9_no_source", nguon=source,
                            truong=SOURCE_FIELD[source], gia_tri=value)

    # 10. Vay tuần hoàn tín chấp có điều kiện
    if p["ma_san_pham"] == "P-VPB-REV":
        secured = tsbd in INVENTORY_OR_HARD
        strong = to_int(case["nhom_no_cic"]) == 1 and rev >= 20_000_000_000
        if not (secured or strong):
            return _verdict(case, p, 10, "c10_rev", loai_tsbd=tsbd,
                            nhom_no_cic=to_int(case["nhom_no_cic"]), doanh_thu=rev)

    return _verdict(case, p, None, "ok")


def evaluate_case(ds: Dataset, sme_id: str, scope_only: bool = True) -> list[Verdict]:
    """Xét mọi sản phẩm; mặc định chỉ trả các sản phẩm trong phạm vi tư vấn."""
    case = ds.case(sme_id)
    products = ds.products.values()
    if scope_only:
        products = [p for p in products if in_scope(case, p)]
    return [check(case, p) for p in products]
