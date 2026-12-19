"""Mô phỏng xin giãn 0 đến 30 ngày cho màn Kế hoạch (``mo_phong_gian``, Tiến đề xuất ở PR #31).

Với mỗi số ngày ``n``, lõi dời hóa đơn gây thiếu tiền (``phan_tich.nguyen_nhan``) thêm ``n`` ngày, không phụ thu,
rồi tính lại:

* ``so_du``: số dư cuối từng tuần khi chỉ giãn, không vay.
* ``so_du_theo[ma]``: số dư khi giãn rồi vay kênh ``ma``: cộng số tiền vay từ tuần bắt đầu tính lãi đến trước tuần
  nguồn trả về; từ tuần trả thì trừ lãi và phí (gốc đã trả bằng nguồn trả). Kênh và số tiền tính lại theo nhu cầu mới.
* ``goi_y``: kênh hạng cao nhất phủ từ 70% nhu cầu và về kịp hạn mới (cùng luật với ``khuyen_nghi``);
  ``"khong_vay"`` khi chỉ giãn là hết thiếu; ``None`` khi chưa cách nào kịp, hoặc khi kết luận không nên vay.

Đây là phép thử "nếu như", không phải lời hứa của nhà cung cấp: chỉ lời hứa RM đã xác nhận mới vào kế hoạch
(``build(promises=...)``). Không tính vào ``plan_hash``.
"""
from __future__ import annotations

from .cash import cash_position
from .clock import week_of
from .drawdown import need_date
from .options import rank_key
from .overlay import shift_payable
from .reference import FULL_COVER, Option, decide

MAX_DAYS = 30


def _with_loan(balances: list[int], o: Option) -> list[int]:
    a, b = week_of(o.start), week_of(o.end)
    return [x + (o.amount if a <= w < b else 0) - (o.cost if w >= b else 0) for w, x in enumerate(balances, 1)]


def extension_curve(plan, max_days: int = MAX_DAYS) -> list[dict]:
    """``plan``: kết quả ``plan.build``. Rỗng khi không thiếu tiền hoặc không có hóa đơn gây thiếu."""
    data, ds, sme_id, clock = plan.data, plan.view, plan.sme_id, plan.clock_used
    pt = data["phan_tich"]
    cause = pt.get("nguyen_nhan")
    if ds is None or not cause or not pt.get("thieu_tu"):
        return []
    weeks = len(pt["tuan"])
    against = (data.get("co_nen_vay") or {}).get("ket_luan") == "khong_nen_vay"
    out = []
    for n in range(max_days + 1):
        view = shift_payable(ds, sme_id, cause["ma_hoa_don"], n)[0] if n else ds
        pos = cash_position(view, sme_id)
        balances = pos.balances[:weeks]
        theo, pick = {}, None
        if pos.need > 0:
            dec = decide(view, sme_id, clock=clock, draw_date=need_date(pos.balances, pos.buffer))
            ranked = sorted(dec.options, key=rank_key)
            theo = {o.product: _with_loan(balances, o)[:weeks] for o in ranked}
            if not against:
                best = next((o for o in ranked if o.timely and o.coverage >= FULL_COVER), None)
                pick = best.product if best else None
        else:
            pick = "khong_vay"
        out.append({"ngay": n, "goi_y": pick, "nhu_cau": pos.need, "so_du": balances, "so_du_theo": theo})
    return out
