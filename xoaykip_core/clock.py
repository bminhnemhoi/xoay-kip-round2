"""Lịch và cách đếm ngày giải ngân.

Mọi mốc tính từ ngày đánh giá 03/12/2026 (D0); tuần 1 là 03–09/12/2026.

Có ba cách đếm ngày tiền vay về. Kết luận "kịp / không kịp" luôn ghi rõ cách đếm
đã dùng (F2), vì câu chuyện của SME0144 đổi theo cách đếm:

* ``THAM_CHIEU``: ngày lịch, đúng như luật tham chiếu của BTC (docs/recommendation-logic.md).
* ``LICH_CO_GIAY``: ngày lịch, cộng thời gian bổ sung khi hồ sơ còn thiếu giấy
  (credit_file_items.trang_thai = 'thieu'). Đây là mặc định của Xoay Kịp vì giấy thiếu là
  dữ kiện có thật trong hồ sơ, không phải giả định. Mặc định mỗi giấy 2 ngày, các giấy làm
  song song nên lấy giấy lâu nhất; RM sửa số ngày từng giấy bằng ``Clock.with_doc_days``.
* ``THAN_TRONG``: ngày làm việc, cộng thời gian bổ sung giấy và một ngày dự phòng.
"""
from __future__ import annotations

import datetime as dt
from dataclasses import dataclass, replace

D0 = dt.date(2026, 12, 3)
HORIZON_WEEKS = 26
HOLIDAYS = frozenset({dt.date(2027, 1, 1)})


def week_start(k: int) -> dt.date:
    """Ngày đầu của tuần k (k bắt đầu từ 1)."""
    return D0 + dt.timedelta(days=7 * (k - 1))


def week_end(k: int) -> dt.date:
    return week_start(k) + dt.timedelta(days=6)


def week_of(d: dt.date) -> int:
    """Tuần chứa ngày d; ngày trước D0 thuộc tuần 0 hoặc âm."""
    return (d - D0).days // 7 + 1


def add_business_days(d: dt.date, n: int) -> dt.date:
    while n > 0:
        d += dt.timedelta(days=1)
        if d.weekday() < 5 and d not in HOLIDAYS:
            n -= 1
    return d


def sub_business_days(d: dt.date, n: int) -> dt.date:
    while n > 0:
        d -= dt.timedelta(days=1)
        if d.weekday() < 5 and d not in HOLIDAYS:
            n -= 1
    return d


def parse(s: str | None) -> dt.date | None:
    return dt.date.fromisoformat(s[:10]) if s else None


DOC_CODES = ("dk_kd", "dk_hkd", "bctc", "sao_ke", "to_khai_thue", "uy_quyen_cic")  # credit_file_items.ma_ho_so


@dataclass(frozen=True)
class Clock:
    name: str
    label: str
    business_days: bool  # đếm ngày làm việc thay vì ngày lịch
    doc_days: int  # số ngày bổ sung mặc định cho mỗi giấy còn thiếu; 0 là không tính giấy
    buffer_days: int  # ngày dự phòng
    cap_week1: bool  # luật tham chiếu: thiếu hụt từ tuần 1 thì hạn chi tối đa 4 ngày
    doc_overrides: tuple[tuple[str, int], ...] = ()  # RM sửa số ngày cho từng giấy

    def with_doc_days(self, days: dict[str, int]) -> "Clock":
        """Bản sao của cách đếm, với số ngày xử lý do RM nhập cho từng giấy (theo ``ma_ho_so``).

        Không áp cho cách đếm tham chiếu, vì luật BTC không tính thời gian bổ sung giấy."""
        if not days or self.doc_days == 0:
            return self
        bad = [k for k in days if k not in DOC_CODES]
        if bad:
            raise ValueError(f"Mã giấy không có trong credit_file_items: {bad}; dùng một trong {DOC_CODES}")
        if any(not isinstance(v, int) or isinstance(v, bool) or v < 0 for v in days.values()):
            raise ValueError("Số ngày xử lý giấy phải là số nguyên không âm")
        merged = {**dict(self.doc_overrides), **days}
        note = ", ".join(f"{k} {v} ngày" for k, v in sorted(merged.items()))
        base = self.label.split("; RM sửa:")[0]
        return replace(self, label=f"{base}; RM sửa: {note}", doc_overrides=tuple(sorted(merged.items())))

    def docs_delay(self, missing_codes: list[str]) -> int:
        """Số ngày bổ sung giấy. Các giấy làm song song, nên lấy giấy lâu nhất, không cộng dồn."""
        if self.doc_days == 0 or not missing_codes:
            return 0
        over = dict(self.doc_overrides)
        return max(over.get(c, self.doc_days) for c in missing_codes)

    def lead_days(self, disbursement_days: int, doc_delay: int) -> int:
        return disbursement_days + doc_delay + self.buffer_days

    def arrival(self, submit: dt.date, disbursement_days: int, doc_delay: int) -> dt.date:
        """Ngày tiền về nếu nộp hồ sơ ngày ``submit``; ``doc_delay`` lấy từ ``docs_delay``."""
        n = self.lead_days(disbursement_days, doc_delay)
        if self.business_days:
            return add_business_days(submit, n)
        return submit + dt.timedelta(days=n)

    def latest_submit(self, deadline: dt.date, disbursement_days: int, doc_delay: int) -> dt.date:
        """Ngày nộp chậm nhất để tiền về không trễ ``deadline``."""
        n = self.lead_days(disbursement_days, doc_delay)
        if self.business_days:
            return sub_business_days(deadline, n)
        return deadline - dt.timedelta(days=n)


THAM_CHIEU = Clock("tham_chieu", "Ngày lịch, như luật tham chiếu BTC", False, 0, 0, True)
LICH_CO_GIAY = Clock("lich_co_giay", "Ngày lịch, cộng 2 ngày nếu hồ sơ còn thiếu giấy", False, 2, 0, True)
THAN_TRONG = Clock("than_trong", "Ngày làm việc, cộng 2 ngày giấy thiếu và 1 ngày dự phòng",
                   True, 2, 1, False)
CLOCKS = {c.name: c for c in (THAM_CHIEU, LICH_CO_GIAY, THAN_TRONG)}
DEFAULT_CLOCK = LICH_CO_GIAY
