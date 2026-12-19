"""F2: đồng hồ hạn nộp hồ sơ cho từng kênh vay, theo nhiều cách đếm ngày.

Với mỗi kênh, trả lời: nộp hôm nay (03/12) thì tiền về ngày nào, chậm nhất ngày nào phải bắt
đầu làm giấy, và nếu đã trễ thì cần xin nhà cung cấp giãn tối thiểu bao nhiêu ngày.
"""
from __future__ import annotations

import datetime as dt
from dataclasses import dataclass

from .clock import CLOCKS, Clock
from .data import Dataset
from .reference import Option, options


@dataclass(frozen=True)
class ChannelClock:
    product: str
    clock: str
    clock_label: str
    coverage: float
    missing_docs: int
    doc_delay_days: int  # số ngày bổ sung giấy đã tính (giấy lâu nhất)
    arrival_if_submit_today: dt.date
    deadline: dt.date | None
    latest_start: dt.date | None  # chậm nhất phải bắt đầu (đã tính cả thời gian bổ sung giấy)
    latest_full_submission: dt.date | None  # nếu đủ giấy, chậm nhất phải nộp
    timely: bool
    days_short: int  # số ngày trễ; 0 nếu kịp. Cũng là số ngày tối thiểu cần xin giãn

    def sentence(self) -> str:
        if self.deadline is None:
            return f"{self.product}: không có ngày chi bắt buộc, không bị ép tiến độ ({self.clock_label})."
        if self.timely:
            return (f"{self.product}: kịp. Chậm nhất bắt đầu ngày {self.latest_start:%d/%m}, tiền về "
                    f"{self.arrival_if_submit_today:%d/%m} nếu nộp hôm nay ({self.clock_label}).")
        return (f"{self.product}: trễ {self.days_short} ngày so với hạn {self.deadline:%d/%m}; cần xin nhà cung cấp "
                f"giãn ít nhất {self.days_short} ngày ({self.clock_label}).")


def channel_clocks(ds: Dataset, sme_id: str, clock: Clock, min_coverage: float = 0.0) -> list[ChannelClock]:
    need, opts = options(ds, sme_id, clock=clock)
    codes = [r["ma_ho_so"] for r in ds.missing_docs(sme_id)]
    n_missing, delay = len(codes), clock.docs_delay(codes)
    out = []
    for o in opts:
        if o.coverage < min_coverage:
            continue
        out.append(_clock_of(o, clock, n_missing, delay))
    return sorted(out, key=lambda c: (not c.timely, c.days_short, c.arrival_if_submit_today))


def _clock_of(o: Option, clock: Clock, n_missing: int, delay: int) -> ChannelClock:
    dl = o.deadline
    if dl is None:
        return ChannelClock(o.product, clock.name, clock.label, o.coverage, n_missing, delay, o.arrival, None, None, None,
                            True, 0)
    latest_start = clock.latest_submit(dl, o.disbursement_days, delay)
    latest_full = clock.latest_submit(dl, o.disbursement_days, 0)
    short = max(0, (o.arrival - dl).days)
    return ChannelClock(o.product, clock.name, clock.label, o.coverage, n_missing, delay, o.arrival, dl, latest_start,
                        latest_full, o.timely, short)


def summary(ds: Dataset, sme_id: str, doc_days: dict[str, int] | None = None) -> dict:
    """Một dòng cho mỗi cách đếm: kênh phủ ≥70% sớm nhất có kịp không.
    ``doc_days``: số ngày xử lý từng giấy do RM nhập (không áp cho cách đếm tham chiếu)."""
    out = {}
    for name, base in CLOCKS.items():
        clock = base.with_doc_days(doc_days or {})
        rows = channel_clocks(ds, sme_id, clock, min_coverage=0.70)
        best = rows[0] if rows else None
        out[name] = {
            "cach_dem": clock.label,
            "co_kenh_kip": bool(best and best.timely),
            "kenh_tot_nhat": best.product if best else None,
            "can_xin_gian_toi_thieu_ngay": best.days_short if best else None,
            "cau": best.sentence() if best else "Không có kênh vay nào phủ từ 70% nhu cầu.",
        }
    return out


def no_timely_channel(ds: Dataset, sme_id: str, clock: Clock, min_coverage: float = 0.70) -> bool:
    return not any(c.timely for c in channel_clocks(ds, sme_id, clock, min_coverage))

