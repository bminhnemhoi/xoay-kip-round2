"""Forecast: vị thế tiền tham chiếu theo Phụ lục A của đề Topic 1.

    Tuần 1 = 03–09/12/2026; B(0) = tien_kha_dung_vnd
    B(k) = B(k−1) + thu_ky_vong_vnd(k) − chi_ky_vong_vnd(k),  k = 1..26
    Thiếu hụt bắt đầu ở tuần đầu tiên có B(k) < 0.

Đề mục 6.2 bắt buộc tách "số thiếu thực tế" khỏi "mức đệm của đội". Vì vậy module
trả về hai con số riêng: ``thieu_thuc_te`` (= −min B(k), nếu âm) và ``nhu_cau``
(= đưa số dư thấp nhất lên tới mức đệm). Mức đệm mặc định lấy theo luật tham chiếu
trong docs/recommendation-logic.md; đội có thể đổi và phải ghi lý do trong BRD.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

from .data import Dataset, to_int
from .ledger import Ledger, Source

MIN_BUFFER_VND = 30_000_000
BUFFER_DAYS_OF_OPEX = 14  # 14/30 chi phí vận hành tháng


@dataclass(frozen=True)
class BufferRule:
    """Quy tắc mức đệm an toàn. Mặc định = luật tham chiếu của BTC."""

    days_of_opex: int = BUFFER_DAYS_OF_OPEX
    floor_vnd: int = MIN_BUFFER_VND

    def describe(self) -> str:
        return (f"max({self.days_of_opex}/30 × chi phí vận hành tháng, "
                f"{self.floor_vnd:,} VND), làm tròn tới nghìn")


@dataclass
class CashPosition:
    sme_id: str
    balances: list[int]  # B(1)..B(26)
    min_balance: int
    week_of_min: int  # tuần đầu tiên đạt số dư thấp nhất
    first_negative_week: int | None
    negative_weeks: list[int]
    first_episode: tuple[int, int] | None  # (tuần bắt đầu, tuần kết thúc) của đợt âm đầu
    buffer: int
    weeks_below_buffer: list[int]
    factual_deficit: int  # 0 nếu không âm
    need: int  # làm tròn lên triệu
    ledger: Ledger

    @property
    def has_shortage(self) -> bool:
        return self.first_negative_week is not None

    @property
    def first_episode_weeks(self) -> int:
        if not self.first_episode:
            return 0
        return self.first_episode[1] - self.first_episode[0] + 1


def _round_thousand(x: float) -> int:
    # Python round() làm tròn kiểu ngân hàng; dùng nửa-lên cho tiền.
    return int(math.floor(x / 1000 + 0.5) * 1000)


def _ceil_million(x: float) -> int:
    return int(math.ceil(x / 1_000_000) * 1_000_000)


def cash_position(ds: Dataset, sme_id: str, rule: BufferRule = BufferRule(),
                  ledger: Ledger | None = None) -> CashPosition:
    case = ds.case(sme_id)
    weeks = ds.weeks(sme_id)
    if [w.tuan for w in weeks] != list(range(1, 27)):
        raise ValueError(f"{sme_id}: dự báo tuần không đủ 26 tuần liên tục")
    led = ledger or Ledger(sme_id)

    b0 = to_int(case["tien_kha_dung_vnd"])
    led.record("tien_dau_ky", b0, "VND", "B(0) = tiền khả dụng ngày 03/12/2026",
               sources=(Source("working_capital_cases", sme_id, "tien_kha_dung_vnd"),))

    balances: list[int] = []
    b = b0
    for w in weeks:
        b += w.thu - w.chi
        balances.append(b)
        if b != w.so_du_cuoi_dataset:
            raise ValueError(f"{sme_id} tuần {w.tuan}: B(k) tự tính {b} khác so_du_cuoi_vnd "
                             f"{w.so_du_cuoi_dataset}")

    min_b = min(balances)
    week_min = balances.index(min_b) + 1
    neg = [k for k, x in enumerate(balances, start=1) if x < 0]
    first_neg = neg[0] if neg else None
    episode = None
    if first_neg:
        end = first_neg
        while end < 26 and balances[end] < 0:  # balances[end] là B(end+1)
            end += 1
        episode = (first_neg, end)

    forecast_src = Source("weekly_cashflow_forecast", sme_id, "thu_ky_vong_vnd, chi_ky_vong_vnd")
    led.record("so_du_thap_nhat", min_b, "VND",
               "min B(k), k=1..26; B(k) = B(k−1) + thu(k) − chi(k)",
               inputs=("tien_dau_ky",), sources=(forecast_src,))
    led.record("tuan_so_du_thap_nhat", week_min, "tuần",
               "tuần đầu tiên B(k) đạt số dư thấp nhất", inputs=("so_du_thap_nhat",))
    led.record("tuan_am_dau_tien", first_neg, "tuần",
               "tuần đầu tiên B(k) < 0 (None nếu không âm)",
               inputs=("tien_dau_ky",), sources=(forecast_src,))
    led.record("so_tuan_am_dot_dau", episode[1] - episode[0] + 1 if episode else 0, "tuần",
               "số tuần liên tiếp B(k) < 0 kể từ tuần âm đầu tiên",
               inputs=("tuan_am_dau_tien",))

    opex = to_int(case["chi_phi_van_hanh_thang_vnd"])
    buffer = _round_thousand(max(rule.days_of_opex / 30 * opex, rule.floor_vnd))
    led.record("chi_phi_van_hanh_thang", opex, "VND", "chi phí vận hành một tháng",
               sources=(Source("working_capital_cases", sme_id, "chi_phi_van_hanh_thang_vnd"),))
    led.record("muc_dem_an_toan", buffer, "VND", rule.describe(),
               inputs=("chi_phi_van_hanh_thang",))

    deficit = max(0, -min_b)
    need = _ceil_million(max(0, buffer - min_b))
    led.record("thieu_thuc_te", deficit, "VND",
               "max(0, −số dư thấp nhất): phần âm thật, chưa cộng mức đệm",
               inputs=("so_du_thap_nhat",))
    led.record("nhu_cau_von", need, "VND",
               "làm tròn lên triệu của max(0, mức đệm − số dư thấp nhất)",
               inputs=("muc_dem_an_toan", "so_du_thap_nhat"))

    below = [k for k, x in enumerate(balances, start=1) if x < buffer]
    return CashPosition(sme_id, balances, min_b, week_min, first_neg, neg, episode,
                        buffer, below, deficit, need, led)
