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
import functools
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


@functools.lru_cache(maxsize=4096)
def _fold_char(ch: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", ch.lower()).replace("đ", "d")
                   if unicodedata.category(c) != "Mn")


def fold_map(text: str) -> tuple[str, list[int]]:
    """Chữ thường, bỏ dấu, gộp khoảng trắng; kèm vị trí ký tự gốc của từng ký tự sau khi gấp."""
    out: list[str] = []
    pos: list[int] = []
    space = False
    for i, ch in enumerate(text):
        if ch.isspace():
            if not space:
                out.append(" ")
                pos.append(i)
            space = True
            continue
        space = False
        for c in _fold_char(ch):
            out.append(c)
            pos.append(i)
    return "".join(out), pos


def _fold(text: str) -> str:
    return fold_map(text)[0].strip()


_FAST = {c: _fold_char(chr(c)) for c in range(0xC0, 0x1F00) if _fold_char(chr(c)) != chr(c)}


def quick_fold(text: str) -> str:
    """Như ``_fold`` nhưng nhanh (str.translate), dùng để lọc trước."""
    return " ".join(text.lower().translate(_FAST).split())


def fold_terms(terms: dict[str, str]) -> list[tuple[str, str, re.Pattern]]:
    folded = sorted(((_fold(t), t) for t in terms if _fold(t)), key=lambda x: len(x[0]), reverse=True)
    return [(ft, t, re.compile(r"(?<![0-9a-z])" + re.escape(ft) + r"(?![0-9a-z])")) for ft, t in folded]


def replace_terms(text: str, terms: dict[str, str],
                  folded: list[tuple[str, str, re.Pattern]] | None = None) -> tuple[str, dict[str, str]]:
    """Thay từng từ của ``terms`` bằng nhãn, khớp cả khi viết thường, bỏ dấu hay thừa khoảng trắng (#26).
    Trả về (văn bản mới, nhãn → chữ gốc đã thay)."""
    back: dict[str, str] = {}
    ftext, pos = fold_map(text)
    for ft, term, pattern in (fold_terms(terms) if folded is None else folded):
        if ft not in ftext:
            continue
        for _ in range(100):  # nhãn không chứa tên, nên vòng lặp luôn dừng
            m = pattern.search(ftext)
            if m is None:
                break
            a, b = pos[m.start()], pos[m.end() - 1] + 1
            back.setdefault(terms[term], text[a:b])
            text = text[:a] + terms[term] + text[b:]
            ftext, pos = fold_map(text)
    return text, back


# Số điện thoại Việt Nam viết liền hoặc có dấu cách, gạch, chấm: 0912 345 678, +84 912-345-678.
PHONE = re.compile(r"(?<![\d.,])(?:\+84|84|0)(?:[ \t.\-]?\d){8,10}(?![\d])")


def mask(text: str, ds: Dataset, sme_id: str) -> tuple[str, dict[str, str]]:
    """Che thông tin định danh trước khi gửi cho mô hình. Trả về (văn bản đã che, bảng mở lại)."""
    text, back = replace_terms(text, pii_terms(ds, sme_id))
    n = 0

    def acct(m: re.Match) -> str:
        nonlocal n
        n += 1
        label = f"[SO_DAI_{n}]"
        back[label] = m.group()
        return label

    text = PHONE.sub(acct, text)
    text = re.sub(r"(?<![\d.,])\d{8,19}(?![\d.,])", acct, text)  # số tài khoản lạ, số điện thoại dài
    return text, back


def code_terms(ds: Dataset, sme_id: str) -> dict[str, str]:
    """Tên → mã cho đầu ra của API (T014, FR-021): nhà cung cấp và khách thành mã của dataset."""
    case = ds.case(sme_id)
    terms = {case["ten_doanh_nghiep"]: sme_id, case["ma_so_thue_gia_lap"]: "[MA_SO_THUE]"}
    for a in ds.bank_accounts(sme_id):
        terms[a["so_tai_khoan_gia_lap"]] = a["account_id"]
    terms |= {r["ten"]: r["supplier_id"] for r in ds.suppliers(sme_id)}
    terms |= {r["ten_nha_cung_cap"]: r["supplier_id"] for r in ds.open_payables(sme_id)}
    terms |= {r["ten"]: r["customer_id"] for r in ds.customers(sme_id)}
    terms |= {r["ten_khach_hang"]: r["customer_id"] for r in ds.open_receivables(sme_id)}
    return {k: v for k, v in terms.items() if k}


def to_codes(obj, ds: Dataset, sme_id: str):
    """Thay tên bằng mã trong mọi chuỗi của một đối tượng JSON (khóa giữ nguyên)."""
    terms = code_terms(ds, sme_id)
    folded = fold_terms(terms)
    firsts = {ft.split(" ")[0] for ft, _, _ in folded}

    def walk(x):
        if isinstance(x, str):
            if len(x) < 4:
                return x
            fx = quick_fold(x)
            if not any(f in fx for f in firsts):
                return x
            return replace_terms(x, terms, folded)[0]
        if isinstance(x, list):
            return [walk(v) for v in x]
        if isinstance(x, dict):
            return {k: walk(v) for k, v in x.items()}
        return x

    return walk(obj)


def unmask(text: str, back: dict[str, str]) -> str:
    for label, term in back.items():
        text = text.replace(label, term)
    return text
