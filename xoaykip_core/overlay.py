"""Một bản nhìn của dataset cho một hồ sơ, sau khi dời một khoản chi hoặc một khoản thu.

Lời hứa giãn nợ đã được RM xác nhận (T031), hay một cách không vay như xin nhà cung cấp trả chậm
hoặc thu tiền khách đúng hạn (T011), đều làm đổi dự báo tuần, ngày đến hạn của hóa đơn và có thể
cả ``ngay_chi_trong_yeu``. Thay vì sửa từng hàm của lõi để nhận số dư mới, ``Overlay`` đứng thay cho
``Dataset``: mọi hàm hiện có (dòng tiền, điều kiện, luật tham chiếu, đồng hồ hạn, cổng vay, đàm phán)
đọc qua nó và tự tính lại trên số đã dời. Dataset gốc vẫn chỉ đọc, không bị ghi.

Giả định: khoản thu, khoản chi được dời nằm sẵn trong dự báo tuần ở đúng tuần của ngày gốc (cùng giả
định với ``negotiation.extend``). Dời thì trừ ở tuần cũ, cộng ở tuần mới; ngoài 26 tuần thì bỏ qua.
"""
from __future__ import annotations

import datetime as dt
from dataclasses import dataclass, replace

from .clock import D0, HORIZON_WEEKS, parse, week_of
from .data import Week, to_int


class Overlay:
    """Thay cho ``Dataset`` khi đọc một hồ sơ; mọi thứ khác chuyển về dataset gốc."""

    def __init__(self, base, sme_id: str, *, weeks: list[Week] | None = None,
                 payables: list[dict] | None = None, receivables: list[dict] | None = None,
                 case: dict | None = None, chi_them: list[dict] | None = None):
        self.base = base
        self.sme_id = sme_id
        self._weeks = weeks
        self._payables = payables
        self._receivables = receivables
        self._case = case
        self.chi_them = chi_them if chi_them is not None else getattr(base, "chi_them", [])  # khoản chi giả định cộng thêm

    def __getattr__(self, name):
        return getattr(self.base, name)

    @property
    def cases(self) -> dict[str, dict]:
        if self._case is None:
            return self.base.cases
        return {**self.base.cases, self.sme_id: self._case}

    def case(self, sme_id: str) -> dict:
        if sme_id == self.sme_id and self._case is not None:
            return self._case
        return self.base.case(sme_id)

    def weeks(self, sme_id: str) -> list[Week]:
        if sme_id == self.sme_id and self._weeks is not None:
            return self._weeks
        return self.base.weeks(sme_id)

    def open_payables(self, sme_id: str) -> list[dict]:
        if sme_id == self.sme_id and self._payables is not None:
            return self._payables
        return self.base.open_payables(sme_id)

    def open_receivables(self, sme_id: str) -> list[dict]:
        if sme_id == self.sme_id and self._receivables is not None:
            return self._receivables
        return self.base.open_receivables(sme_id)


def _reweek(ds, sme_id: str, thu_delta: dict[int, int], chi_delta: dict[int, int]) -> list[Week]:
    """Dự báo tuần mới sau khi cộng ``thu_delta``/``chi_delta`` theo tuần; tính lại số dư cuối tuần."""
    b = to_int(ds.case(sme_id)["tien_kha_dung_vnd"])
    out = []
    for w in ds.weeks(sme_id):
        thu, chi = w.thu + thu_delta.get(w.tuan, 0), w.chi + chi_delta.get(w.tuan, 0)
        b += thu - chi
        out.append(replace(w, thu=thu, chi=chi, so_du_cuoi_dataset=b))
    return out


def _add(d: dict[int, int], week: int, amount: int) -> None:
    if 1 <= week <= HORIZON_WEEKS:
        d[week] = d.get(week, 0) + amount


@dataclass(frozen=True)
class Shift:
    """Một lần dời: hóa đơn nào, từ ngày nào sang ngày nào, cộng thêm bao nhiêu."""

    kind: str  # "chi" (hóa đơn nhà cung cấp) hoặc "thu" (hóa đơn khách)
    ref: str  # bill_id hoặc invoice_id
    party: str  # supplier_id hoặc customer_id (mã, không phải tên)
    old_date: dt.date
    new_date: dt.date
    amount: int
    extra: int = 0  # phụ thu cộng vào khoản chi

    @property
    def days(self) -> int:
        return (self.new_date - self.old_date).days


def shift_payable(ds, sme_id: str, bill_id: str, days: int, surcharge_pct: float = 0.0) -> tuple[Overlay, Shift]:
    """Dời hóa đơn nhà cung cấp ``bill_id`` thêm ``days`` ngày, phụ thu ``surcharge_pct``% trả cùng lúc.

    Cùng phép tính với ``negotiation.extend``: hạn mới = max(hạn cũ, 03/12/2026) + số ngày.
    ``ngay_chi_trong_yeu`` dời theo nếu trùng hạn cũ của hóa đơn."""
    if days < 0:
        raise ValueError("Số ngày giãn phải không âm")
    bills = ds.open_payables(sme_id)
    row = next((r for r in bills if r["bill_id"] == bill_id), None)
    if row is None:
        raise ValueError(f"{bill_id} không phải hóa đơn còn nợ của {sme_id}")
    amount = to_int(row["con_lai_vnd"])
    due = parse(row["han_thanh_toan"])
    new_due = max(due, D0) + dt.timedelta(days=days)
    sur = int(round(amount * surcharge_pct / 100))
    chi: dict[int, int] = {}
    w_old = max(1, week_of(due))
    if w_old <= HORIZON_WEEKS:  # hóa đơn đến hạn ngoài 26 tuần thì không nằm trong dự báo
        _add(chi, w_old, -amount)
        _add(chi, week_of(new_due), amount + sur)
    weeks = _reweek(ds, sme_id, {}, chi)
    new_row = {**row, "han_thanh_toan": new_due.isoformat(), "con_lai_vnd": str(amount + sur)}
    payables = [new_row if r is row else r for r in bills]
    case = ds.case(sme_id)
    if case["ngay_chi_trong_yeu"] and parse(case["ngay_chi_trong_yeu"]) == due:
        case = {**case, "ngay_chi_trong_yeu": new_due.isoformat()}
    shift = Shift("chi", bill_id, row["supplier_id"], max(due, D0), new_due, amount, sur)
    return Overlay(ds, sme_id, weeks=weeks, payables=payables, receivables=ds.open_receivables(sme_id),
                   case=case), shift


def collect_on_due(ds, sme_id: str) -> tuple[Overlay, list[Shift]]:
    """Thu mọi hóa đơn khách đúng hạn hợp đồng thay vì ngày thu dự kiến (thường trễ vài ngày).

    Chỉ dời hóa đơn có ``ngay_thu_du_kien`` sau ``han_thanh_toan`` và từ 03/12/2026 trở đi; ngày mới là
    max(hạn hợp đồng, 03/12/2026). Hóa đơn ngoại tệ không dời (không cộng ngoại tệ vào dự báo VND)."""
    thu: dict[int, int] = {}
    shifts: list[Shift] = []
    rows = []
    for r in ds.open_receivables(sme_id):
        exp, due = parse(r["ngay_thu_du_kien"]), parse(r["han_thanh_toan"])
        foreign = (r.get("ngoai_te") or "VND") != "VND"
        if exp is None or due is None or foreign or exp < D0 or exp <= max(due, D0):
            rows.append(r)
            continue
        new = max(due, D0)
        amount = to_int(r["con_lai_vnd"])
        _add(thu, week_of(exp), -amount)
        _add(thu, week_of(new), amount)
        shifts.append(Shift("thu", r["invoice_id"], r["customer_id"], exp, new, amount))
        rows.append({**r, "ngay_thu_du_kien": new.isoformat()})
    weeks = _reweek(ds, sme_id, thu, {})
    return Overlay(ds, sme_id, weeks=weeks, payables=ds.open_payables(sme_id), receivables=rows,
                   case=ds.case(sme_id)), shifts
