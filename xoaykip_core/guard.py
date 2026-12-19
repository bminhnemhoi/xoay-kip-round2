"""F5: chốt chặn ngôn từ và con số cho mọi tin gửi khách hoặc nhà cung cấp.

Bốn quy tắc, đều kiểm bằng code:

1. Không có cụm ngụ ý khoản vay đã được duyệt (đề mục 6.4): xem ``FORBIDDEN``.
2. Mọi con số trong tin phải có mã phép tính trong sổ (Ledger). Tin soạn từ mẫu thì mẫu không
   được chứa chữ số; mọi số đi qua chỗ giữ chỗ ``{ma_phep_tinh:dinh_dang}``. Văn bản tự do (ví dụ
   do AI viết lại) thì từng số phải khớp một giá trị trong sổ.
3. Che tên doanh nghiệp, mã số thuế, số tài khoản, tên khách và nhà cung cấp trước khi gửi
   văn bản cho mô hình AI (``mask``), mở lại sau khi nhận về (``unmask``).
4. Lõi không có công cụ gửi tin, chuyển tiền hay duyệt vay. Test ``test_no_side_effect_modules``
   kiểm điều này bằng cách quét import.

Thêm: không đề xuất giãn khi nhà cung cấp nhỏ hơn và đang khó khăn (``negotiation.advise``).
"""
from __future__ import annotations

import datetime as dt
import math
import re
import unicodedata
from dataclasses import dataclass, field

from .data import Dataset
from .ledger import Ledger

# Cụm cấm: viết có dấu, và dạng không dấu khi người viết gõ không dấu.
FORBIDDEN = (
    "đã duyệt", "được duyệt", "được phê duyệt", "được vay", "giải ngân ngay", "cam kết cho vay",
    "chắc chắn", "bảo đảm giải ngân", "đảm bảo giải ngân", "đã được chấp thuận",
)  # "chắc chắn" chặn cả câu phủ định ("chưa chắc chắn"): viết lại thành "chưa rõ" (góp ý mentor 19/12)
PLACEHOLDER = re.compile(r"\{([a-z0-9_.]+)(?::([a-z_]+))?\}")
NUMBER = re.compile(r"\d+(?:[.,]\d+)*")


@dataclass
class GuardResult:
    text: str
    violations: list[str] = field(default_factory=list)
    used: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.violations


def _nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text).lower()


def _strip(text: str) -> str:
    t = unicodedata.normalize("NFD", text.lower()).replace("đ", "d")
    return "".join(ch for ch in t if unicodedata.category(ch) != "Mn")


def forbidden_phrases(text: str) -> list[str]:
    """Cụm cấm có trong ``text``. Dạng không dấu chỉ so với chữ gõ không dấu, để 'được vậy' không bị bắt."""
    low = _nfc(text)
    hits = []
    for phrase in FORBIDDEN:
        bare = _strip(phrase)
        if re.search(rf"(?<!\w){re.escape(phrase)}(?!\w)", low) or re.search(rf"(?<!\w){re.escape(bare)}(?!\w)", low):
            hits.append(phrase)
    return hits


def fmt(value, style: str | None) -> str:
    if value is None:
        return "—"
    if style == "ngay":
        d = value if isinstance(value, dt.date) else dt.date.fromisoformat(str(value)[:10])
        return f"{d:%d/%m/%Y}"
    if style == "trieu":
        return f"{round(value / 1e6):,}".replace(",", ".") + " triệu"
    if style == "vnd":
        return f"{round(value):,}".replace(",", ".") + " đồng"
    if style == "pct":
        return f"{value:g}".replace(".", ",") + "%"
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return f"{value:,}".replace(",", ".") if isinstance(value, int) else str(value)


def render(template: str, ledger: Ledger) -> GuardResult:
    """Điền mẫu tin bằng giá trị trong sổ, rồi chạy đủ các quy tắc."""
    violations: list[str] = []
    literal = PLACEHOLDER.sub("", template)
    for m in NUMBER.finditer(literal):
        violations.append(f"số '{m.group()}' viết thẳng trong mẫu, không có mã phép tính")
    used: list[str] = []

    def sub(m: re.Match) -> str:
        cid, style = m.group(1), m.group(2)
        try:
            calc = ledger.get(cid)
        except KeyError:
            violations.append(f"mã phép tính không có trong sổ: {cid}")
            return m.group()
        used.append(cid)
        return fmt(calc.value, style)

    text = PLACEHOLDER.sub(sub, template)
    violations += [f"cụm cấm: '{p}'" for p in forbidden_phrases(text)]
    return GuardResult(text, violations, used)


class Writer:
    """Viết câu có số cho RM hoặc khách bằng ``render``, gom mọi vi phạm vào ``errors``.

    Dùng cho câu chữ trong ``phuong_an``, ``khuyen_nghi``, ``chuan_bi_ho_so`` (T015): mẫu không chứa chữ số,
    mọi số đi qua mã phép tính, nên số nào cũng mở được công thức và nguồn."""

    def __init__(self, ledger: Ledger):
        self.ledger = ledger
        self.errors: list[str] = []
        self.used: list[str] = []
        self.ids_of: dict[str, tuple[str, ...]] = {}  # câu đã soạn → mã phép tính câu đó dùng

    def __call__(self, template: str) -> str:
        r = render(template, self.ledger)
        self.errors += [f"{v} [{template[:50]}]" for v in r.violations]
        self.used += [u for u in r.used if u not in self.used]
        self.ids_of[r.text] = tuple(dict.fromkeys(self.ids_of.get(r.text, ()) + tuple(r.used)))
        return r.text


def _allowed_numbers(ledger: Ledger) -> set[str]:
    out: set[str] = set()
    for calc in ledger.entries.values():
        v = calc.value
        is_date = isinstance(v, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", v)
        if isinstance(v, str) and not is_date:
            out.update(NUMBER.findall(v))  # số nằm trong tên hoặc mã, ví dụ mã hóa đơn
        styles = ["ngay"] if is_date else \
                 [None, "trieu", "vnd", "pct"] if isinstance(v, (int, float)) and not isinstance(v, bool) else []
        if isinstance(v, float) and not math.isfinite(v):
            styles = []  # ví dụ lãi năm tương đương vô hạn: không có số nào để viết ra
        for st in styles:
            for tok in NUMBER.findall(fmt(v, st)):
                out.add(tok)
        if styles == ["ngay"]:
            d = dt.date.fromisoformat(v)
            out.update({f"{d:%d/%m}", f"{d.day}/{d.month}", str(d.day), str(d.month), str(d.year)})
    return out


def check_text(text: str, ledger: Ledger) -> GuardResult:
    """Kiểm văn bản tự do (ví dụ AI viết lại): mỗi số phải khớp một giá trị trong sổ."""
    allowed = _allowed_numbers(ledger)
    violations = [f"số '{tok}' không truy được về sổ phép tính" for tok in NUMBER.findall(text)
                  if tok not in allowed]
    violations += [f"cụm cấm: '{p}'" for p in forbidden_phrases(text)]
    return GuardResult(text, violations)


def pii_terms(ds: Dataset, sme_id: str) -> dict[str, str]:
    """Từ cần che → nhãn thay thế, dài trước ngắn sau để không che dở."""
    case = ds.case(sme_id)
    terms = {case["ten_doanh_nghiep"]: "[DOANH_NGHIEP]", case["ma_so_thue_gia_lap"]: "[MA_SO_THUE]"}
    for i, a in enumerate(ds.bank_accounts(sme_id), 1):
        terms[a["so_tai_khoan_gia_lap"]] = f"[TAI_KHOAN_{i}]"
    names = {r["ten"] for r in ds.suppliers(sme_id)} | {r["ten_nha_cung_cap"] for r in ds.open_payables(sme_id)}
    for i, n in enumerate(sorted(names), 1):
        terms[n] = f"[NHA_CUNG_CAP_{i}]"
    names = {r["ten"] for r in ds.customers(sme_id)} | {r["ten_khach_hang"] for r in ds.open_receivables(sme_id)}
    for i, n in enumerate(sorted(names), 1):
        terms[n] = f"[KHACH_HANG_{i}]"
    return {k: v for k, v in terms.items() if k}


def mask(text: str, ds: Dataset, sme_id: str) -> tuple[str, dict[str, str]]:
    """Che thông tin định danh trước khi gửi cho mô hình. Trả về (văn bản đã che, bảng mở lại)."""
    terms = pii_terms(ds, sme_id)
    back: dict[str, str] = {}
    for term in sorted(terms, key=len, reverse=True):
        if term in text:
            text = text.replace(term, terms[term])
            back[terms[term]] = term
    n = 0

    def acct(m: re.Match) -> str:
        nonlocal n
        n += 1
        label = f"[SO_DAI_{n}]"
        back[label] = m.group()
        return label

    text = re.sub(r"(?<![\d.,])\d{8,19}(?![\d.,])", acct, text)  # số tài khoản lạ, số điện thoại dài
    return text, back


def unmask(text: str, back: dict[str, str]) -> str:
    for label, term in back.items():
        text = text.replace(label, term)
    return text
