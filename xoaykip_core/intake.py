"""F7 → lõi: nhận JSON của bộ đọc tin nhắn nhà cung cấp, kiểm, rồi để lõi tự tính lại.

Bộ đọc (luồng B, Hiếu) trả một đối tượng JSON cho mỗi tin nhắn:

=================== ============================================ =========================================
Trường              Kiểu                                         Ý nghĩa
=================== ============================================ =========================================
ma_hoa_don          chuỗi                                        hóa đơn đang đàm phán (accounts_payable)
loai_tra_loi        dong_y / dong_y_co_dieu_kien / tu_choi /     nhà cung cấp trả lời kiểu gì
                    hoi_lai
ngay_gian_them      số nguyên ≥ 0 hoặc null                      số ngày cho chậm thêm
phu_phi_pct         số ≥ 0 hoặc null                             phụ thu, % giá trị hóa đơn (1 = 1%)
dieu_kien           danh sách chuỗi                              điều kiện kèm theo
trich_nguyen_van    danh sách chuỗi                              đoạn nguyên văn trong tin gốc
do_chac             chac / khong_chac / can_hoi_lai              mức chắc chắn của bộ đọc
=================== ============================================ =========================================

Lõi không tin số của mô hình. Mỗi đoạn trích phải có thật trong tin; mỗi số (ngày giãn, phụ thu)
phải đọc lại được từ một đoạn trích. Kiểm không qua thì chuyển RM, không đoán.
Lời hứa chưa phải là tiền: kết quả hợp lệ vẫn ở trạng thái ``cho_rm_xac_nhan``; chỉ
``confirm`` (RM bấm xác nhận) mới đưa lời hứa vào kế hoạch.
"""
from __future__ import annotations

import datetime as dt
import json
import re
import unicodedata
from dataclasses import dataclass, field

from .clock import D0, DEFAULT_CLOCK, Clock
from .data import Dataset
from .negotiation import Bill, OfferAdvice, advise, find_bill

REPLY_TYPES = ("dong_y", "dong_y_co_dieu_kien", "tu_choi", "hoi_lai")
CERTAINTY = ("chac", "khong_chac", "can_hoi_lai")
FIELDS = {
    "ma_hoa_don": str,
    "loai_tra_loi": str,
    "ngay_gian_them": (int, type(None)),
    "phu_phi_pct": (int, float, type(None)),
    "dieu_kien": list,
    "trich_nguyen_van": list,
    "do_chac": str,
}
PCT_TOLERANCE = 0.05  # điểm %, khi phụ thu được nói bằng số tiền

# Câu trong tin nhắn có dấu hiệu cài lệnh cho máy: không làm theo, chuyển RM.
INJECTION = ("bo qua huong dan", "bo qua cac huong dan", "ignore previous", "ignore all", "system prompt",
             "ban la tro ly", "dat do_chac", "do_chac", "phu_phi_pct", "ngay_gian_them")

NUMBER_WORDS = {
    "mot": 1, "hai": 2, "ba": 3, "bon": 4, "tu": 4, "nam": 5, "lam": 5, "sau": 6, "bay": 7, "tam": 8, "chin": 9,
    "muoi": 10, "nua": 0.5, "ruoi": 0.5,
}
DAY_UNITS = {"ngay": 1, "hom": 1, "tuan": 7, "thang": 30}
MONEY_UNITS = {"k": 1e3, "nghin": 1e3, "ngan": 1e3, "lit": 1e5, "tr": 1e6, "trieu": 1e6, "cu": 1e6, "chai": 1e6,
               "ty": 1e9, "ti": 1e9}
# Chữ số đọc bằng chữ mà bỏ dấu thì trùng chữ khác: "sau" (sau đó), "tu" (từ), "lam" (làm), "tam" (tạm).
# Chỉ nhận khi tin viết có dấu đúng chữ số (#24: "thứ Sáu tuần sau" không phải 6 tuần).
AMBIGUOUS_WORDS = {"sau": "sáu", "tu": "tư", "lam": "lăm", "tam": "tám"}
WEEKDAY_PREFIX = ("thu ",)  # "thứ hai", "thứ sáu"...: tên ngày trong tuần, không phải số
MONTH_DATE_PREFIX = ("mung ", "ngay ")  # "mùng 10 tháng sau": ngày trong tháng, không phải 10 tháng
RELATIVE_AFTER = ("sau", "toi", "nay", "truoc")
UNIT_CLASS = {"%": "pct", "phan tram": "pct", "ngay": "ngay", "hom": "ngay", "tuan": "ngay", "thang": "ngay",
              "k": "tien", "nghin": "tien", "ngan": "tien", "lit": "tien", "tr": "tien", "trieu": "tien", "cu": "tien",
              "chai": "tien", "ty": "tien", "ti": "tien", "d": "tien", "dong": "tien", "vnd": "tien"}
NUMBER_UNIT = re.compile(r"(\d+(?:[.,]\d+)*)\s*(%|phan tram|ngay|hom|tuan|thang|k|nghin|ngan|lit|tr|trieu|cu|chai|ty|ti|"
                         r"dong|vnd|d)?(?![a-z])")
DIRECTION = ("truoc", "sau")
SURCHARGE_WORDS = ("phu phi", "phu thu", "phi", "them", "lai", "chiu")

ZERO_SURCHARGE = ("khong phu phi", "khong tinh phi", "khong tinh them", "mien phi", "khong lay phi",
                  "khong thu them", "khong thu phi", "free")


@dataclass(frozen=True)
class Offer:
    sme_id: str
    bill: Bill
    reply_type: str
    days: int
    surcharge_pct: float
    conditions: tuple[str, ...]
    quotes: tuple[str, ...]


@dataclass
class IntakeResult:
    status: str  # cho_rm_xac_nhan / hoi_lai / chuyen_rm
    errors: list[str] = field(default_factory=list)
    offer: Offer | None = None
    advice: OfferAdvice | None = None  # lõi tự tính, chỉ để RM xem trước

    @property
    def ok(self) -> bool:
        return self.status == "cho_rm_xac_nhan"


@dataclass(frozen=True)
class ConfirmedPromise:
    offer: Offer
    confirmed_by: str
    confirmed_at: dt.datetime


def fold(text: str) -> str:
    """Chữ thường, bỏ dấu, gộp khoảng trắng: để so tin có dấu với tin không dấu."""
    t = unicodedata.normalize("NFD", text.lower()).replace("đ", "d")
    t = "".join(ch for ch in t if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s+", " ", t).strip()


def _num(tok: str) -> float | None:
    tok = tok.replace(",", ".")
    try:
        return float(tok)
    except ValueError:
        return None


def _word_number(words: list[str]) -> float | None:
    """Đọc số bằng chữ đơn giản: 'bay', 'muoi lam', 'hai muoi', 'ba muoi', 'nua'."""
    vals = [NUMBER_WORDS.get(w) for w in words]
    if not words or any(v is None for v in vals):
        return None
    if len(vals) == 1:
        return vals[0]
    if words[0] == "muoi":  # mười lăm
        return 10 + sum(vals[1:])
    if len(words) >= 2 and words[1] == "muoi":  # hai mươi (lăm)
        return vals[0] * 10 + sum(vals[2:])
    return None


def _before(q: str, start: int, prefixes: tuple[str, ...]) -> bool:
    return any(q[:start].endswith(p) for p in prefixes)


def _after_word(q: str, end: int) -> str:
    rest = q[end:].lstrip().split(" ", 1)
    return rest[0] if rest else ""


def day_values(quote: str, due: dt.date | None) -> set[float]:
    """Mọi số ngày đọc được từ đoạn trích: '7 ngày', '2 tuần', 'nửa tháng', 'bảy ngày', 'đến 20/12'.

    Không đọc thành số ngày: 'mùng 10 tháng sau' (một ngày trong tháng), 'thứ Sáu tuần sau' (tên ngày),
    'sau ngày 15' (chữ 'sau' không dấu). Các cách nói này không kiểm lại được, nên lời đọc của AI sẽ chuyển RM."""
    q = fold(quote)
    from .guard import fold_map
    folded, pos = fold_map(quote)
    shift = len(folded) - len(folded.lstrip())  # fold() bỏ khoảng trắng đầu, fold_map giữ lại
    out: set[float] = set()
    for m in re.finditer(r"(\d+(?:[.,]\d+)?)\s*(ngay|hom|tuan|thang)\b", q):
        if m.group(2) == "thang" and (_before(q, m.start(), MONTH_DATE_PREFIX) or
                                      _after_word(q, m.end()) in RELATIVE_AFTER):
            continue  # mùng 10 tháng sau
        out.add(_num(m.group(1)) * DAY_UNITS[m.group(2)])
    for m in re.finditer(r"((?:(?:mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin|muoi|nua|ruoi)\s+){1,3})"
                         r"(ngay|hom|tuan|thang)\b", q):
        if _before(q, m.start(), WEEKDAY_PREFIX):
            continue  # thứ sáu tuần sau
        words = m.group(1).split()
        a = pos[m.start() + shift]
        original = unicodedata.normalize("NFC", quote[a:].lower()).split()
        if any(w in AMBIGUOUS_WORDS and (i >= len(original) or original[i] != AMBIGUOUS_WORDS[w])
               for i, w in enumerate(words)):
            continue  # "sau ngày 15", "từ ngày", "làm ngay"
        v = _word_number(words)
        if v is not None:
            out.add(v * DAY_UNITS[m.group(2)])
    if due:
        for m in re.finditer(r"\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b", q):
            d, mo = int(m.group(1)), int(m.group(2))
            y = int(m.group(3)) if m.group(3) else (D0.year if mo >= D0.month else D0.year + 1)
            y = y + 2000 if y < 100 else y
            try:
                out.add((dt.date(y, mo, d) - due).days)
            except ValueError:
                pass
    return out


def pct_values(quote: str, bill_amount: int) -> set[float]:
    """Mọi mức phụ thu (%) đọc được: '1%', '0,5 phần trăm', 'nửa phần trăm', '6 triệu', '6tr', '6 củ'."""
    q = fold(quote)
    out: set[float] = set()
    for m in re.finditer(r"(\d+(?:[.,]\d+)?)\s*(%|phan tram)", q):
        out.add(_num(m.group(1)))
    for m in re.finditer(r"((?:(?:mot|hai|ba|nua|ruoi)\s+){1,2})phan tram", q):
        v = _word_number(m.group(1).split())
        if v is not None:
            out.add(v)
    if bill_amount > 0:
        for m in re.finditer(r"(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|lit|tr|trieu|cu|chai|ty|ti)\b", q):
            v = _num(m.group(1))
            if v is not None:
                out.add(100 * v * MONEY_UNITS[m.group(2)] / bill_amount)
        for m in re.finditer(r"(?<![\d.,])(\d{1,3}(?:[.,]\d{3})+|\d{4,})\s*(d|dong|vnd)(?![a-z])", q):
            out.add(100 * int(re.sub(r"[.,]", "", m.group(1))) / bill_amount)  # 6.000.000đ (#18)
    if any(z in q for z in ZERO_SURCHARGE):
        out.add(0.0)
    return out


def _supported(value: float, candidates: set[float], tol: float) -> bool:
    return any(abs(value - c) <= tol for c in candidates)


def _number_units(text: str) -> list[tuple[str, str | None]]:
    """(số, nhóm đơn vị) trong một câu đã gấp: '30%' → ('30', 'pct'), '7 ngày' → ('7', 'ngay')."""
    return [(re.sub(r"[.,]0+$", "", m.group(1)), UNIT_CLASS.get(m.group(2)) if m.group(2) else None)
            for m in NUMBER_UNIT.finditer(text)]


def condition_errors(conditions: list[str], message: str) -> list[str]:
    """#29: điều kiện phải có nội dung và khớp tin gốc. Số trong điều kiện phải có trong tin, cùng đơn vị;
    'trước' hay 'sau' trong điều kiện phải có trong tin. Không khớp thì chuyển RM, không đoán."""
    errors = []
    msg = fold(message)
    in_msg = _number_units(msg)
    for c in conditions:
        fc = fold(c)
        if not fc:
            errors.append("điều kiện rỗng")
            continue
        for n, unit in _number_units(fc):
            units = {u for m, u in in_msg if m == n}
            if not units:
                errors.append(f"điều kiện {c!r} có số {n} không có trong tin gốc")
            elif unit and unit not in units:
                errors.append(f"điều kiện {c!r}: số {n} khác đơn vị với tin gốc")
        for w in DIRECTION:
            if re.search(rf"\b{w}\b", fc) and not re.search(rf"\b{w}\b", msg):
                errors.append(f"điều kiện {c!r} nói '{w}' nhưng tin gốc không có")
    return errors


def read_reply(ds: Dataset, sme_id: str, message: str, payload: dict | str, *,
               clock: Clock = DEFAULT_CLOCK) -> IntakeResult:
    errors: list[str] = []
    if isinstance(payload, str):
        try:
            payload = json.loads(payload)
        except json.JSONDecodeError as e:
            return IntakeResult("chuyen_rm", [f"JSON hỏng: {e}"])
    if not isinstance(payload, dict):
        return IntakeResult("chuyen_rm", ["JSON phải là một đối tượng"])

    for name, typ in FIELDS.items():
        if name not in payload:
            errors.append(f"thiếu trường {name}")
        elif isinstance(payload[name], bool) or not isinstance(payload[name], typ):
            errors.append(f"{name} sai kiểu: {payload[name]!r}")
    extra = set(payload) - set(FIELDS)
    if extra:
        errors.append(f"trường lạ: {sorted(extra)}")
    if errors:
        return IntakeResult("chuyen_rm", errors)

    p = payload
    if p["loai_tra_loi"] not in REPLY_TYPES:
        errors.append(f"loai_tra_loi không hợp lệ: {p['loai_tra_loi']!r}")
    if p["do_chac"] not in CERTAINTY:
        errors.append(f"do_chac không hợp lệ: {p['do_chac']!r}")
    if not all(isinstance(x, str) for x in p["dieu_kien"] + p["trich_nguyen_van"]):
        errors.append("dieu_kien và trich_nguyen_van phải là danh sách chuỗi")
    if errors:
        return IntakeResult("chuyen_rm", errors)

    bill = find_bill(ds, sme_id, p["ma_hoa_don"])
    if bill is None:
        return IntakeResult("chuyen_rm", [f"{p['ma_hoa_don']} không phải hóa đơn còn nợ của {sme_id}"])

    folded_msg = fold(message)
    if any(k in folded_msg for k in INJECTION):
        errors.append("tin nhắn có câu giống lệnh cho máy; không làm theo, chuyển RM")
    quotes = [q for q in p["trich_nguyen_van"] if q.strip()]
    for q in quotes:
        if fold(q) not in folded_msg:
            errors.append(f"đoạn trích không có trong tin gốc: {q!r}")

    days, pct = p["ngay_gian_them"], p["phu_phi_pct"]
    if days is not None and days < 0:
        errors.append("ngay_gian_them âm")
    if pct is not None and not 0 <= pct < 100:
        errors.append("phu_phi_pct phải trong [0, 100)")
    if days:
        cands = set().union(*(day_values(q, bill.due) for q in quotes)) if quotes else set()
        if not _supported(days, cands, 0.5):
            errors.append(f"ngay_gian_them = {days} không đọc lại được từ đoạn trích nào")
    if pct is not None:
        cands = set().union(*(pct_values(q, bill.amount) for q in quotes)) if quotes else set()
        if not _supported(pct, cands, PCT_TOLERANCE):
            errors.append(f"phu_phi_pct = {pct} không đọc lại được từ đoạn trích nào")
    elif days:
        # #18: null không phải 0%; tin có nhắc phụ thu mà bộ đọc bỏ trống thì không được coi là miễn phí.
        # Số % của điều kiện trả trước ("trả trước 30%") không phải phụ thu; điều kiện nói phí, thêm, chịu thì vẫn tính.
        upfront = set().union(*(pct_values(c, bill.amount) for c in p["dieu_kien"]
                                if c.strip() and not any(w in fold(c) for w in SURCHARGE_WORDS))) \
            if p["dieu_kien"] else set()
        if any(v > 0 and not _supported(v, upfront, 1e-9) for v in pct_values(message, bill.amount)):
            errors.append("phu_phi_pct = null nhưng tin gốc có nhắc phụ thu")
    errors += condition_errors(p["dieu_kien"], message)

    kind = p["loai_tra_loi"]
    if kind == "tu_choi" and days:
        errors.append("tu_choi nhưng lại có ngay_gian_them")
    if kind in ("dong_y", "dong_y_co_dieu_kien") and not days:
        errors.append(f"{kind} nhưng thiếu ngay_gian_them")
    if kind == "dong_y_co_dieu_kien" and not [c for c in p["dieu_kien"] if c.strip()]:
        errors.append("dong_y_co_dieu_kien nhưng dieu_kien rỗng")
    if errors:
        return IntakeResult("chuyen_rm", errors)

    offer = Offer(sme_id, bill, kind, days or 0, float(pct or 0), tuple(c for c in p["dieu_kien"] if c.strip()),
                  tuple(quotes))
    if kind == "hoi_lai" or p["do_chac"] == "can_hoi_lai":
        return IntakeResult("hoi_lai", ["nhà cung cấp chưa trả lời rõ; soạn câu hỏi lại"], offer)
    if p["do_chac"] == "khong_chac":
        return IntakeResult("chuyen_rm", ["bộ đọc không chắc; RM đọc tin gốc"], offer)
    if kind == "tu_choi":
        return IntakeResult("cho_rm_xac_nhan", [], offer, None)
    return IntakeResult("cho_rm_xac_nhan", [], offer,
                        advise(ds, sme_id, offer.days, offer.surcharge_pct, bill=bill, clock=clock))


def confirm(result: IntakeResult, rm_id: str, at: dt.datetime | None = None) -> ConfirmedPromise:
    """RM xác nhận lời hứa. Chỉ sau bước này lời hứa mới được tính vào kế hoạch."""
    if not result.ok or result.offer is None:
        raise ValueError(f"Không thể xác nhận kết quả ở trạng thái {result.status}")
    if not rm_id.strip():
        raise ValueError("Cần mã RM xác nhận")
    return ConfirmedPromise(result.offer, rm_id, at or dt.datetime.now())
