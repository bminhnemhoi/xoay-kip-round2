"""F3: có nên vay không, bằng năm tín hiệu rủi ro.

Đủ điều kiện hồ sơ (Phụ lục A) chưa có nghĩa là nên vay. Theo AMRO (2023), khoảng 80% SME
Việt Nam có hệ số trả lãi dưới 1,25, nên một ngưỡng đơn lẻ sẽ khuyên gần hết khách không vay.
Xoay Kịp chỉ khuyên "không nên vay" khi có từ ``THRESHOLD`` tín hiệu trở lên; mỗi tín hiệu
kèm con số và nguồn. Đây là khuyến nghị cho RM xem, không phải quyết định tín dụng.
"""
from __future__ import annotations

import datetime as dt
from dataclasses import dataclass, field

from .cash import cash_position
from .clock import D0, parse
from .data import Dataset, to_float, to_int
from .ledger import Ledger, Source
from .reference import HORIZON_END, STRUCTURAL_GAP, recovery_date

THRESHOLD = 2
CIC_FROM = 3  # tín hiệu 5 bật từ nhóm nợ này: nhóm 3 trở lên là nợ xấu (T007, đội đã chốt)


@dataclass(frozen=True)
class Signal:
    code: str
    name: str
    on: bool
    detail: str
    evidence: dict = field(default_factory=dict)


@dataclass(frozen=True)
class GateResult:
    sme_id: str
    signals: list[Signal]
    threshold: int = THRESHOLD

    @property
    def count(self) -> int:
        return sum(s.on for s in self.signals)

    @property
    def advise_against(self) -> bool:
        return self.count >= self.threshold

    @property
    def verdict(self) -> str:
        return "khong_nen_vay" if self.advise_against else "co_the_vay"


def named_inflows(ds: Dataset, sme_id: str, until: dt.date) -> tuple[int, int, int]:
    """Khoản thu có tên từ 03/12 đến ``until``: (hóa đơn khách còn nợ, đơn hàng, tổng)."""
    ar = sum(to_int(r["con_lai_vnd"]) for r in ds.open_receivables(sme_id)
             if r["ngay_thu_du_kien"] and D0 <= parse(r["ngay_thu_du_kien"]) <= until)
    so = sum(max(0, to_int(r["gia_tri_hop_dong_vnd"]) - to_int(r["da_tam_ung_vnd"]))
             for r in ds.financed_orders(sme_id)
             if r["ngay_thu_tien_du_kien"] and D0 <= parse(r["ngay_thu_tien_du_kien"]) <= until)
    return ar, so, ar + so


def evaluate(ds: Dataset, sme_id: str, balances: list[int] | None = None, ledger: Ledger | None = None,
             threshold: int = THRESHOLD, cic_from: int = CIC_FROM) -> GateResult:
    case = ds.case(sme_id)
    pos = cash_position(ds, sme_id)
    b = pos.balances if balances is None else balances
    need = pos.need if balances is None else _need(b, pos.buffer)
    sig: list[Signal] = []

    ebitda, interest = ds.ebitda_12m(sme_id), ds.interest_12m(sme_id)
    on = interest > 0 and ebitda < interest
    sig.append(Signal("icr_duoi_1", "Lời hoạt động không đủ trả lãi nợ cũ", on,
                      f"EBITDA 12 tháng {_m(ebitda)} so với lãi đã trả 12 tháng {_m(interest)}",
                      {"ebitda_12m": ebitda, "lai_12m": interest}))

    gm, opex = to_float(case["loi_nhuan_gop_pct"]), to_float(case["chi_phi_van_hanh_tren_doanh_thu"])
    on = gm - opex < STRUCTURAL_GAP
    sig.append(Signal("lo_co_cau", "Lỗ từ hoạt động chính", on,
                      f"Biên lợi nhuận gộp {_pct(gm)} so với chi phí vận hành {_pct(opex)} doanh thu",
                      {"bien_gop": gm, "chi_phi_van_hanh_tren_doanh_thu": opex}))

    rec = recovery_date(b, pos.buffer)
    recovers = rec < HORIZON_END
    ar, so, named = named_inflows(ds, sme_id, rec)
    on = need > 0 and named < need
    sig.append(Signal("nguon_tra_chua_co_ten", "Chưa có nguồn trả nợ có tên", on,
                      f"Đến {rec:%d/%m/%Y}, hóa đơn khách và đơn hàng có tên cộng lại {_m(named)}, "
                      f"so với nhu cầu vay {_m(need)}",
                      {"den_ngay": rec.isoformat(), "hoa_don_khach": ar, "don_hang": so, "nhu_cau": need}))

    on = need > 0 and not recovers
    sig.append(Signal("khong_tra_noi_goc", "Không trả nổi nợ gốc trong 26 tuần", on,
                      "Sau tuần thấp nhất, số dư không lần nào trở lại mức an toàn trong 26 tuần"
                      if on else f"Số dư trở lại mức an toàn từ {rec:%d/%m/%Y}",
                      {"tuan_thap_nhat": pos.week_of_min if balances is None else b.index(min(b)) + 1,
                       "hoi_phuc": rec.isoformat() if recovers else None}))

    cic, overdue = to_int(case["nhom_no_cic"]), to_int(case["no_qua_han"])
    on = cic >= cic_from or overdue == 1
    sig.append(Signal("cic_hoac_qua_han", f"Nhóm nợ CIC từ {cic_from} hoặc có nợ quá hạn", on,
                      f"Nhóm nợ CIC {cic}, nợ quá hạn {'có' if overdue else 'không'}",
                      {"nhom_no_cic": cic, "no_qua_han": overdue}))

    result = GateResult(sme_id, sig, threshold)
    if ledger is not None:
        src = (Source("monthly_financials", sme_id, "ebitda_vnd"),
               Source("bank_transactions", sme_id, "so_tien_vnd (loai = chi_lai_vay)"),
               Source("working_capital_cases", sme_id, "loi_nhuan_gop_pct, chi_phi_van_hanh_tren_doanh_thu, nhom_no_cic, no_qua_han"),
               Source("accounts_receivable", sme_id, "con_lai_vnd, ngay_thu_du_kien"),
               Source("sales_orders", sme_id, "gia_tri_hop_dong_vnd, da_tam_ung_vnd, ngay_thu_tien_du_kien"))
        ledger.record("cong_vay.so_tin_hieu", result.count, "tín hiệu",
                      f"đếm tín hiệu bật trong 5 tín hiệu; khuyên không vay khi từ {threshold} trở lên", sources=src)
    return result


def _need(b: list[int], buffer: int) -> int:
    import math
    return int(math.ceil(max(0, buffer - min(b)) / 1e6) * 1e6)


def _pct(x: float) -> str:
    return f"{x:.1%}".replace(".", ",")


def _m(x: int) -> str:
    return f"{x / 1e6:,.0f} triệu".replace(",", ".")
