"""T033: soạn câu hỏi lại nhà cung cấp khi tin chưa rõ. Chỉ hỏi điều còn thiếu, qua ``guard``.

Câu hỏi là mẫu cố định, không do mô hình viết: mọi số đi qua sổ phép tính. RM xem rồi mới gửi.
"""
from __future__ import annotations

import re

from xoaykip_ai.reader import DEPOSIT, fee_is_range, mentions_fee, says_free
from xoaykip_core import guard
from xoaykip_core.data import Dataset
from xoaykip_core.intake import fold, pct_values
from xoaykip_core.ledger import Ledger, Source
from xoaykip_core.negotiation import find_bill


def question(ds: Dataset, sme_id: str, message: str, payload: dict, ledger: Ledger) -> guard.GuardResult | None:
    """``payload`` là 7 trường của bộ đọc. Trả ``None`` khi không có gì phải hỏi."""
    bill = find_bill(ds, sme_id, payload["ma_hoa_don"])
    kind, sure = payload["loai_tra_loi"], payload["do_chac"] == "chac"
    if bill is None or (sure and kind != "hoi_lai"):
        return None
    days, pct = payload["ngay_gian_them"], payload["phu_phi_pct"]
    seen = pct_values(re.sub(DEPOSIT, " ", fold(message)), bill.amount)  # "không tính phí" đọc ra {0}
    fee_clear = not fee_is_range(message) and (pct is not None or len(seen) == 1
                                               or says_free(message) and not mentions_fee(message))
    fee_said = bool(seen) or fee_is_range(message) or mentions_fee(message)

    src = Source("accounts_payable", bill.bill_id, "ten_nha_cung_cap, con_lai_vnd")
    ledger.record("hoi.nha_cung_cap", bill.supplier, "", "tên nhà cung cấp của hóa đơn", sources=(src,))
    ledger.record("hoi.ma_hoa_don", bill.bill_id, "", "hóa đơn đang đàm phán", sources=(src,))
    ledger.record("hoi.hoa_don", bill.amount, "VND", "số còn nợ của hóa đơn", sources=(src,))
    asks = []
    if days is None:
        asks.append("anh/chị cho bên em chậm thêm được bao nhiêu ngày")
    else:
        ledger.record("hoi.ngay", days, "ngày", "số ngày nhà cung cấp nói trong tin, chưa xác nhận")
        if fee_clear or not fee_said:  # không vướng ở phụ thu: cái chưa chắc là thời hạn
            asks.append("anh/chị chốt giúp em là chậm thêm {hoi.ngay} ngày đúng không")
    if not fee_clear and (days is None or fee_said):
        asks.append("có phụ thu không, nếu có thì mức bao nhiêu")
    elif not asks:
        return None
    template = ("Chào anh/chị {hoi.nha_cung_cap}, về hóa đơn {hoi.ma_hoa_don} trị giá {hoi.hoa_don:trieu}: "
                + ", và ".join(asks) + " ạ?")
    return guard.render(template, ledger)
