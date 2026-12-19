"""F1: dựng lại luật phương án tham chiếu của BTC (docs/recommendation-logic.md).

Luật tham chiếu là thứ giám khảo có thể đối chiếu, nên Xoay Kịp chạy nó trước, rồi mới
chỉ ra mình khác ở đâu và chênh bao nhiêu tiền (xem ``compare``).

Những chỗ tài liệu BTC không nói rõ, đội chọn cách hiểu sau (ghi trong BRD):

* Điểm kỳ hạn (14%): 1 nếu số ngày dùng vốn không quá kỳ hạn, giảm tuyến tính về 0 ở 1,5 lần.
* "Tuần số dư tự vượt mức an toàn trở lại": tuần đầu tiên sau tuần thấp nhất có số dư cuối
  tuần từ mức an toàn trở lên; tính tới ngày đầu tuần đó. Không có tuần nào thì lấy hết 26 tuần.
* Ngày nguồn thu về: phải thu đã xác nhận lấy hóa đơn có số còn lại bằng ``cong_no_xac_nhan_vnd``;
  đơn hàng, chứng từ xuất và sàn lấy ngày thu muộn nhất; vụ mùa lấy ``ngay_thu_vu_du_kien``.
"""
from __future__ import annotations

import datetime as dt
from dataclasses import dataclass, field

from .cash import cash_position
from .clock import D0, THAM_CHIEU, Clock, parse, week_start
from .data import Dataset, to_float, to_int
from .eligibility import evaluate_case
from .ledger import Ledger, Source

RATE_FACTOR = {1: 0.15, 2: 0.55, 3: 0.85, 4: 1.0, 5: 1.0}
YOUNG_YEARS = 3
YOUNG_BONUS = 0.10
MIN_AMOUNT = 50_000_000
MIN_DAYS = 7
FULL_COVER = 0.70
PART_COVER = 0.45
URGENT_DAYS = 4
STRUCTURAL_GAP = -0.005  # biên gộp thấp hơn chi phí vận hành/doanh thu trên 0,5 điểm %
WEIGHTS_NORMAL = (0.34, 0.36, 0.16, 0.14)  # đáp ứng, chi phí, kịp tiến độ, kỳ hạn
WEIGHTS_URGENT = (0.30, 0.16, 0.40, 0.14)
REV_UNSECURED_CAP = 2_000_000_000
REV_SECURED = {"bat_dong_san", "may_moc", "so_tiet_kiem", "hang_ton"}
HORIZON_END = D0 + dt.timedelta(days=182)

# Mã quyết định không phải nhóm sản phẩm
KHONG_CAN_VON = "khong_can_von"
MOT_PHAN = "tai_tro_mot_phan_va_von_chu"
KHONG_DU_DK = "khong_du_dieu_kien_tin_dung"
CO_CAU_LO = "khong_nen_vay_thieu_hut_co_cau"

SOURCE_VALUE_FIELD = {
    "han_muc_hien_huu": "han_muc_chua_dung_vnd",
    "khoan_phai_thu": "cong_no_xac_nhan_vnd",
    "chuoi_cung_ung": "cong_no_xac_nhan_vnd",
    "don_hang": "chi_phi_don_hang_vnd",
    "chung_tu_xuat": "chung_tu_xuat_vnd",
    "san_tmdt": "doanh_thu_san_cho_ve_vnd",
    "tsbd_cung": "gia_tri_tsbd_vnd",
    "hang_ton_hoac_tsbd": "gia_tri_tsbd_vnd",
    "nong_san": "gia_tri_tsbd_vnd",
}


@dataclass(frozen=True)
class Option:
    product: str
    group: str
    provider: str
    source: str
    amount: int
    coverage: float
    rate: float
    fee_pct: float
    start: dt.date  # ngày bắt đầu tính lãi
    end: dt.date  # ngày nguồn trả về
    days: int
    tenor: int
    cost: int
    disbursement_days: int
    arrival: dt.date
    deadline: dt.date | None
    timely: bool
    score: float

    @property
    def unit_cost(self) -> float:
        return self.cost / self.amount


@dataclass
class Decision:
    sme_id: str
    clock: str
    code: str
    need: int
    choice: Option | None
    options: list[Option] = field(default_factory=list)
    structural_override: bool = False

    @property
    def borrows(self) -> bool:
        return self.choice is not None and self.code not in (KHONG_CAN_VON, KHONG_DU_DK, CO_CAU_LO)

    @property
    def capital_cost(self) -> int:
        return self.choice.cost if self.borrows else 0


@dataclass(frozen=True)
class Deadline:
    """Hạn tiền phải về: ngày chi bắt buộc + số ngày chủ doanh nghiệp tự xoay."""

    days_left: int | None  # None: không có ngày chi bắt buộc
    self_rotation: int

    @property
    def date(self) -> dt.date | None:
        if self.days_left is None:
            return None
        return D0 + dt.timedelta(days=self.days_left + self.self_rotation)

    @property
    def urgent(self) -> bool:
        return self.days_left is not None and self.days_left <= URGENT_DAYS and self.self_rotation == 0


def first_negative_week(balances: list[int]) -> int | None:
    return next((k for k, b in enumerate(balances, start=1) if b < 0), None)


def deadline_of(case: dict, balances: list[int], clock: Clock, critical: dt.date | None = ...) -> Deadline:
    crit = parse(case["ngay_chi_trong_yeu"]) if critical is ... else critical
    days = (crit - D0).days if crit else None
    if clock.cap_week1 and first_negative_week(balances) == 1:
        days = URGENT_DAYS if days is None else min(days, URGENT_DAYS)
    return Deadline(days, to_int(case["so_ngay_co_the_tu_xoay"]))


def recovery_date(balances: list[int], buffer: int) -> dt.date:
    t = balances.index(min(balances))
    for k in range(t + 1, len(balances)):
        if balances[k] >= buffer:
            return week_start(k + 1)
    return HORIZON_END


def collection_dates(ds: Dataset, sme_id: str) -> dict[str, dt.date]:
    case = ds.case(sme_id)
    ar = ds.open_receivables(sme_id)
    out: dict[str, dt.date] = {}
    confirmed = to_int(case["cong_no_xac_nhan_vnd"])
    if confirmed > 0:
        hit = [r for r in ar if r["xac_nhan_cong_no"] == "1" and abs(to_int(r["con_lai_vnd"]) - confirmed) < 1000]
        if hit:
            out["khoan_phai_thu"] = out["chuoi_cung_ung"] = parse(hit[0]["ngay_thu_du_kien"])
    orders = ds.financed_orders(sme_id)
    if orders:
        out["don_hang"] = max(parse(r["ngay_thu_tien_du_kien"]) for r in orders)
    export = [r for r in ar if r["bo_chung_tu_xuat"] == "1" and r["ngay_thu_du_kien"]]
    if export:
        out["chung_tu_xuat"] = max(parse(r["ngay_thu_du_kien"]) for r in export)
    market = [r for r in ar if r["phan_loai_khach"] == "san_tmdt" and r["ngay_thu_du_kien"]]
    if market:
        out["san_tmdt"] = max(parse(r["ngay_thu_du_kien"]) for r in market)
    if case["ngay_thu_vu_du_kien"]:
        out["nong_san"] = parse(case["ngay_thu_vu_du_kien"])
    return out


def rate_of(case: dict, p: dict) -> float:
    """Lãi suất minh họa: nội suy trong dải danh mục theo nhóm CIC và tuổi doanh nghiệp."""
    if p["nguon_tai_san"] == "han_muc_hien_huu":
        return to_float(case["lai_suat_han_muc_hien_huu"])
    k = RATE_FACTOR[to_int(case["nhom_no_cic"])]
    if to_float(case["so_nam_hoat_dong"]) < YOUNG_YEARS:
        k += YOUNG_BONUS
    k = min(1.0, k)
    lo, hi = to_float(p["lai_suat_nam_toi_thieu"]), to_float(p["lai_suat_nam_toi_da"])
    return round(lo + (hi - lo) * k, 4)


def amount_cap(case: dict, p: dict) -> float:
    if p["nguon_tai_san"] == "han_muc_hien_huu":
        return float("inf")  # giới hạn bởi hạn mức trống
    if p["ma_san_pham"] == "P-VPB-REV" and case["loai_tsbd"] not in REV_SECURED:
        return REV_UNSECURED_CAP
    return to_float(p["han_muc_toi_da_vnd"])


def source_value(case: dict, p: dict) -> float | None:
    f = SOURCE_VALUE_FIELD.get(p["nguon_tai_san"])
    return to_float(case[f]) if f else None


def tenor_score(days: int, tenor: int) -> float:
    if days <= tenor:
        return 1.0
    return max(0.0, 1 - (days - tenor) / (0.5 * tenor))


def options(ds: Dataset, sme_id: str, balances: list[int] | None = None, *, clock: Clock = THAM_CHIEU,
            critical: dt.date | None = ..., draw_date: dt.date | None = None,
            exclude: tuple[str, ...] = ()) -> tuple[int, list[Option]]:
    """Mọi sản phẩm hợp lệ cho nhu cầu hiện tại. Trả về (nhu cầu, danh sách phương án)."""
    case = ds.case(sme_id)
    pos = cash_position(ds, sme_id)
    b = pos.balances if balances is None else balances
    buffer = pos.buffer
    need = _ceil_million(max(0, buffer - min(b)))
    if need <= 0:
        return 0, []
    dl = deadline_of(case, b, clock, critical)
    weights = WEIGHTS_URGENT if dl.urgent else WEIGHTS_NORMAL
    rec = recovery_date(b, buffer)
    collect = collection_dates(ds, sme_id)
    doc_delay = clock.docs_delay([r["ma_ho_so"] for r in ds.missing_docs(sme_id)])
    out: list[Option] = []
    for v in evaluate_case(ds, sme_id):
        if not v.eligible or v.product in exclude:
            continue
        p = ds.products[v.product]
        sv = source_value(case, p)
        caps = [need, amount_cap(case, p)]
        if sv is not None:
            caps.append(sv * to_float(p["ty_le_ung_truoc"]))
        amount = min(caps)
        if amount < MIN_AMOUNT:
            continue
        n_disb = to_int(p["so_ngay_giai_ngan"])
        start = D0 + dt.timedelta(days=n_disb)
        if draw_date:
            start = max(start, draw_date)
        end = collect.get(p["nguon_tai_san"], rec)
        days = max(MIN_DAYS, (end - start).days)
        tenor = to_int(p["ky_han_toi_da_ngay"])
        if days > 1.5 * tenor:
            continue
        rate = rate_of(case, p)
        fee = to_float(p["phi_khoan_vay_pct"])
        cost = amount * (rate * days / 365 + fee)
        arrival = clock.arrival(D0, n_disb, doc_delay)
        timely = dl.date is None or arrival <= dl.date
        cov = amount / need
        cost_score = min(1.0, max(0.0, (0.10 - cost / amount) / 0.10))
        score = 100 * (weights[0] * min(cov, 1) + weights[1] * cost_score
                       + weights[2] * (1 if timely else 0.15) + weights[3] * tenor_score(days, tenor))
        if days > 1.25 * tenor:
            score -= 25
        out.append(Option(v.product, p["nhom"], p["nha_cung_cap"], p["nguon_tai_san"], int(round(amount)), cov,
                          rate, fee, start, end, days, tenor, int(round(cost)), n_disb, arrival, dl.date,
                          timely, score))
    return need, out


def _ceil_million(x: float) -> int:
    import math
    return int(math.ceil(x / 1_000_000) * 1_000_000)


def _best(opts: list[Option]) -> Option:
    return sorted(opts, key=lambda o: (-round(o.score, 9), o.cost, o.disbursement_days))[0]


def structural_gap(case: dict) -> float:
    return to_float(case["loi_nhuan_gop_pct"]) - to_float(case["chi_phi_van_hanh_tren_doanh_thu"])


def decide(ds: Dataset, sme_id: str, balances: list[int] | None = None, *, clock: Clock = THAM_CHIEU,
           ledger: Ledger | None = None, prefix: str = "tham_chieu", **kw) -> Decision:
    """Chốt quyết định theo bốn bước ở cuối recommendation-logic.md."""
    case = ds.case(sme_id)
    need, opts = options(ds, sme_id, balances, clock=clock, **kw)
    if need <= 0:
        return Decision(sme_id, clock.name, KHONG_CAN_VON, 0, None, [])
    full = [o for o in opts if o.coverage >= FULL_COVER]
    part = [o for o in opts if o.coverage >= PART_COVER]
    if full:
        choice = _best(full)
        code = choice.group
    elif part:
        choice = _best(part)
        code = MOT_PHAN
    else:
        choice, code = None, KHONG_DU_DK
    override = structural_gap(case) < STRUCTURAL_GAP and need > to_int(case["chi_phi_van_hanh_thang_vnd"])
    if override:
        code = CO_CAU_LO
    d = Decision(sme_id, clock.name, code, need, choice, opts, override)
    if ledger is not None and choice is not None:
        _record(ledger, prefix, case, d)
    return d


def _record(led: Ledger, prefix: str, case: dict, d: Decision) -> None:
    o, sme = d.choice, d.sme_id
    prod = Source("financing_products", o.product, "lai_suat_nam_toi_thieu/toi_da, phi_khoan_vay_pct, so_ngay_giai_ngan")
    led.record(f"{prefix}.san_pham", o.product, "", "sản phẩm điểm cao nhất trong nhóm phủ ≥70% nhu cầu",
               sources=(prod,))
    led.record(f"{prefix}.so_tien", o.amount, "VND", "min(nhu cầu, trần sản phẩm, giá trị nguồn × tỷ lệ ứng trước)",
               sources=(prod, Source("working_capital_cases", sme, SOURCE_VALUE_FIELD.get(o.source, "—"))))
    led.record(f"{prefix}.lai_suat_nam", o.rate, "/năm", "nội suy dải lãi theo CIC (0,15/0,55/0,85/1), +0,10 nếu dưới 3 năm",
               sources=(prod, Source("working_capital_cases", sme, "nhom_no_cic, so_nam_hoat_dong")))
    led.record(f"{prefix}.ngay_bat_dau_tinh_lai", o.start.isoformat(), "", "ngày giải ngân (hoặc ngày rút vốn đúng hạn)")
    led.record(f"{prefix}.so_ngay_dung_von", o.days, "ngày", "max(7, ngày nguồn trả về − ngày bắt đầu tính lãi)")
    led.record(f"{prefix}.chi_phi_von", o.cost, "VND", "số tiền × (lãi năm × số ngày / 365 + phí khoản vay)",
               inputs=(f"{prefix}.so_tien", f"{prefix}.lai_suat_nam", f"{prefix}.so_ngay_dung_von"))
