"""Gói mọi phần của lõi thành một kế hoạch cho một hồ sơ, kèm sổ phép tính.

Đây là đầu ra mà giao diện (luồng C) và bộ đọc tin (luồng B) dùng. ``to_dict`` trả về dữ liệu
JSON được: mọi số tiền là VND nguyên, mọi ngày là ISO.
"""
from __future__ import annotations

import dataclasses
import datetime as dt

from .cash import cash_position
from .clock import DEFAULT_CLOCK, Clock
from .compare import compare
from .data import Dataset
from .deadline import channel_clocks, summary as deadline_summary
from .drawdown import plan as drawdown_plan
from .eligibility import evaluate_case
from .gate import CIC_FROM, evaluate as gate
from .ledger import Ledger
from .negotiation import advise, draft_ask, record as record_negotiation


@dataclasses.dataclass
class Plan:
    sme_id: str
    clock: str
    data: dict
    ledger: Ledger


def build(ds: Dataset, sme_id: str, clock: Clock = DEFAULT_CLOCK, *, cic_from: int = CIC_FROM,
          doc_days: dict[str, int] | None = None) -> Plan:
    """``cic_from``: tín hiệu CIC của F3 bật từ nhóm nợ này. ``doc_days``: số ngày RM nhập cho từng giấy."""
    clock = clock.with_doc_days(doc_days or {})
    led = Ledger(sme_id)
    case = ds.case(sme_id)
    pos = cash_position(ds, sme_id, ledger=led)
    data: dict = {
        "sme_id": sme_id,
        "ngay_danh_gia": "2026-12-03",
        "cach_dem_ngay": clock.name,
        "nhan_cach_dem": clock.label,
        "so_ngay_giay_rm_nhap": dict(clock.doc_overrides),
        "cic_tu_nhom": cic_from,
        "ho_so": {k: case[k] for k in ("loai_hinh", "nganh", "pham_vi_tu_van", "nhom_no_cic", "ngay_chi_trong_yeu",
                                       "so_ngay_co_the_tu_xoay")},
        "dong_tien": {
            "so_du_cuoi_tuan": pos.balances,
            "so_du_thap_nhat": pos.min_balance,
            "tuan_thap_nhat": pos.week_of_min,
            "tuan_am_dau_tien": pos.first_negative_week,
            "muc_an_toan": pos.buffer,
            "nhu_cau_von": pos.need,
        },
        "san_pham": [dataclasses.asdict(v) for v in evaluate_case(ds, sme_id)],
        "giay_thieu": [{"ma": r["ma_ho_so"], "ten": r["ten_ho_so"]} for r in ds.missing_docs(sme_id)],
    }
    if pos.need == 0:
        data["ket_luan"] = "khong_can_von"
        return Plan(sme_id, clock.name, _jsonable(data), led)

    dd = drawdown_plan(ds, sme_id, ledger=led)
    g = gate(ds, sme_id, ledger=led, cic_from=cic_from)
    data["tham_chieu"] = _decision(dd.reference)
    data["rut_dung_ngay"] = {**_decision(dd.just_in_time), "ngay_can_tien": dd.need_date, "tiet_kiem": dd.saving}
    data["co_nen_vay"] = {"ket_luan": g.verdict, "so_tin_hieu": g.count, "nguong": g.threshold,
                          "tin_hieu": [dataclasses.asdict(s) for s in g.signals]}
    data["dong_ho_han"] = {
        "tom_tat": deadline_summary(ds, sme_id, doc_days),
        "kenh": [dataclasses.asdict(c) for c in channel_clocks(ds, sme_id, clock)],
    }
    adv = advise(ds, sme_id, 30, 0.0, clock=clock)
    if adv.ceiling is not None:
        record_negotiation(led, sme_id, adv)
    data["dam_phan"] = {"loi_khuyen_30_ngay_0pct": _advice(adv)}
    ask = draft_ask(ds, sme_id, led, clock=clock) if adv.action not in ("chuyen_rm", "khong_can_gian") else None
    if ask is not None:
        data["dam_phan"]["tin_xin_gian"] = {"van_ban": ask.text, "hop_le": ask.ok, "vi_pham": ask.violations,
                                            "ma_phep_tinh": ask.used}
    data["so_voi_tham_chieu"] = [dataclasses.asdict(r) for r in compare(ds, sme_id, clock, cic_from)]
    return Plan(sme_id, clock.name, _jsonable(data), led)


def _decision(d) -> dict:
    out = {"ma_quyet_dinh": d.code, "nhu_cau": d.need, "co_vay": d.borrows}
    if d.choice is not None:
        out["phuong_an"] = dataclasses.asdict(d.choice)
    return out


def _advice(a) -> dict:
    out = {k: v for k, v in dataclasses.asdict(a).items() if k != "ceiling"}
    if a.ceiling is not None:
        c = a.ceiling
        out["gia_tran_noi_bo"] = {"vnd": c.vnd, "pct": round(c.pct, 3), "lai_nam_tuong_duong_pct": round(c.annual_pct, 2),
                                  "chi_phi_vay_khong_gian": c.cost_now, "chi_phi_vay_sau_gian": c.cost_after,
                                  "bien_gop_lo_hang": c.lot_margin, "ngay_cau_noi": c.bridge_days,
                                  "ma_hoa_don": c.bill.bill_id}
    return out


def _jsonable(x):
    if isinstance(x, dict):
        return {k: _jsonable(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [_jsonable(v) for v in x]
    if isinstance(x, (dt.date, dt.datetime)):
        return x.isoformat()
    if isinstance(x, float) and x != x:
        return None
    return x

