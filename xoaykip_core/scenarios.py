"""T041 (FR-025): hai tình huống xấu để RM thử trước khi duyệt.

``apply`` trả về một bản nhìn của dataset (``overlay.Overlay``) đã đổi tiền khách trả; ``plan.build`` tính lại mọi
thứ trên đó. Dataset gốc không bị ghi.

* ``tre_1_tuan``: mọi hóa đơn khách còn phải thu về trễ thêm 7 ngày.
* ``chi_tra_mot_nua``: mỗi hóa đơn đó chỉ về một nửa; phần còn lại không về trong 26 tuần dự báo. Công nợ đã xác
  nhận của hồ sơ cũng giảm một nửa, vì ngân hàng chỉ nên ứng trên tiền còn trông đợi được.

Chỉ đổi hóa đơn khách bằng VND có ngày thu dự kiến từ 03/12/2026. Dự báo tuần có thể thu ít hơn tổng hóa đơn
đến hạn trong tuần, nên số tiền dời hay mất của một tuần không vượt quá số thu dự báo của tuần đó (số thu không
bao giờ âm). Đơn hàng và doanh thu bán mới trong dự báo giữ nguyên.
"""
from __future__ import annotations

import datetime as dt

from .clock import D0, parse, week_of
from .data import to_int
from .overlay import Overlay, _add, _reweek

TINH_HUONG = ("tre_1_tuan", "chi_tra_mot_nua")


def apply(ds, sme_id: str, ten: str) -> Overlay:
    if ten not in TINH_HUONG:
        raise ValueError(f"Tình huống phải là một trong {TINH_HUONG}, nhận {ten!r}")
    thu: dict[int, int] = {}
    left = {w.tuan: w.thu for w in ds.weeks(sme_id)}  # số thu dự báo còn có thể dời khỏi từng tuần
    rows = []
    for r in ds.open_receivables(sme_id):
        exp = parse(r["ngay_thu_du_kien"])
        if exp is None or exp < D0 or (r.get("ngoai_te") or "VND") != "VND":
            rows.append(r)
            continue
        amount, week = to_int(r["con_lai_vnd"]), week_of(exp)
        gone = min(amount if ten == "tre_1_tuan" else amount - amount // 2, left.get(week, 0))
        if gone:
            left[week] -= gone
            _add(thu, week, -gone)
        if ten == "tre_1_tuan":
            new = exp + dt.timedelta(days=7)
            _add(thu, week_of(new), gone)
            rows.append({**r, "ngay_thu_du_kien": new.isoformat()})
        else:
            rows.append({**r, "con_lai_vnd": str(amount // 2)})
    case = ds.case(sme_id)
    if ten == "chi_tra_mot_nua" and to_int(case["cong_no_xac_nhan_vnd"]):
        case = {**case, "cong_no_xac_nhan_vnd": str(to_int(case["cong_no_xac_nhan_vnd"]) // 2)}
    return Overlay(ds, sme_id, weeks=_reweek(ds, sme_id, thu, {}), payables=ds.open_payables(sme_id),
                   receivables=rows, case=case)
