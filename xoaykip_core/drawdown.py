"""F6: rút vốn đúng ngày.

Luật tham chiếu tính lãi từ ngày giải ngân. Nếu hạn mức hoặc khoản vay được giải ngân trước
ngày cần tiền, doanh nghiệp trả lãi cho những ngày tiền nằm yên. Xoay Kịp đề xuất rút vào
đầu tuần đầu tiên số dư xuống dưới mức an toàn, rồi so chi phí với cách tham chiếu.

Giới hạn (ghi trong BRD): với khoản vay món, ngân hàng có thể không cho chọn ngày rút; khi đó
lợi ích là cận trên.
"""
from __future__ import annotations

import datetime as dt
from dataclasses import dataclass

from .cash import cash_position
from .clock import THAM_CHIEU, Clock, week_start
from .data import Dataset
from .ledger import Ledger
from .reference import Decision, decide


@dataclass(frozen=True)
class DrawdownPlan:
    sme_id: str
    need_date: dt.date | None
    reference: Decision
    just_in_time: Decision
    saving: int  # chi phí tham chiếu − chi phí rút đúng ngày, VND

    @property
    def changed_product(self) -> bool:
        a, b = self.reference.choice, self.just_in_time.choice
        return bool(a and b and a.product != b.product)


def need_date(balances: list[int], buffer: int) -> dt.date | None:
    """Đầu tuần đầu tiên số dư cuối tuần xuống dưới mức an toàn."""
    k = next((i for i, b in enumerate(balances, start=1) if b < buffer), None)
    return week_start(k) if k else None


def plan(ds: Dataset, sme_id: str, balances: list[int] | None = None, *, clock: Clock = THAM_CHIEU,
         ledger: Ledger | None = None, **kw) -> DrawdownPlan:
    pos = cash_position(ds, sme_id)
    b = pos.balances if balances is None else balances
    nd = need_date(b, pos.buffer)
    ref = decide(ds, sme_id, b, clock=clock, ledger=ledger, prefix="tham_chieu", **kw)
    jit = decide(ds, sme_id, b, clock=clock, draw_date=nd, ledger=ledger, prefix="rut_dung_ngay", **kw)
    saving = ref.capital_cost - jit.capital_cost if ref.borrows and jit.borrows else 0
    if ledger is not None and jit.borrows:
        ledger.record("rut_dung_ngay.ngay_can_tien", nd.isoformat() if nd else None, "",
                      "đầu tuần đầu tiên số dư cuối tuần dưới mức an toàn")
        ledger.record("rut_dung_ngay.tiet_kiem", saving, "VND",
                      "chi phí vốn tham chiếu (lãi từ ngày giải ngân) − chi phí vốn khi rút đúng ngày cần tiền",
                      inputs=("tham_chieu.chi_phi_von", "rut_dung_ngay.chi_phi_von"))
    return DrawdownPlan(sme_id, nd, ref, jit, saving)
