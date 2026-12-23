"""F4: tính chi phí của lời đề nghị giãn nợ, giá trần và câu trả giá mặc định.

Giãn nợ là cầu nối mua thời gian, không thay cho khoản vay. Câu hỏi lõi trả lời: với lời đề
nghị "giãn E ngày, phụ thu s%", doanh nghiệp nên nhận, trả giá hay từ chối và vay đúng ngày?

* Hóa đơn được giãn: hóa đơn nhà cung cấp còn nợ có hạn trùng ``ngay_chi_trong_yeu`` (lớn nhất);
  không có thì lấy hóa đơn còn nợ lớn nhất.
* Chi phí so sánh luôn là khoản vay **rút đúng ngày** (F6), không phải cách tham chiếu.
* Giá trần (VND) là mức phụ thu tối đa mà giãn vẫn không đắt hơn cách khác (căn cứ "cầu nối", T009):
  - cầu nối k = số ngày giãn ít nhất để có kênh vay về kịp (k = 0 nếu bây giờ đã kịp);
  - k = 0 (đang có kênh nhanh kịp hạn): chi phí kênh đó − chi phí vay sau khi giãn (chênh lãi × ngày + chênh phí);
  - k > 0 (chưa kênh nào kịp), giãn từ k ngày: toàn bộ chi phí khoản vay sau k ngày, tức khoản vay mà phần giãn
    cứu được. Không trả nhà cung cấp nhiều hơn trả bên cho vay, và không lấy cả biên gộp lô làm giá của vài ngày;
  - giãn hết vẫn chưa kịp: biên gộp lô hàng − chi phí vay sau khi giãn (khi đó lời khuyên là xin thêm ngày).
  Mọi trường hợp không vượt biên gộp lô hàng − chi phí vay sau khi giãn.
  Biên gộp lô hàng = giá trị hóa đơn × g / (1 − g), với g là biên lợi nhuận gộp (README dataset:
  lợi ích = biên gộp của doanh thu sẽ mất).
* Giá trần là mức đi tối đa nội bộ, không bao giờ đưa vào tin gửi nhà cung cấp.
"""
from __future__ import annotations

import datetime as dt
import math
from dataclasses import dataclass

from .cash import cash_position
from .clock import D0, DEFAULT_CLOCK, HORIZON_WEEKS, Clock, parse, week_of
from .data import Dataset, to_float, to_int
from .drawdown import need_date
from .ledger import Ledger, Source
from .reference import CO_CAU_LO, FULL_COVER, KHONG_DU_DK, Decision, decide

DEFAULT_ASK_DAYS = 30
DEFAULT_ASK_PCT = 0.0
FALLBACK_PCT = 0.5


@dataclass(frozen=True)
class Bill:
    bill_id: str
    supplier: str
    due: dt.date
    amount: int


@dataclass(frozen=True)
class Extension:
    bill: Bill
    days: int
    surcharge_pct: float  # phần trăm, 1.0 = 1%
    new_due: dt.date
    balances: list[int]
    critical: dt.date | None
    surcharge_vnd: int


@dataclass(frozen=True)
class Ceiling:
    sme_id: str
    bill: Bill
    days: int
    clock: str
    cost_now: int  # chi phí vay rút đúng ngày nếu không giãn
    timely_now: bool  # bây giờ có kênh vay kịp hạn không
    cost_after: int  # chi phí vay rút đúng ngày sau khi giãn (0 nếu hết cần vay)
    still_short_after: bool  # giãn rồi vẫn không có kênh kịp: số ngày chưa đủ
    lot_margin: int
    vnd: int
    bridge_days: int | None  # số ngày giãn ít nhất để khoản vay về kịp; None: giãn hết vẫn chưa kịp
    own_days: int  # số ngày khách tự xoay được

    @property
    def pct(self) -> float:
        return 100 * self.vnd / self.bill.amount if self.bill.amount else 0.0

    @property
    def annual_pct(self) -> float | None:
        """Lãi năm tương đương của phụ thu s cho d ngày: s/(1−s) × 365/d.

        None khi số ngày giãn không vượt số ngày cầu nối: cả trần là giá của việc kịp hạn, quy ra lãi năm thì
        1 ngày thành vài nghìn %/năm."""
        if self.bridge_days is None or 0 < self.days <= self.bridge_days:
            return None
        return annual_equivalent(self.pct, self.days)


@dataclass(frozen=True)
class OfferAdvice:
    action: str  # nhan / tra_gia / tu_choi_va_vay / chua_du_ngay / khong_can_gian
    reason: str
    offer_days: int
    offer_pct: float
    surcharge_vnd: int
    ceiling: Ceiling | None
    counter_days: int | None = None  # câu xin mặc định
    counter_pct: float | None = None
    fallback_pct: float | None = None  # mức lùi nếu nhà cung cấp từ chối câu xin


def annual_equivalent(pct: float, days: int) -> float:
    s = pct / 100
    if days <= 0 or s >= 1:
        return math.inf
    return 100 * s / (1 - s) * 365 / days


def key_bill(ds: Dataset, sme_id: str) -> Bill | None:
    bills = ds.open_payables(sme_id)
    if not bills:
        return None
    crit = ds.case(sme_id)["ngay_chi_trong_yeu"]
    same = [r for r in bills if r["han_thanh_toan"] == crit]
    r = max(same or bills, key=lambda r: to_int(r["con_lai_vnd"]))
    return _bill(r)


def find_bill(ds: Dataset, sme_id: str, bill_id: str) -> Bill | None:
    r = next((r for r in ds.open_payables(sme_id) if r["bill_id"] == bill_id), None)
    return _bill(r) if r else None


def _bill(r: dict) -> Bill:
    return Bill(r["bill_id"], r["ten_nha_cung_cap"], parse(r["han_thanh_toan"]), to_int(r["con_lai_vnd"]))


def extend(ds: Dataset, sme_id: str, bill: Bill, days: int, surcharge_pct: float = 0.0) -> Extension:
    """Dời hóa đơn ``bill`` thêm ``days`` ngày, phụ thu trả cùng lúc trả hóa đơn."""
    case = ds.case(sme_id)
    weeks = ds.weeks(sme_id)
    outs = [w.chi for w in weeks]
    ins = [w.thu for w in weeks]
    due = max(bill.due, D0)
    new_due = due + dt.timedelta(days=days)
    sur = int(round(bill.amount * surcharge_pct / 100))
    w = max(1, week_of(bill.due))
    w2 = week_of(new_due)
    if w <= HORIZON_WEEKS:  # hóa đơn đến hạn ngoài 26 tuần thì không nằm trong dự báo
        outs[w - 1] -= bill.amount
        if w2 <= HORIZON_WEEKS:
            outs[w2 - 1] += bill.amount + sur
    b, out = to_int(case["tien_kha_dung_vnd"]), []
    for i, o in zip(ins, outs):
        b += i - o
        out.append(b)
    crit = parse(case["ngay_chi_trong_yeu"])
    new_crit = new_due if crit and crit == bill.due else crit
    return Extension(bill, days, surcharge_pct, new_due, out, new_crit, sur)


def _jit(ds: Dataset, sme_id: str, balances: list[int], clock: Clock, critical=...) -> Decision:
    buffer = cash_position(ds, sme_id).buffer
    return decide(ds, sme_id, balances, clock=clock, critical=critical, draw_date=need_date(balances, buffer))


def _reaches(dec: Decision) -> bool:
    """Có kênh kịp hạn phủ từ 70% nhu cầu (cùng ngưỡng với phương án "giãn rồi vay")."""
    return dec.choice is not None and dec.choice.timely and dec.choice.coverage >= FULL_COVER


def lot_margin(ds: Dataset, sme_id: str, bill: Bill) -> int:
    g = to_float(ds.case(sme_id)["loi_nhuan_gop_pct"])
    return int(round(bill.amount * g / (1 - g))) if g < 1 else 0


def ceiling(ds: Dataset, sme_id: str, days: int, *, bill: Bill | None = None,
            clock: Clock = DEFAULT_CLOCK) -> Ceiling | None:
    bill = bill or key_bill(ds, sme_id)
    if bill is None:
        return None
    def after(d: int) -> tuple[int, bool]:
        """Chi phí vay rút đúng ngày sau khi giãn d ngày, và giãn rồi có còn thiếu kênh kịp không."""
        ext = extend(ds, sme_id, bill, d)
        dec = _jit(ds, sme_id, ext.balances, clock, ext.critical)
        return dec.capital_cost, dec.need > 0 and not _reaches(dec)

    now = _jit(ds, sme_id, cash_position(ds, sme_id).balances, clock)
    timely_now = _reaches(now)
    cost_after, still_short = after(days)
    lm = lot_margin(ds, sme_id, bill)
    # Cầu nối: số ngày giãn ít nhất để khoản vay về kịp. Chỉ những ngày này mới đáng giá bằng lô hàng.
    bridge = 0 if timely_now else next((d for d in range(1, days + 1) if not after(d)[1]), None)
    if bridge is None:  # giãn hết vẫn chưa kịp
        vnd = lm - cost_after
    else:  # k = 0: phần tiết kiệm so với vay ngay; k > 0: toàn bộ chi phí khoản vay mà phần giãn cứu được
        base = now.capital_cost - cost_after if bridge == 0 else after(bridge)[0]
        vnd = min(base, lm - cost_after)
    return Ceiling(sme_id, bill, days, clock.name, now.capital_cost, timely_now, cost_after, still_short, lm,
                   max(0, vnd), bridge, to_int(ds.case(sme_id)["so_ngay_co_the_tu_xoay"]))


def advise(ds: Dataset, sme_id: str, days: int, surcharge_pct: float, *, bill: Bill | None = None,
           clock: Clock = DEFAULT_CLOCK, supplier_struggling: bool = False) -> OfferAdvice:
    """Lời khuyên cho một lời đề nghị cụ thể của nhà cung cấp.

    ``supplier_struggling``: RM đánh dấu nhà cung cấp nhỏ hơn và đang khó khăn. Khi đó Cypabos
    không đề xuất giãn (giãn là thỏa thuận, không phải chây ì). Dữ liệu không có cột này.
    """
    bill = bill or key_bill(ds, sme_id)
    sur = int(round(bill.amount * surcharge_pct / 100)) if bill else 0
    if bill is None:
        return OfferAdvice("khong_can_gian", "Không có hóa đơn nhà cung cấp nào còn nợ.", days, surcharge_pct, 0, None)
    if supplier_struggling:
        return OfferAdvice("khong_de_xuat_gian", "Nhà cung cấp nhỏ hơn và đang khó khăn: không đề xuất giãn.",
                           days, surcharge_pct, sur, None)
    if cash_position(ds, sme_id).need == 0:
        return OfferAdvice("khong_can_gian", "Số dư không xuống dưới mức an toàn trong 26 tuần, không cần giãn.",
                           days, surcharge_pct, sur, None)
    ref = decide(ds, sme_id, clock=clock)
    if ref.code in (CO_CAU_LO, KHONG_DU_DK):
        return OfferAdvice("chuyen_rm", "Hồ sơ không có khoản vay để so (lỗ cơ cấu hoặc không đủ điều kiện); "
                           "RM xem giãn nợ cùng phương án xử lý.", days, surcharge_pct, sur, None)
    c = ceiling(ds, sme_id, days, bill=bill, clock=clock)
    if c.still_short_after:
        return OfferAdvice("chua_du_ngay", f"Giãn {days} ngày vẫn chưa có kênh vay về kịp; cần xin thêm ngày.",
                           days, surcharge_pct, sur, c, *_counter(ds, sme_id, bill, clock))
    own = f"tự xoay được {c.own_days} ngày" if c.own_days else "không tự xoay được ngày nào"
    bridge = f" Khách {own}, nên chỉ cần giãn {c.bridge_days} ngày là khoản vay về kịp." if c.bridge_days else ""
    if sur <= c.vnd:
        return OfferAdvice("nhan", "Phụ thu không vượt giá trần nội bộ: giãn không đắt hơn cách khác." + bridge,
                           days, surcharge_pct, sur, c)
    if c.vnd <= 0 and days >= DEFAULT_ASK_DAYS:
        return OfferAdvice("tu_choi_va_vay", "Khoản vay rút đúng ngày rẻ hơn mọi mức phụ thu; cảm ơn và từ chối.",
                           days, surcharge_pct, sur, c)
    return OfferAdvice("tra_gia", "Phụ thu vượt giá trần nội bộ; trả giá bằng câu xin mặc định." + bridge,
                       days, surcharge_pct, sur, c, *_counter(ds, sme_id, bill, clock))


def _counter(ds: Dataset, sme_id: str, bill: Bill, clock: Clock) -> tuple[int, float, float | None]:
    """Câu xin mặc định 30 ngày, 0%; mức lùi 0,5% nếu vẫn dưới giá trần của 30 ngày."""
    c30 = ceiling(ds, sme_id, DEFAULT_ASK_DAYS, bill=bill, clock=clock)
    fallback = None
    if c30 and not c30.still_short_after and c30.pct > 0:
        fallback = min(FALLBACK_PCT, math.floor(c30.pct * 10) / 10) or None
    return DEFAULT_ASK_DAYS, DEFAULT_ASK_PCT, fallback


def record(ledger: Ledger, sme_id: str, advice: OfferAdvice, prefix: str = "dam_phan") -> None:
    c = advice.ceiling
    if c is None:
        return
    src = Source("accounts_payable", c.bill.bill_id, "con_lai_vnd, han_thanh_toan")
    ledger.record(f"{prefix}.hoa_don", c.bill.amount, "VND", "hóa đơn nhà cung cấp đang đàm phán", sources=(src,))
    ledger.record(f"{prefix}.ngay_gian", advice.offer_days, "ngày", "số ngày nhà cung cấp đề nghị giãn")
    ledger.record(f"{prefix}.phu_thu", advice.surcharge_vnd, "VND", "giá trị hóa đơn × phụ thu %",
                  inputs=(f"{prefix}.hoa_don",))
    ledger.record(f"{prefix}.chi_phi_vay_khong_gian", c.cost_now, "VND", "chi phí vay rút đúng ngày nếu không giãn")
    ledger.record(f"{prefix}.chi_phi_vay_sau_gian", c.cost_after, "VND", "chi phí vay rút đúng ngày sau khi giãn")
    ledger.record(f"{prefix}.bien_gop_lo_hang", c.lot_margin, "VND", "giá trị hóa đơn × g / (1 − g)",
                  inputs=(f"{prefix}.hoa_don",),
                  sources=(Source("working_capital_cases", sme_id, "loi_nhuan_gop_pct"),))
    ledger.record(f"{prefix}.so_ngay_tu_xoay", c.own_days, "ngày", "số ngày khách tự xoay được",
                  sources=(Source("working_capital_cases", sme_id, "so_ngay_co_the_tu_xoay"),))
    ledger.record(f"{prefix}.ngay_cau_noi", c.bridge_days, "ngày", "số ngày giãn ít nhất để khoản vay về kịp",
                  inputs=(f"{prefix}.so_ngay_tu_xoay",))
    ledger.record(f"{prefix}.gia_tran", c.vnd, "VND",
                  "đang có kênh kịp: chi phí vay không giãn − sau giãn; chưa kênh nào kịp: chi phí khoản vay sau "
                  "số ngày cầu nối; giãn hết vẫn chưa kịp: biên gộp lô − sau giãn. Không vượt biên gộp lô − sau giãn, "
                  "tối thiểu 0. Chỉ dùng nội bộ",
                  inputs=(f"{prefix}.chi_phi_vay_khong_gian", f"{prefix}.chi_phi_vay_sau_gian",
                          f"{prefix}.bien_gop_lo_hang", f"{prefix}.ngay_cau_noi"))
    if c.annual_pct is not None:
        ledger.record(f"{prefix}.gia_tran_lai_nam", round(c.annual_pct, 2), "%/năm", "s/(1−s) × 365/d",
                      inputs=(f"{prefix}.gia_tran", f"{prefix}.ngay_gian"))


ASK_TEMPLATE = (
    "Chào anh/chị {xin_gian.nha_cung_cap}, về hóa đơn {xin_gian.ma_hoa_don} trị giá {xin_gian.hoa_don:trieu}, "
    "bên em xin dời ngày thanh toán sang {xin_gian.ngay_moi:ngay} ({xin_gian.so_ngay} ngày), không phụ thu."
    "{tra_truoc}{ly_do} Bên em trân trọng hợp tác lâu dài và sẽ báo ngay nếu tiền về sớm hơn."
    " Nếu chưa tiện, bên em xin phụ thu {xin_gian.muc_lui:pct} cho cùng thời hạn."
)


def draft_ask(ds: Dataset, sme_id: str, ledger: Ledger, *, clock: Clock = DEFAULT_CLOCK):
    """Soạn tin xin giãn năm phần (ngày mới, trả trước một phần, lý do kiểm chứng được, giữ quan hệ,
    phương án lùi). Mọi số đi qua sổ phép tính và chốt chặn F5. Trả về ``guard.GuardResult`` hoặc None."""
    from .guard import render

    bill = key_bill(ds, sme_id)
    if bill is None:
        return None
    days, _, fallback = _counter(ds, sme_id, bill, clock)
    ext = extend(ds, sme_id, bill, days)
    src = Source("accounts_payable", bill.bill_id, "ten_nha_cung_cap, con_lai_vnd, han_thanh_toan")
    ledger.record("xin_gian.nha_cung_cap", bill.supplier, "", "tên nhà cung cấp của hóa đơn", sources=(src,))
    ledger.record("xin_gian.ma_hoa_don", bill.bill_id, "", "hóa đơn được xin giãn", sources=(src,))
    ledger.record("xin_gian.hoa_don", bill.amount, "VND", "số còn nợ của hóa đơn", sources=(src,))
    ledger.record("xin_gian.so_ngay", days, "ngày", "câu xin mặc định")
    ledger.record("xin_gian.ngay_moi", ext.new_due.isoformat(), "", "max(hạn cũ, 03/12/2026) + số ngày xin",
                  inputs=("xin_gian.so_ngay",), sources=(src,))
    ledger.record("xin_gian.muc_lui", fallback or 0.0, "%", "min(0,5%, giá trần của 30 ngày), làm tròn xuống 0,1%")

    buffer = cash_position(ds, sme_id).buffer
    w, w2 = max(1, week_of(bill.due)), min(HORIZON_WEEKS, week_of(ext.new_due))
    window = ext.balances[w - 1:max(w, w2 - 1)]
    partial = max(0, min(bill.amount, (min(window) - buffer) // 1_000_000 * 1_000_000)) if window else 0
    tra_truoc = ""
    if partial >= bill.amount // 10:
        ledger.record("xin_gian.tra_truoc", partial, "VND",
                      "phần trả đúng hạn mà số dư các tuần đến hạn mới vẫn trên mức an toàn",
                      inputs=("xin_gian.hoa_don",))
        tra_truoc = " Bên em trả trước {xin_gian.tra_truoc:trieu} đúng hạn cũ."

    due = max(bill.due, D0)
    ar = [r for r in ds.open_receivables(sme_id)
          if r["ngay_thu_du_kien"] and due < parse(r["ngay_thu_du_kien"]) <= ext.new_due]
    ly_do = ""
    if ar:
        r = max(ar, key=lambda r: to_int(r["con_lai_vnd"]))
        arsrc = Source("accounts_receivable", r["invoice_id"], "ten_khach_hang, con_lai_vnd, ngay_thu_du_kien")
        ledger.record("xin_gian.khach_tra", r["ten_khach_hang"], "", "khoản phải thu lớn nhất về trước hạn mới",
                      sources=(arsrc,))
        ledger.record("xin_gian.khach_tra_so_tien", to_int(r["con_lai_vnd"]), "VND", "số còn phải thu",
                      sources=(arsrc,))
        ledger.record("xin_gian.khach_tra_ngay", r["ngay_thu_du_kien"], "", "ngày thu dự kiến", sources=(arsrc,))
        # Khoản khách trả thường nhỏ hơn hóa đơn: chỉ nói "để thanh toán" khi nó đủ phần còn phải trả.
        du = to_int(r["con_lai_vnd"]) >= bill.amount - (partial if tra_truoc else 0)
        ly_do = (" Khoản {xin_gian.khach_tra_so_tien:trieu} của {xin_gian.khach_tra} dự kiến về ngày "
                 "{xin_gian.khach_tra_ngay:ngay}, bên em dùng khoản này để "
                 + ("thanh toán." if du else "trả một phần."))
    template = ASK_TEMPLATE.replace("{tra_truoc}", tra_truoc).replace("{ly_do}", ly_do)
    if not fallback:
        template = template[:template.index(" Nếu chưa tiện")]
    return render(template, ledger)
