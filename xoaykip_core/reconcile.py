"""T042 (FR-026): cảnh báo khi hai nguồn dữ liệu của một hồ sơ lệch nhau, nêu đủ cả hai con số.

Hiện có một cặp: ``working_capital_cases.cong_no_xac_nhan_vnd`` (số lõi dùng cho bao thanh toán) so với tổng hóa
đơn khách đã xác nhận còn phải thu trong ``accounts_receivable``. Các cặp còn lại đã đối chiếu (tiền khả dụng với
số dư tài khoản, doanh thu 12 tháng với doanh thu từng tháng) khớp hoặc chỉ lệch do định nghĩa cột.

Lời cảnh báo chỉ để RM kiểm lại; lõi không tự sửa số nào.
"""
from __future__ import annotations

from .data import to_int
from .ledger import Ledger, Source

TOLERANCE_VND = 1000  # cùng dung sai với luật tham chiếu khi tìm hóa đơn đã xác nhận


def mismatches(ds, sme_id: str, ledger: Ledger, say) -> list[dict]:
    """``say`` là ``guard.Writer`` trên cùng ``ledger``. Trả ``[{noi_dung, so_a, so_b, ma_phep_tinh}]``."""
    while hasattr(ds, "base"):  # tình huống giả định hay lời hứa đã dời số: đối chiếu trên dữ liệu gốc
        ds = ds.base
    on_file = to_int(ds.case(sme_id)["cong_no_xac_nhan_vnd"])
    confirmed = [to_int(r["con_lai_vnd"]) for r in ds.open_receivables(sme_id) if r["xac_nhan_cong_no"] == "1"]
    total = sum(confirmed)
    if abs(on_file - total) < TOLERANCE_VND:
        return []
    case_src = Source("working_capital_cases", sme_id, "cong_no_xac_nhan_vnd")
    ar_src = Source("accounts_receivable", sme_id, "con_lai_vnd, xac_nhan_cong_no")
    ids = {
        "so_a": ledger.put("lech.cong_no_ho_so", on_file, "VND", "công nợ đã xác nhận ghi trong hồ sơ",
                           sources=(case_src,)),
        "so_b": ledger.put("lech.cong_no_hoa_don", total, "VND", "tổng hóa đơn khách đã xác nhận còn phải thu",
                           sources=(ar_src,)),
    }
    ledger.put("lech.so_hoa_don", len(confirmed), "hóa đơn", "số hóa đơn khách đã xác nhận còn phải thu",
               sources=(ar_src,))
    text = say("Công nợ đã xác nhận trong hồ sơ là {lech.cong_no_ho_so:trieu}, còn sổ hóa đơn có "
               "{lech.so_hoa_don} hóa đơn đã xác nhận chưa thu, tổng {lech.cong_no_hoa_don:trieu}. "
               "Lõi tính bao thanh toán theo số trong hồ sơ; RM kiểm lại trước khi trình")
    return [{"noi_dung": text, "so_a": on_file, "so_b": total, "ma_phep_tinh": ids}]
