"""T011, T012: bảng phương án (vay và không vay) và phương án VPBank gần nhất (đề mục 6.2, 6.3).

Mọi con số trong bảng đều ghi vào sổ phép tính (T015) dưới mã ``phuong_an.<ma>.<truong>``; câu chữ có số
đi qua ``guard.Writer`` nên số nào cũng mở được công thức và nguồn.

Cách tính (ghi lại để BRD dẫn):

* **Phương án vay**: mọi sản phẩm đủ 10 điều kiện Phụ lục A, tính như luật tham chiếu của BTC nhưng rút
  vốn đúng ngày cần tiền (F6) và đếm ngày theo cách đếm của kế hoạch. Hạng xếp như luật tham chiếu: nhóm phủ
  từ 70% trước, rồi từ 45%, trong mỗi nhóm theo điểm. Hạng 1 trùng lựa chọn của ``reference.decide``.
* **Tỷ lệ phủ** = số tiền vay được ÷ nhu cầu vốn; phần còn thiếu phải có nguồn khác.
* **Ghép hai kênh** (góp ý mentor 19/12): khi hạng 1 phủ dưới 100%, tìm cặp kênh về kịp phủ nhiều nhất, rồi
  rẻ nhất; kênh thứ hai chỉ vay phần còn thiếu (chi phí tỷ lệ với số tiền). Vẫn thiếu thì phần còn lại là vốn chủ.
* **Lời giữ được** = phần thiếu thực tế mà phương án lấp được ÷ (1 − biên gộp) × (biên gộp − chi phí vận hành
  trên doanh thu): lợi nhuận sau chi phí vận hành của phần doanh thu giữ được, coi chi phí vận hành biến đổi
  theo doanh thu (giả định thận trọng). Hồ sơ lỗ từ hoạt động chính ra số âm, khớp bối cảnh nghiệp vụ của BTC
  ("hồ sơ lỗ vận hành có biên gộp bảo toàn âm"). **Lời ròng** = lời giữ được − tổng chi phí.
* **Cách không vay**: xin nhà cung cấp giãn hóa đơn chính 30 ngày không phụ thu (câu xin mặc định của F4);
  thu tiền khách đúng hạn hợp đồng thay vì ngày thu dự kiến; vốn chủ (dữ liệu không có, RM hỏi khách).
  **Giãn cầu nối**: khi không kênh phủ từ 70% nào về kịp, tìm số ngày giãn ít nhất để một kênh kịp.
"""
from __future__ import annotations

import datetime as dt
from dataclasses import dataclass

from .cash import CashPosition, cash_position
from .clock import Clock, week_of
from .data import Dataset, to_float, to_int
from .deadline import channel_clocks
from .drawdown import need_date
from .eligibility import check, evaluate_case, in_scope
from .guard import Writer
from .ledger import Ledger, Source
from .negotiation import DEFAULT_ASK_DAYS, Bill, key_bill
from .overlay import collect_on_due, shift_payable
from .reference import (FULL_COVER, MIN_AMOUNT, PART_COVER, SOURCE_VALUE_FIELD, WEIGHTS_NORMAL, WEIGHTS_URGENT,
                        Option, amount_cap, decide,
                        source_value)

MAX_BRIDGE_DAYS = 30
VPBANK = "VPBank"
COLLATERAL = {
    "khong": "không cần tài sản bảo đảm",
    "cung": "tài sản bảo đảm cứng (bất động sản, máy móc, sổ tiết kiệm)",
    "hang_ton": "hàng tồn kho hoặc tài sản bảo đảm",
    "dat_nong_nghiep": "đất nông nghiệp hoặc kho nông sản",
    "tuy_chon": "tín chấp có điều kiện; có tài sản thì hạn mức cao hơn",
}
PLEDGE = {"cung", "hang_ton", "dat_nong_nghiep"}
SOURCE_DOCS = {
    "khoan_phai_thu": "Xác nhận công nợ của người mua",
    "chuoi_cung_ung": "Xác nhận của người mua trong chương trình chuỗi",
    "don_hang": "Hợp đồng hoặc đơn hàng đã ký",
    "chung_tu_xuat": "Bộ chứng từ xuất khẩu",
    "hang_ton_hoac_tsbd": "Danh mục hàng tồn kho hoặc giấy tờ tài sản bảo đảm",
    "tsbd_cung": "Giấy tờ tài sản bảo đảm",
    "nong_san": "Giấy tờ đất nông nghiệp hoặc kho nông sản",
    "san_tmdt": "Báo cáo doanh thu chờ về từ sàn",
}


def slug(code: str) -> str:
    """Mã sản phẩm thành phần của mã phép tính: chữ thường, gạch dưới (``P-MB-WC`` → ``p_mb_wc``)."""
    return code.lower().replace("-", "_").replace("+", "_")


@dataclass
class Ctx:
    ds: Dataset
    sme_id: str
    clock: Clock
    led: Ledger
    say: Writer
    pos: CashPosition
    need_day: dt.date | None
    gm: float
    opex: float

    @classmethod
    def of(cls, ds: Dataset, sme_id: str, clock: Clock, led: Ledger, say: Writer) -> "Ctx":
        case = ds.case(sme_id)
        pos = cash_position(ds, sme_id)
        return cls(ds, sme_id, clock, led, say, pos, need_date(pos.balances, pos.buffer),
                   to_float(case["loi_nhuan_gop_pct"]), to_float(case["chi_phi_van_hanh_tren_doanh_thu"]))

    @property
    def need(self) -> int:
        return self.pos.need

    def src(self, column: str) -> Source:
        return Source("working_capital_cases", self.sme_id, column)


# ---------------------------------------------------------------- dùng chung

def _base(ctx: Ctx) -> None:
    """Các số dùng chung cho mọi phương án; ghi một lần."""
    L = ctx.led
    L.ensure("phuong_an.bien_loi_giu_duoc_pct", round(100 * (ctx.gm - ctx.opex), 2), "%",
             "biên lợi nhuận gộp − chi phí vận hành trên doanh thu",
             sources=(ctx.src("loi_nhuan_gop_pct, chi_phi_van_hanh_tren_doanh_thu"),))
    L.ensure("phuong_an.muc_vay_toi_thieu", MIN_AMOUNT, "VND", "số tiền tối thiểu một kênh vay (luật tham chiếu BTC)")
    L.ensure("ho_so.so_thang_lich_su", 12, "tháng", "số tháng lịch sử của doanh thu, EBITDA, lãi đã trả (12/2025–11/2026)",
             sources=(Source("monthly_financials", ctx.sme_id, "thang"),))
    codes = [r["ma_ho_so"] for r in ctx.ds.missing_docs(ctx.sme_id)]
    for r in ctx.ds.missing_docs(ctx.sme_id):  # tên giấy có chữ số ("12 tháng"): ghi vào sổ để câu chữ truy được
        L.ensure(f"ho_so.giay.{r['ma_ho_so']}.ten", r["ten_ho_so"], "", "tên giấy còn thiếu",
                 sources=(Source("credit_file_items", ctx.sme_id, f"ten_ho_so (ma_ho_so = {r['ma_ho_so']})"),))
    L.ensure("ho_so.so_giay_thieu", len(codes), "giấy", "đếm credit_file_items.trang_thai = 'thieu'",
             sources=(Source("credit_file_items", ctx.sme_id, "trang_thai"),))
    L.ensure("ho_so.ngay_bo_sung_giay", ctx.clock.docs_delay(codes), "ngày",
             "số ngày bổ sung giấy theo cách đếm của kế hoạch; các giấy làm song song nên lấy giấy lâu nhất",
             inputs=("ho_so.so_giay_thieu",))


def kept_profit(ctx: Ctx, covered: int) -> int:
    """Lời giữ được: phần thiếu thực tế được lấp ÷ (1 − g) × (g − chi phí vận hành/doanh thu)."""
    part = min(max(covered, 0), ctx.pos.factual_deficit)
    if ctx.gm >= 1:
        return 0
    return int(round(part / (1 - ctx.gm) * (ctx.gm - ctx.opex)))


def _profit(ctx: Ctx, k: str, covered_id: str, covered: int, cost_id: str, cost: int) -> tuple[str, str, int, int]:
    L = ctx.led
    kept = kept_profit(ctx, covered)
    a = L.put(f"{k}.loi_giu_duoc", kept, "VND",
              "min(phần phương án lấp được, thiếu thực tế) ÷ (1 − biên gộp) × (biên gộp − chi phí vận hành/doanh thu)",
              inputs=(covered_id, "thieu_thuc_te", "phuong_an.bien_loi_giu_duoc_pct"),
              sources=(ctx.src("loi_nhuan_gop_pct"),))
    b = L.put(f"{k}.loi_rong", kept - cost, "VND", "lời giữ được − tổng chi phí", inputs=(a, cost_id))
    return a, b, kept, kept - cost


def _missing_doc_names(ctx: Ctx) -> list[str]:
    return [r["ten_ho_so"] for r in ctx.ds.missing_docs(ctx.sme_id)]


def rank_key(o: Option) -> tuple:
    """Đúng thứ tự của luật tham chiếu: nhóm phủ ≥70%, rồi ≥45%, rồi còn lại; trong nhóm theo điểm."""
    tier = 0 if o.coverage >= FULL_COVER else 1 if o.coverage >= PART_COVER else 2
    return tier, -round(o.score, 9), o.cost, o.disbursement_days


# ---------------------------------------------------------------- phương án vay

def _loan_row(ctx: Ctx, o: Option, rank: int) -> dict:
    ds, L, say = ctx.ds, ctx.led, ctx.say
    p = ds.products[o.product]
    k = f"phuong_an.{slug(o.product)}"
    psrc = Source("financing_products", o.product,
                  "lai_suat_nam_toi_thieu/toi_da, phi_khoan_vay_pct, so_ngay_giai_ngan, ky_han_toi_da_ngay, "
                  "han_muc_toi_da_vnd, ty_le_ung_truoc")
    ids = {
        "ma": L.put(f"{k}.ma", o.product, "", "mã sản phẩm", sources=(psrc,)),
        "ten": L.put(f"{k}.ten", p["ten_san_pham"], "", "tên sản phẩm", sources=(psrc,)),
        "so_tien": L.put(f"{k}.so_tien", o.amount, "VND",
                         "min(nhu cầu vốn, trần sản phẩm, giá trị nguồn × tỷ lệ ứng trước)", inputs=("nhu_cau_von",),
                         sources=(psrc, ctx.src(SOURCE_VALUE_FIELD.get(o.source, "—")))),
    }
    ids["ty_le_phu_pct"] = L.put(f"{k}.ty_le_phu_pct", round(100 * o.coverage, 1), "%", "số tiền ÷ nhu cầu vốn",
                                 inputs=(ids["so_tien"], "nhu_cau_von"))
    gap = max(0, ctx.need - o.amount)
    ids["phan_con_thieu"] = L.put(f"{k}.phan_con_thieu", gap, "VND", "max(0, nhu cầu vốn − số tiền)",
                                  inputs=("nhu_cau_von", ids["so_tien"]))
    ids["lai_suat_nam_pct"] = L.put(f"{k}.lai_suat_nam_pct", round(100 * o.rate, 2), "%/năm",
                                    "nội suy dải lãi theo nhóm CIC (0,15/0,55/0,85/1), +0,10 nếu dưới 3 năm; "
                                    "hạn mức sẵn có lấy lãi hiện hữu. Lãi minh họa của dataset",
                                    sources=(psrc, ctx.src("nhom_no_cic, so_nam_hoat_dong, lai_suat_han_muc_hien_huu")))
    ids["phi_pct"] = L.put(f"{k}.phi_pct", round(100 * o.fee_pct, 2), "%", "phí khoản vay", sources=(psrc,))
    ids["ngay_bat_dau_tinh_lai"] = L.put(f"{k}.ngay_bat_dau_tinh_lai", o.start.isoformat(), "",
                                         "max(03/12/2026 + số ngày giải ngân, ngày cần tiền): rút vốn đúng ngày (F6)",
                                         sources=(psrc,))
    ids["ngay_tra"] = L.put(f"{k}.ngay_tra", o.end.isoformat(), "",
                            "ngày nguồn tài trợ thu về; không có thì ngày số dư trở lại mức an toàn (luật tham chiếu)")
    ids["so_ngay_dung_von"] = L.put(f"{k}.so_ngay_dung_von", o.days, "ngày",
                                    "max(7, ngày trả − ngày bắt đầu tính lãi)",
                                    inputs=(ids["ngay_bat_dau_tinh_lai"], ids["ngay_tra"]))
    ids["tong_chi_phi"] = L.put(f"{k}.tong_chi_phi", o.cost, "VND",
                                "số tiền × (lãi năm × số ngày dùng vốn / 365 + phí khoản vay)",
                                inputs=(ids["so_tien"], ids["lai_suat_nam_pct"], ids["so_ngay_dung_von"], ids["phi_pct"]))
    ids["ngay_tien_ve"] = L.put(f"{k}.ngay_tien_ve", o.arrival.isoformat(), "",
                                f"nộp hôm nay: 03/12/2026 + số ngày giải ngân + ngày bổ sung giấy ({ctx.clock.label})",
                                inputs=("ho_so.ngay_bo_sung_giay",), sources=(psrc,))
    if o.deadline is not None:
        ids["han_can_tien"] = L.put(f"{k}.han_can_tien", o.deadline.isoformat(), "",
                                    "ngày chi bắt buộc + số ngày chủ doanh nghiệp tự xoay",
                                    sources=(ctx.src("ngay_chi_trong_yeu, so_ngay_co_the_tu_xoay"),))
    ids["ky_han_ngay"] = L.put(f"{k}.ky_han_ngay", o.tenor, "ngày", "kỳ hạn tối đa của sản phẩm", sources=(psrc,))
    ids["loi_giu_duoc"], ids["loi_rong"], kept, net = _profit(ctx, k, ids["so_tien"], o.amount, ids["tong_chi_phi"], o.cost)
    ids["diem_tham_chieu"] = L.put(
        f"{k}.diem_tham_chieu", round(o.score, 2), "điểm",
        "100 × (w₁ × min(tỷ lệ phủ, 1) + w₂ × điểm chi phí + w₃ × (1 nếu kịp hạn, 0,15 nếu trễ) + w₄ × điểm kỳ hạn), "
        "trừ 25 nếu số ngày dùng vốn > 1,25 × kỳ hạn. Điểm chi phí = min(1, max(0, (10% − chi phí ÷ số tiền) ÷ 10%)); "
        "điểm kỳ hạn = 1 nếu số ngày dùng vốn ≤ kỳ hạn, không thì max(0, 1 − (số ngày − kỳ hạn) ÷ (0,5 × kỳ hạn)). "
        f"Trọng số (phủ, chi phí, kịp hạn, kỳ hạn) = {WEIGHTS_URGENT} khi hạn gấp, {WEIGHTS_NORMAL} khi không "
        "(luật tham chiếu, reference.py)",
        inputs=tuple(x for x in (ids["ty_le_phu_pct"], ids["tong_chi_phi"], ids["so_tien"], ids["ngay_tien_ve"],
                                 ids.get("han_can_tien"), ids["so_ngay_dung_von"], ids["ky_han_ngay"]) if x))
    ids["hang"] = L.put(f"{k}.hang", rank, "hạng",
                        "thứ tự trong bảng: nhóm phủ từ 70%, rồi từ 45%, rồi còn lại; trong nhóm theo điểm tham chiếu "
                        "giảm dần, rồi chi phí thấp hơn, rồi giải ngân nhanh hơn",
                        inputs=(ids["ty_le_phu_pct"], ids["diem_tham_chieu"], ids["tong_chi_phi"]))

    risks = []
    if not o.timely:
        ids["tre_ngay"] = L.put(f"{k}.tre_ngay", (o.arrival - o.deadline).days, "ngày", "ngày tiền về − hạn cần tiền",
                                inputs=(ids["ngay_tien_ve"], ids["han_can_tien"]))
        risks.append(say(f"Tiền về {{{k}.ngay_tien_ve:ngay}}, trễ {{{k}.tre_ngay}} ngày so với hạn "
                         f"{{{k}.han_can_tien:ngay}}"))
    if gap > 0:
        risks.append(say(f"Chỉ phủ {{{k}.ty_le_phu_pct:pct}} nhu cầu; còn thiếu {{{k}.phan_con_thieu:trieu}} "
                         "phải lấy từ vốn chủ, giãn nợ hoặc kênh khác"))
    if o.days > o.tenor:
        risks.append(say(f"Cần vốn {{{k}.so_ngay_dung_von}} ngày, dài hơn kỳ hạn tối đa {{{k}.ky_han_ngay}} ngày: "
                         "phải trả trước hạn hoặc vay lại"))
    if p["yeu_cau_tsbd"] in PLEDGE:
        risks.append(f"Phải thế chấp {COLLATERAL[p['yeu_cau_tsbd']]}")
    if p["nhom"] == "fintech":
        risks.append(say(f"Kênh vay nhanh lãi cao: {{{k}.lai_suat_nam_pct:pct}} một năm"))
    if ctx.led.get("ho_so.so_giay_thieu").value:
        risks.append(say("Hồ sơ còn thiếu {ho_so.so_giay_thieu} giấy; theo cách đếm của kế hoạch tiền về chậm thêm "
                         "{ho_so.ngay_bo_sung_giay} ngày"))
    if net < 0:
        risks.append(say(f"Lời ròng âm ({{{k}.loi_rong:trieu}}): chi phí vay lớn hơn phần lời giữ được"))
    docs = _missing_doc_names(ctx)
    if o.source in SOURCE_DOCS:
        docs.append(SOURCE_DOCS[o.source])
    return {
        "ma": o.product, "loai": "vay", "ten": p["ten_san_pham"], "nha_cung_cap": o.provider, "nhom": o.group,
        "hang": rank, "la_vpbank": o.provider == VPBANK, "ap_dung_duoc": True, "ly_do_khong_ap_dung": None,
        "so_tien": o.amount, "ty_le_phu_pct": round(100 * o.coverage, 1), "phan_con_thieu": gap,
        "lai_suat_nam_pct": round(100 * o.rate, 2), "phi_pct": round(100 * o.fee_pct, 2),
        "tong_chi_phi": o.cost, "ngay_bat_dau_tinh_lai": o.start, "ngay_tra": o.end, "so_ngay_dung_von": o.days,
        "ngay_tien_ve": o.arrival, "han_can_tien": o.deadline, "kip_han": o.timely, "ky_han_ngay": o.tenor,
        "tai_san": COLLATERAL.get(p["yeu_cau_tsbd"], p["yeu_cau_tsbd"]), "nguon_tai_san": o.source,
        "giay_to": docs, "loi_giu_duoc": kept, "loi_rong": net, "rui_ro": risks,
        "dieu_kien": ["Đủ điều kiện hồ sơ theo tiêu chí sản phẩm, chưa phải kết quả thẩm định"],
        "diem_tham_chieu": round(o.score, 2), "ma_phep_tinh": ids,
    }


def _unusable_row(ctx: Ctx, product: str) -> dict:
    """Sản phẩm đủ 10 điều kiện nhưng luật tham chiếu không xét: số tiền dưới 50 triệu hoặc kỳ hạn quá ngắn."""
    ds, L, say = ctx.ds, ctx.led, ctx.say
    case, p = ds.case(ctx.sme_id), ds.products[product]
    k = f"phuong_an.{slug(product)}"
    caps = [ctx.need, amount_cap(case, p)]
    sv = source_value(case, p)
    if sv is not None:
        caps.append(sv * to_float(p["ty_le_ung_truoc"]))
    top = int(round(min(caps)))
    if top < MIN_AMOUNT:
        L.put(f"{k}.so_tien_toi_da", top, "VND", "min(nhu cầu vốn, trần sản phẩm, giá trị nguồn × tỷ lệ ứng trước)",
              sources=(Source("financing_products", product, "han_muc_toi_da_vnd, ty_le_ung_truoc"),
                       ctx.src(SOURCE_VALUE_FIELD.get(p["nguon_tai_san"], "—"))))
        why = say(f"Vay được tối đa {{{k}.so_tien_toi_da:trieu}}, dưới mức tối thiểu "
                  "{phuong_an.muc_vay_toi_thieu:trieu} một kênh")
    else:
        L.put(f"{k}.ky_han_ngay", to_int(p["ky_han_toi_da_ngay"]), "ngày", "kỳ hạn tối đa của sản phẩm",
              sources=(Source("financing_products", product, "ky_han_toi_da_ngay"),))
        why = say(f"Thời gian cần vốn dài hơn nhiều so với kỳ hạn tối đa {{{k}.ky_han_ngay}} ngày của sản phẩm")
    return {"ma": product, "loai": "vay", "ten": p["ten_san_pham"], "nha_cung_cap": p["nha_cung_cap"],
            "nhom": p["nhom"], "hang": None, "la_vpbank": p["nha_cung_cap"] == VPBANK, "ap_dung_duoc": False,
            "ly_do_khong_ap_dung": why, "ma_phep_tinh": {}}


def loan_options(ctx: Ctx) -> tuple[list[Option], list[dict]]:
    """Phương án vay đã xếp hạng (``Option``) và dòng bảng tương ứng, kể cả sản phẩm đủ điều kiện mà không dùng được."""
    dec = decide(ctx.ds, ctx.sme_id, clock=ctx.clock, draw_date=ctx.need_day)
    ranked = sorted(dec.options, key=rank_key)
    if dec.choice is not None:
        assert ranked[0].product == dec.choice.product, (ranked[0].product, dec.choice.product)
    rows = [_loan_row(ctx, o, i) for i, o in enumerate(ranked, 1)]
    used = {o.product for o in ranked}
    for v in evaluate_case(ctx.ds, ctx.sme_id):
        if v.eligible and v.product not in used:
            rows.append(_unusable_row(ctx, v.product))
    return ranked, rows


def limit_first(ctx: Ctx, ranked: list[Option]) -> tuple[Option, Option, int, int] | None:
    """F15: rút hết hạn mức sẵn có trước, phần còn lại mới vay hạng 1. Chỉ trả về khi rẻ hơn vay cả ở hạng 1."""
    top = ranked[0]
    own = next((o for o in ranked if ctx.ds.products[o.product]["nguon_tai_san"] == "han_muc_hien_huu"), None)
    if own is None or own is top or not (own.timely and top.timely) or own.amount >= ctx.need:
        return None
    take = ctx.need - own.amount
    if take < MIN_AMOUNT:
        return None
    cost = int(round(top.cost * take / top.amount))
    return (own, top, take, cost) if own.cost + cost < top.cost else None


def combo_row(ctx: Ctx, ranked: list[Option]) -> dict | None:
    """Ghép hai kênh. Hạng 1 phủ dưới 100% thì tìm cặp phủ nhiều nhất; hạng 1 đã phủ đủ thì thử dùng hạn mức sẵn có
    trước (F15), dòng này chỉ để RM chọn. Không có cặp nào tốt hơn hạng 1 thì trả ``None``."""
    if not ranked:
        return None
    if ranked[0].amount >= ctx.need:
        pair = limit_first(ctx, ranked)
        return _pair_row(ctx, *pair, optional=True) if pair else None
    timely = [o for o in ranked if o.timely]
    best = None
    for a in timely:
        for b in timely:
            if a.product == b.product or a.amount >= ctx.need:
                continue
            take = min(ctx.need - a.amount, b.amount)
            if take < MIN_AMOUNT:
                continue
            cost_b = int(round(b.cost * take / b.amount))
            covered = a.amount + take
            key = (-covered, a.cost + cost_b)
            if best is None or key < best[0]:
                best = (key, a, b, take, cost_b)
    if best is None or best[0][0] >= -ranked[0].amount:
        return None
    return _pair_row(ctx, *best[1:])


def _pair_row(ctx: Ctx, a: Option, b: Option, take: int, cost_b: int, optional: bool = False) -> dict:
    """Dòng bảng của một cặp kênh: kênh ``a`` vay hết mức, kênh ``b`` vay ``take``."""
    L, say = ctx.led, ctx.say
    k = "phuong_an.han_muc_truoc" if optional else "phuong_an.ghep"
    ka, kb = f"phuong_an.{slug(a.product)}", f"phuong_an.{slug(b.product)}"
    ids = {"so_tien_kenh_2": L.put(f"{k}.so_tien_kenh_2", take, "VND", "min(nhu cầu vốn − số tiền kênh 1, trần kênh 2)",
                                   inputs=("nhu_cau_von", f"{ka}.so_tien", f"{kb}.so_tien"))}
    ids["chi_phi_kenh_2"] = L.put(f"{k}.chi_phi_kenh_2", cost_b, "VND",
                                  "chi phí kênh 2 × số tiền vay ở kênh 2 ÷ số tiền tối đa của kênh 2",
                                  inputs=(f"{kb}.tong_chi_phi", ids["so_tien_kenh_2"], f"{kb}.so_tien"))
    total = a.amount + take
    ids["so_tien"] = L.put(f"{k}.so_tien", total, "VND", "số tiền kênh 1 + số tiền kênh 2",
                           inputs=(f"{ka}.so_tien", ids["so_tien_kenh_2"]))
    ids["ty_le_phu_pct"] = L.put(f"{k}.ty_le_phu_pct", round(100 * total / ctx.need, 1), "%", "số tiền ÷ nhu cầu vốn",
                                 inputs=(ids["so_tien"], "nhu_cau_von"))
    gap = max(0, ctx.need - total)
    ids["phan_con_thieu"] = L.put(f"{k}.phan_con_thieu", gap, "VND", "max(0, nhu cầu vốn − số tiền)",
                                  inputs=("nhu_cau_von", ids["so_tien"]))
    cost = a.cost + cost_b
    ids["tong_chi_phi"] = L.put(f"{k}.tong_chi_phi", cost, "VND", "chi phí kênh 1 + chi phí kênh 2",
                                inputs=(f"{ka}.tong_chi_phi", ids["chi_phi_kenh_2"]))
    ids["loi_giu_duoc"], ids["loi_rong"], kept, net = _profit(ctx, k, ids["so_tien"], total, ids["tong_chi_phi"], cost)
    ids["ky_han_ngay"] = L.put(f"{k}.ky_han_ngay", min(a.tenor, b.tenor), "ngày", "kỳ hạn ngắn hơn của hai kênh",
                               inputs=(f"{ka}.ky_han_ngay", f"{kb}.ky_han_ngay"))
    ids["ngay_tien_ve"] = L.put(f"{k}.ngay_tien_ve", max(a.arrival, b.arrival).isoformat(), "", "ngày muộn hơn của hai kênh",
                                inputs=(f"{ka}.ngay_tien_ve", f"{kb}.ngay_tien_ve"))
    risks = ["Hai hồ sơ vay song song, hai lịch trả nợ; mỗi kênh thẩm định riêng"]
    if optional:
        ids["tiet_kiem"] = L.put(f"{k}.tiet_kiem", b.cost - cost, "VND", "chi phí vay cả ở kênh 2 − tổng chi phí khi ghép",
                                 inputs=(f"{kb}.tong_chi_phi", ids["tong_chi_phi"]))
        risks[0] = "Dùng hết hạn mức sẵn có, khách không còn khoản dự phòng; hai lịch trả nợ"
    if gap:
        risks.append(say(f"Vẫn thiếu {{{k}.phan_con_thieu:trieu}}: phần này cần vốn chủ hoặc giãn nợ"))
    pa, pb = ctx.ds.products[a.product], ctx.ds.products[b.product]
    docs = _missing_doc_names(ctx) + sorted({SOURCE_DOCS[x] for x in (a.source, b.source) if x in SOURCE_DOCS})
    return {
        "ma": f"{a.product}+{b.product}", "loai": "vay_ghep", "ten": f"{pa['ten_san_pham']} + {pb['ten_san_pham']}",
        "hang": None, "la_vpbank": VPBANK in (a.provider, b.provider), "ap_dung_duoc": True, "ly_do_khong_ap_dung": None,
        "cac_kenh": [{"ma": a.product, "so_tien": a.amount, "tong_chi_phi": a.cost,
                      "ma_phep_tinh": {"so_tien": f"{ka}.so_tien", "tong_chi_phi": f"{ka}.tong_chi_phi"}},
                     {"ma": b.product, "so_tien": take, "tong_chi_phi": cost_b,
                      "ma_phep_tinh": {"so_tien": ids["so_tien_kenh_2"], "tong_chi_phi": ids["chi_phi_kenh_2"]}}],
        "thanh_phan": [{"ma": a.product, "so_tien": a.amount, "ma_phep_tinh": {"so_tien": f"{ka}.so_tien"}},
                       {"ma": b.product, "so_tien": take, "ma_phep_tinh": {"so_tien": ids["so_tien_kenh_2"]}}],
        "so_tien": total, "ty_le_phu_pct": round(100 * total / ctx.need, 1), "phan_con_thieu": gap,
        "tong_chi_phi": cost, "ngay_tien_ve": max(a.arrival, b.arrival), "kip_han": True,
        "ky_han_ngay": min(a.tenor, b.tenor), "tai_san": "; ".join(sorted({COLLATERAL.get(x["yeu_cau_tsbd"], "")
                                                                          for x in (pa, pb)})),
        "giay_to": docs, "loi_giu_duoc": kept, "loi_rong": net, "rui_ro": risks,
        "dieu_kien": ["Đủ điều kiện hồ sơ theo tiêu chí của từng sản phẩm, chưa phải kết quả thẩm định"],
        "ma_phep_tinh": ids, **({"chi_de_chon": True} if optional else {}),
    }


# ---------------------------------------------------------------- cách không vay

def _not_applicable(ma: str, loai: str, ten: str, why: str, **extra) -> dict:
    return {"ma": ma, "loai": loai, "ten": ten, "hang": None, "la_vpbank": False, "ap_dung_duoc": False,
            "ly_do_khong_ap_dung": why, "ma_phep_tinh": {}, **extra}


def supplier_row(ctx: Ctx, bill: Bill | None, structural_loss: bool) -> dict:
    """Xin nhà cung cấp giãn hóa đơn chính 30 ngày, không phụ thu (câu xin mặc định của F4)."""
    ten = "Xin nhà cung cấp giãn hóa đơn"
    if bill is None:
        return _not_applicable("gian_no", "khong_vay", ten, "Không có hóa đơn nhà cung cấp nào còn nợ")
    L, say = ctx.led, ctx.say
    ov, sh = shift_payable(ctx.ds, ctx.sme_id, bill.bill_id, DEFAULT_ASK_DAYS)
    after = cash_position(ov, ctx.sme_id).need
    k = "phuong_an.gian_no"
    src = Source("accounts_payable", bill.bill_id, "supplier_id, con_lai_vnd, han_thanh_toan")
    ids = {"ma_hoa_don": L.put(f"{k}.ma_hoa_don", bill.bill_id, "", "hóa đơn chính gây thiếu tiền", sources=(src,)),
           "hoa_don": L.put(f"{k}.hoa_don", bill.amount, "VND", "số còn nợ của hóa đơn", sources=(src,)),
           "so_ngay": L.put(f"{k}.so_ngay", DEFAULT_ASK_DAYS, "ngày", "câu xin mặc định của F4"),
           "han_cu": L.put(f"{k}.han_cu", sh.old_date.isoformat(), "", "max(hạn hóa đơn, 03/12/2026)", sources=(src,))}
    ids["han_moi"] = L.put(f"{k}.han_moi", sh.new_date.isoformat(), "", "hạn cũ + số ngày xin",
                           inputs=(ids["han_cu"], ids["so_ngay"]))
    ids["nhu_cau_con_lai"] = L.put(f"{k}.nhu_cau_con_lai", after, "VND",
                                   "nhu cầu vốn tính lại sau khi dời hóa đơn sang hạn mới", inputs=(ids["han_moi"],))
    covered = max(0, ctx.need - after)
    if covered == 0:
        return _not_applicable("gian_no", "khong_vay", ten, say(
            f"Dời hóa đơn {{{k}.ma_hoa_don}} thêm {{{k}.so_ngay}} ngày không làm số dư thấp nhất tốt lên: "
            "thiếu hụt nằm ở các tuần khác"), ma_hoa_don=bill.bill_id)
    ids["so_tien"] = L.put(f"{k}.so_tien", covered, "VND", "nhu cầu vốn − nhu cầu còn lại sau khi giãn",
                           inputs=("nhu_cau_von", ids["nhu_cau_con_lai"]))
    ids["ty_le_phu_pct"] = L.put(f"{k}.ty_le_phu_pct", round(100 * covered / ctx.need, 1), "%",
                                 "phần nhu cầu giảm được ÷ nhu cầu vốn", inputs=(ids["so_tien"], "nhu_cau_von"))
    ids["tong_chi_phi"] = L.put(f"{k}.tong_chi_phi", 0, "VND", "câu xin mặc định không phụ thu")
    ids["loi_giu_duoc"], ids["loi_rong"], kept, net = _profit(ctx, k, ids["so_tien"], covered, ids["tong_chi_phi"], 0)
    ids["so_ngay_gian"] = ids["ky_han_ngay"] = ids["so_ngay"]
    ids["phan_con_thieu"] = ids["nhu_cau_con_lai"]
    risks = ["Nhà cung cấp có thể từ chối hoặc đòi phụ thu; lời hứa chỉ vào kế hoạch khi RM xác nhận",
             "Giá trần phụ thu nội bộ ở phần đàm phán, không gửi nhà cung cấp"]
    if after:
        risks.append(say(f"Sau khi giãn vẫn cần {{{k}.nhu_cau_con_lai:trieu}}"))
    if structural_loss:
        risks.append("Chỉ dời thời điểm thiếu tiền, không xử lý được lỗ từ hoạt động chính")
    return {
        "ma": "gian_no", "loai": "khong_vay", "ten": ten, "hang": None, "la_vpbank": False, "ap_dung_duoc": True,
        "ly_do_khong_ap_dung": None, "ma_hoa_don": bill.bill_id, "nha_cung_cap": sh.party,
        "so_ngay_gian": DEFAULT_ASK_DAYS, "han_cu": sh.old_date, "han_moi": sh.new_date,
        "so_tien": covered, "ty_le_phu_pct": round(100 * covered / ctx.need, 1), "phan_con_thieu": after,
        "tong_chi_phi": 0, "ngay_tien_ve": None, "kip_han": True, "ky_han_ngay": DEFAULT_ASK_DAYS,
        "tai_san": COLLATERAL["khong"], "giay_to": [], "loi_giu_duoc": kept, "loi_rong": net, "rui_ro": risks,
        "dieu_kien": [say(f"Nếu nhà cung cấp đồng ý dời hóa đơn {{{k}.ma_hoa_don}} sang {{{k}.han_moi:ngay}}")],
        "ma_phep_tinh": ids,
    }


def collect_row(ctx: Ctx) -> dict:
    """Thu tiền khách đúng hạn hợp đồng thay vì ngày thu dự kiến (khách thường trả trễ vài ngày)."""
    ten = "Thu tiền khách đúng hạn hợp đồng"
    ov, shifts = collect_on_due(ctx.ds, ctx.sme_id)
    moved = [s for s in shifts if week_of(s.old_date) != week_of(s.new_date)]
    if not shifts:
        return _not_applicable("thu_dung_han", "khong_vay", ten, "Khách đều được dự kiến trả đúng hạn hợp đồng")
    L, say = ctx.led, ctx.say
    k = "phuong_an.thu_dung_han"
    after = cash_position(ov, ctx.sme_id).need
    src = Source("accounts_receivable", ctx.sme_id, "han_thanh_toan, ngay_thu_du_kien, con_lai_vnd")
    ids = {"so_hoa_don": L.put(f"{k}.so_hoa_don", len(shifts), "hóa đơn",
                               "hóa đơn khách có ngày thu dự kiến sau hạn hợp đồng", sources=(src,)),
           "tien_ve_som": L.put(f"{k}.tien_ve_som", sum(s.amount for s in shifts), "VND",
                                "tổng số còn phải thu của các hóa đơn đó", sources=(src,)),
           "nhu_cau_con_lai": L.put(f"{k}.nhu_cau_con_lai", after, "VND",
                                    "nhu cầu vốn tính lại khi mọi hóa đơn đó về đúng hạn hợp đồng", sources=(src,))}
    covered = max(0, ctx.need - after)
    if covered == 0:
        return _not_applicable("thu_dung_han", "khong_vay", ten, say(
            f"Thu đúng hạn {{{k}.so_hoa_don}} hóa đơn ({{{k}.tien_ve_som:trieu}}) không làm số dư thấp nhất tốt lên"))
    ids["so_tien"] = L.put(f"{k}.so_tien", covered, "VND", "nhu cầu vốn − nhu cầu còn lại khi thu đúng hạn",
                           inputs=("nhu_cau_von", ids["nhu_cau_con_lai"]))
    ids["ty_le_phu_pct"] = L.put(f"{k}.ty_le_phu_pct", round(100 * covered / ctx.need, 1), "%",
                                 "phần nhu cầu giảm được ÷ nhu cầu vốn", inputs=(ids["so_tien"], "nhu_cau_von"))
    ids["tong_chi_phi"] = L.put(f"{k}.tong_chi_phi", 0, "VND", "đòi đúng hạn hợp đồng, không chiết khấu")
    ids["loi_giu_duoc"], ids["loi_rong"], kept, net = _profit(ctx, k, ids["so_tien"], covered, ids["tong_chi_phi"], 0)
    ids["phan_con_thieu"] = ids["nhu_cau_con_lai"]
    top = sorted(moved or shifts, key=lambda s: -s.amount)[:5]
    bills = []
    for i, s in enumerate(top, 1):
        bsrc = Source("accounts_receivable", s.ref, "con_lai_vnd, ngay_thu_du_kien, han_thanh_toan")
        bills.append({"ma": s.ref, "khach": s.party, "so_tien": s.amount, "ngay_du_kien": s.old_date,
                      "han_hop_dong": s.new_date, "nguon": f"accounts_receivable[{s.ref}]", "ma_phep_tinh": {
                          "so_tien": L.put(f"{k}.hoa_don.{i}.so_tien", s.amount, "VND", "số còn phải thu", sources=(bsrc,)),
                          "ngay_du_kien": L.put(f"{k}.hoa_don.{i}.ngay_du_kien", s.old_date.isoformat(), "",
                                                "ngày thu dự kiến", sources=(bsrc,)),
                          "han_hop_dong": L.put(f"{k}.hoa_don.{i}.han_hop_dong", s.new_date.isoformat(), "",
                                                "hạn thanh toán theo hợp đồng", sources=(bsrc,))}})
    return {
        "ma": "thu_dung_han", "loai": "khong_vay", "ten": ten, "hang": None, "la_vpbank": False, "ap_dung_duoc": True,
        "ly_do_khong_ap_dung": None,
        "cac_hoa_don": bills,
        "so_tien": covered, "ty_le_phu_pct": round(100 * covered / ctx.need, 1), "phan_con_thieu": after,
        "tong_chi_phi": 0, "ngay_tien_ve": None, "kip_han": True, "ky_han_ngay": None,
        "tai_san": COLLATERAL["khong"], "giay_to": [], "loi_giu_duoc": kept, "loi_rong": net,
        "rui_ro": ["Khách có thể vẫn trả trễ như thường lệ; RM xác nhận với khách trước khi tính vào kế hoạch"],
        "dieu_kien": [say(f"Nếu khách trả đúng hạn hợp đồng {{{k}.so_hoa_don}} hóa đơn")],
        "ma_phep_tinh": ids,
    }


def owner_row() -> dict:
    return _not_applicable("von_chu", "khong_vay", "Chủ doanh nghiệp góp thêm vốn",
                           "Dữ liệu không có số tiền chủ doanh nghiệp có thể góp; RM hỏi khách trước khi tính",
                           can_hoi_khach=True)


def bridge_row(ctx: Ctx, ranked: list[Option], bill: Bill | None) -> dict | None:
    """Giãn rồi vay.

    * Không kênh phủ từ 70% nào về kịp: xin giãn ít nhất k ngày để một kênh kịp, rồi vay kênh đó (cầu nối).
    * Đã có kênh kịp: xin giãn mức mặc định của F4 rồi vay phần còn thiếu, để RM so với hai cách kia. Dòng này có
      ``chi_de_chon`` = True: ``recommend`` không tự đề xuất, chỉ dùng khi RM chọn. Giãn không giảm nhu cầu, hoặc giãn
      là đủ và không cần vay nữa, thì không có dòng này."""
    full = [o for o in ranked if o.coverage >= FULL_COVER]
    if bill is None or not full:
        return None
    optional = any(o.timely for o in full)
    ds, L, say = ctx.ds, ctx.led, ctx.say
    k = "phuong_an.gian_va_vay"
    rows = channel_clocks(ds, ctx.sme_id, ctx.clock, FULL_COVER)
    start = max(1, min((c.days_short for c in rows), default=1))
    for days in (DEFAULT_ASK_DAYS,) if optional else range(start, MAX_BRIDGE_DAYS + 1):
        ov, sh = shift_payable(ds, ctx.sme_id, bill.bill_id, days)
        pos2 = cash_position(ov, ctx.sme_id)
        if optional and not 0 < pos2.need < ctx.need:
            return None
        dec = decide(ov, ctx.sme_id, clock=ctx.clock, draw_date=need_date(pos2.balances, pos2.buffer))
        o = dec.choice
        if o is not None and o.timely and o.coverage >= FULL_COVER:
            break
    else:
        if optional:
            return None
        L.put(f"{k}.so_ngay_toi_da", MAX_BRIDGE_DAYS, "ngày", "số ngày giãn tối đa đã thử")
        return _not_applicable("gian_va_vay", "gian_va_vay", "Giãn cầu nối rồi vay", say(
            f"Giãn đến {{{k}.so_ngay_toi_da}} ngày vẫn không có kênh vay phủ đủ về kịp"))
    src = Source("accounts_payable", bill.bill_id, "con_lai_vnd, han_thanh_toan")
    ids = {"ma_hoa_don": L.put(f"{k}.ma_hoa_don", bill.bill_id, "", "hóa đơn chính gây thiếu tiền", sources=(src,)),
           "so_ngay_gian": L.put(f"{k}.so_ngay_gian", days, "ngày",
                                 "câu xin mặc định của F4" if optional else
                                 "số ngày giãn ít nhất để có kênh phủ từ 70% về kịp (thử từ số ngày trễ của F2)"),
           "kenh": L.put(f"{k}.kenh", o.product, "", "kênh hạng 1 sau khi giãn")}
    ids["han_moi"] = L.put(f"{k}.han_moi", sh.new_date.isoformat(), "", "max(hạn hóa đơn, 03/12/2026) + số ngày giãn",
                           inputs=(ids["so_ngay_gian"],), sources=(src,))
    ids["so_tien"] = L.put(f"{k}.so_tien", o.amount, "VND", "số tiền vay của kênh sau khi giãn", inputs=("nhu_cau_von",))
    covered = min(ctx.need, max(0, ctx.need - dec.need) + o.amount)
    ids["ty_le_phu_pct"] = L.put(f"{k}.ty_le_phu_pct", round(100 * covered / ctx.need, 1), "%",
                                 "(phần nhu cầu giảm nhờ giãn + số tiền vay) ÷ nhu cầu vốn",
                                 inputs=(ids["so_tien"], "nhu_cau_von"))
    ids["tong_chi_phi"] = L.put(f"{k}.tong_chi_phi", o.cost, "VND",
                                "chi phí vay rút đúng ngày sau khi giãn; câu xin giãn không phụ thu",
                                inputs=(ids["so_tien"],))
    ids["ngay_tien_ve"] = L.put(f"{k}.ngay_tien_ve", o.arrival.isoformat(), "", "như phương án vay của kênh")
    latest = next((c.latest_start for c in channel_clocks(ov, ctx.sme_id, ctx.clock) if c.product == o.product), None)
    if latest:
        ids["bat_dau_cham_nhat"] = L.put(f"{k}.bat_dau_cham_nhat", latest.isoformat(), "",
                                         f"hạn mới − số ngày giải ngân − ngày bổ sung giấy ({ctx.clock.label})",
                                         inputs=(ids["han_moi"], "ho_so.ngay_bo_sung_giay"))
    ids["loi_giu_duoc"], ids["loi_rong"], kept, net = _profit(ctx, k, ids["so_tien"], covered, ids["tong_chi_phi"], o.cost)
    ids["phan_con_thieu"] = L.put(f"{k}.phan_con_thieu", max(0, ctx.need - covered), "VND",
                                  "max(0, nhu cầu vốn − phần nhu cầu giảm nhờ giãn − số tiền vay)",
                                  inputs=("nhu_cau_von", ids["ty_le_phu_pct"]))
    ids["ky_han_ngay"] = L.put(f"{k}.ky_han_ngay", o.tenor, "ngày", "kỳ hạn tối đa của kênh vay sau khi giãn",
                               sources=(Source("financing_products", o.product, "ky_han_toi_da_ngay"),))
    if o.deadline is not None:
        ids["han_can_tien"] = L.put(f"{k}.han_can_tien", o.deadline.isoformat(), "",
                                    "ngày chi bắt buộc sau khi dời hóa đơn + số ngày chủ doanh nghiệp tự xoay",
                                    inputs=(ids["han_moi"],), sources=(ctx.src("ngay_chi_trong_yeu, so_ngay_co_the_tu_xoay"),))
    bill_id = L.put(f"{k}.hoa_don", bill.amount, "VND", "số còn nợ của hóa đơn", sources=(src,))
    p = ds.products[o.product]
    return {
        "ma": "gian_va_vay", "loai": "gian_va_vay", "ten": f"Giãn {days} ngày rồi vay {p['ten_san_pham']}",
        "hang": None, "la_vpbank": o.provider == VPBANK, "ap_dung_duoc": True, "ly_do_khong_ap_dung": None,
        "kenh": o.product, "so_ngay_gian": days, "ma_hoa_don": bill.bill_id, "han_moi": sh.new_date,
        "thanh_phan": [{"ma": bill.bill_id, "so_tien": bill.amount, "so_ngay_gian": days,
                        "ma_phep_tinh": {"so_tien": bill_id, "so_ngay_gian": ids["so_ngay_gian"]}},
                       {"ma": o.product, "so_tien": o.amount, "ma_phep_tinh": {"so_tien": ids["so_tien"]}}],
        "so_tien": o.amount, "ty_le_phu_pct": round(100 * covered / ctx.need, 1),
        "phan_con_thieu": max(0, ctx.need - covered), "tong_chi_phi": o.cost, "ngay_tien_ve": o.arrival,
        "han_can_tien": o.deadline, "kip_han": True, "ky_han_ngay": o.tenor, "bat_dau_cham_nhat": latest,
        "tai_san": COLLATERAL.get(p["yeu_cau_tsbd"], p["yeu_cau_tsbd"]),
        "giay_to": _missing_doc_names(ctx), "loi_giu_duoc": kept, "loi_rong": net,
        "chi_de_chon": optional,
        "rui_ro": [say(f"Không giãn được {{{k}.so_ngay_gian}} ngày thì " +
                       ("phải vay đủ nhu cầu ban đầu" if optional else "khoản vay về trễ") +
                       "; lời hứa chỉ vào kế hoạch khi RM xác nhận")],
        "dieu_kien": [say(("Số tiền vay này chỉ đủ" if optional else "Chỉ kịp") +
                          f" nếu nhà cung cấp đồng ý dời hóa đơn {{{k}.ma_hoa_don}} thêm " +
                          ("" if optional else "ít nhất ") + f"{{{k}.so_ngay_gian}} ngày, sang {{{k}.han_moi:ngay}}"),
                      "Đủ điều kiện hồ sơ theo tiêu chí sản phẩm, chưa phải kết quả thẩm định"],
        "ma_phep_tinh": ids,
    }


def table(ctx: Ctx, structural_loss: bool) -> tuple[list[Option], list[dict]]:
    """Cả bảng ``phuong_an``: vay (theo hạng), ghép kênh, giãn cầu nối, rồi các cách không vay."""
    _base(ctx)
    ranked, rows = loan_options(ctx)
    bill = key_bill(ctx.ds, ctx.sme_id)
    for extra in (combo_row(ctx, ranked), bridge_row(ctx, ranked, bill)):
        if extra is not None:
            rows.append(extra)
    rows += [supplier_row(ctx, bill, structural_loss), collect_row(ctx), owner_row()]
    return ranked, rows


# ---------------------------------------------------------------- VPBank gần nhất (T012)

def vpbank_nearest(ctx: Ctx, rows: list[dict], advise_against: bool) -> dict | None:
    """Đề mục 6.3: ở phạm vi thị trường, nếu hạng 1 không phải VPBank thì nêu phương án VPBank gần nhất, so sánh,
    và điều gì khiến nó tốt hơn; không sản phẩm VPBank nào đủ điều kiện thì nêu điều kiện chặn sản phẩm gần nhất.

    ``None`` khi hạng 1 đã là VPBank, hồ sơ thuộc phạm vi chỉ VPBank, hoặc không cần vốn."""
    ds = ctx.ds
    case = ds.case(ctx.sme_id)
    if case["pham_vi_tu_van"] != "thi_truong" or ctx.need == 0:
        return None
    loans = sorted((r for r in rows if r["loai"] == "vay" and r["ap_dung_duoc"]), key=lambda r: r["hang"])
    top = loans[0] if loans else None
    if top is not None and top["la_vpbank"]:
        return None
    L, say = ctx.led, ctx.say
    k = "vpbank_gan_nhat"
    vpb = [r for r in loans if r["la_vpbank"]]
    base = {"so_voi": top["ma"] if top else None, "chi_de_so_sanh": advise_against}
    if vpb:
        return {**base, **_compare(ctx, vpb[0], top, k)}
    # Không sản phẩm VPBank nào dùng được: nêu điều kiện chặn sản phẩm gần nhất.
    unusable = [r for r in rows if r["loai"] == "vay" and not r["ap_dung_duoc"] and r["la_vpbank"]]
    if unusable:
        r = unusable[0]
        return {**base, "ma": r["ma"], "ten": r["ten"], "hang": None, "dieu_kien_chan": r["ly_do_khong_ap_dung"],
                "dieu_kien_so": None, "tot_hon_khi": [], "ma_phep_tinh": {}}
    blocked = [v for v in evaluate_case(ds, ctx.sme_id) if not v.eligible
               and ds.products[v.product]["nha_cung_cap"] == VPBANK]
    if not blocked:
        return {**base, "ma": None, "ten": None, "hang": None, "dieu_kien_so": None, "tot_hon_khi": [],
                "dieu_kien_chan": "Không có sản phẩm VPBank nào trong phạm vi tư vấn của hồ sơ", "ma_phep_tinh": {}}
    v = max(blocked, key=lambda v: (v.condition, -len(v.reason)))  # vướng điều kiện càng sau thì càng gần đạt
    return {**base, "ma": v.product, "ten": ds.products[v.product]["ten_san_pham"], "hang": None,
            "dieu_kien_so": v.condition, "dieu_kien_chan": _blocker_text(ctx, v, k), "tot_hon_khi": [],
            "ma_phep_tinh": {}}


def _blocker_text(ctx: Ctx, v, k: str) -> str:
    """Câu điều kiện chặn, kèm số của hồ sơ và của sản phẩm khi có."""
    L, say, e = ctx.led, ctx.say, v.evidence
    L.put(f"{k}.dieu_kien", v.condition, "", "số điều kiện Phụ lục A bị vướng đầu tiên",
          sources=(Source("financing_products", v.product, "điều kiện Phụ lục A"),))
    head = f"{v.product}, điều kiện {{{k}.dieu_kien}} của Phụ lục A: "
    if v.code == "c4_revenue":
        L.put(f"{k}.doanh_thu", e["doanh_thu"], "VND", "doanh thu 12 tháng của hồ sơ",
              sources=(ctx.src("doanh_thu_12_thang_vnd"),))
        L.put(f"{k}.doanh_thu_toi_thieu", e["toi_thieu"], "VND", "doanh thu tối thiểu của sản phẩm",
              sources=(Source("financing_products", v.product, "doanh_thu_toi_thieu_vnd"),))
        L.put(f"{k}.doanh_thu_con_thieu", e["toi_thieu"] - e["doanh_thu"], "VND", "tối thiểu − doanh thu",
              inputs=(f"{k}.doanh_thu", f"{k}.doanh_thu_toi_thieu"))
        return say(head + f"doanh thu {{ho_so.so_thang_lich_su}} tháng {{{k}.doanh_thu:trieu}}, dưới mức tối thiểu "
                   f"{{{k}.doanh_thu_toi_thieu:trieu}} (thiếu {{{k}.doanh_thu_con_thieu:trieu}})")
    if v.code == "c2_cic":
        L.put(f"{k}.nhom_no_cic", e["cic"], "nhóm", "nhóm nợ CIC của hồ sơ", sources=(ctx.src("nhom_no_cic"),))
        L.put(f"{k}.cic_toi_da", e["cap"], "nhóm", "nhóm nợ CIC tối đa sản phẩm nhận",
              sources=(Source("financing_products", v.product, "cic_toi_da"),))
        return say(head + f"nhóm nợ CIC {{{k}.nhom_no_cic}} vượt trần {{{k}.cic_toi_da}}")
    return say(head + v.reason)


def _compare(ctx: Ctx, v: dict, top: dict, k: str) -> dict:
    """So phương án VPBank ``v`` với hạng 1 ``top``, và nêu điều gì khiến nó tốt hơn."""
    L, say, ds = ctx.led, ctx.say, ctx.ds
    kv, kt = f"phuong_an.{slug(v['ma'])}", f"phuong_an.{slug(top['ma'])}"
    ids = {"chenh_chi_phi": L.put(f"{k}.chenh_chi_phi", v["tong_chi_phi"] - top["tong_chi_phi"], "VND",
                                  "tổng chi phí VPBank − tổng chi phí hạng 1",
                                  inputs=(f"{kv}.tong_chi_phi", f"{kt}.tong_chi_phi")),
           "chenh_ty_le_phu_pct": L.put(f"{k}.chenh_ty_le_phu_pct",
                                        round(v["ty_le_phu_pct"] - top["ty_le_phu_pct"], 1), "điểm %",
                                        "tỷ lệ phủ VPBank − tỷ lệ phủ hạng 1",
                                        inputs=(f"{kv}.ty_le_phu_pct", f"{kt}.ty_le_phu_pct")),
           "som_hon_ngay": L.put(f"{k}.som_hon_ngay", (top["ngay_tien_ve"] - v["ngay_tien_ve"]).days, "ngày",
                                 "ngày tiền về của hạng 1 − ngày tiền về của VPBank",
                                 inputs=(f"{kv}.ngay_tien_ve", f"{kt}.ngay_tien_ve"))}
    better: list[str] = []
    pv = ds.products[v["ma"]]
    lo, hi = to_float(pv["lai_suat_nam_toi_thieu"]), to_float(pv["lai_suat_nam_toi_da"])
    days = L.get(f"{kv}.so_ngay_dung_von").value
    if v["ty_le_phu_pct"] >= top["ty_le_phu_pct"] and v["tong_chi_phi"] > top["tong_chi_phi"] and days:
        fee = to_float(pv["phi_khoan_vay_pct"])
        r = (top["tong_chi_phi"] / v["so_tien"] - fee) * 365 / days
        ids["lai_hoa_von_pct"] = L.put(f"{k}.lai_hoa_von_pct", round(100 * r, 2), "%/năm",
                                       "(chi phí hạng 1 ÷ số tiền VPBank − phí VPBank) × 365 ÷ số ngày dùng vốn",
                                       inputs=(f"{kt}.tong_chi_phi", f"{kv}.so_tien", f"{kv}.so_ngay_dung_von"))
        L.put(f"{k}.lai_toi_thieu_pct", round(100 * lo, 2), "%/năm", "đầu dưới dải lãi công bố của sản phẩm",
              sources=(Source("financing_products", v["ma"], "lai_suat_nam_toi_thieu"),))
        if r >= lo:
            better.append(say(f"Lãi {v['ma']} thương lượng được từ {{{k}.lai_hoa_von_pct:pct}} một năm trở xuống "
                              f"(đang tính {{{kv}.lai_suat_nam_pct:pct}}, dải công bố từ {{{k}.lai_toi_thieu_pct:pct}})"))
        else:
            better.append(say(f"Kể cả ở lãi thấp nhất của dải ({{{k}.lai_toi_thieu_pct:pct}} một năm) vẫn đắt hơn "
                              f"{top['ma']}; chỉ tốt hơn vì các lý do khác dưới đây"))
    elif v["tong_chi_phi"] <= top["tong_chi_phi"]:
        better.append(say(f"Rẻ hơn {top['ma']} nhưng xếp sau vì điểm tham chiếu thấp hơn (phủ, kịp hạn, kỳ hạn)"))
    if v["ty_le_phu_pct"] > top["ty_le_phu_pct"]:
        better.append(say(f"Phủ {{{kv}.ty_le_phu_pct:pct}} nhu cầu, nhiều hơn {{{kt}.ty_le_phu_pct:pct}} của {top['ma']}"))
    early = (top["ngay_tien_ve"] - v["ngay_tien_ve"]).days
    if early > 0:
        if top.get("han_can_tien") is not None and v.get("han_can_tien") is not None:
            ids["du_phong_hang_1"] = L.put(f"{k}.du_phong_hang_1", (top["han_can_tien"] - top["ngay_tien_ve"]).days,
                                           "ngày", "hạn cần tiền − ngày tiền về của hạng 1",
                                           inputs=(f"{kt}.han_can_tien", f"{kt}.ngay_tien_ve"))
            better.append(say(f"Tiền về sớm hơn {{{k}.som_hon_ngay}} ngày: tốt hơn nếu hồ sơ của {top['ma']} chậm quá "
                              f"{{{k}.du_phong_hang_1}} ngày hoặc ngày chi bị kéo sớm"))
        else:
            better.append(say(f"Tiền về sớm hơn {{{k}.som_hon_ngay}} ngày"))
    pt = ds.products[top["ma"]]
    if pt["yeu_cau_tsbd"] in PLEDGE and pv["yeu_cau_tsbd"] not in PLEDGE:
        # Lợi thế "không phải thế chấp" chỉ đúng khi bỏ tài sản đi mà vẫn đủ điều kiện và vay được số tiền này (#64).
        trong = {**ds.case(ctx.sme_id), "loai_tsbd": "khong", "gia_tri_tsbd_vnd": "0"}
        tran = amount_cap(trong, pv) if check(trong, pv).eligible else 0
        if tran >= v["so_tien"]:
            better.append(f"Không phải thế chấp như {top['ma']}: tốt hơn nếu khách không muốn cầm cố "
                          f"{COLLATERAL[pt['yeu_cau_tsbd']]}")
        elif tran:
            L.put(f"{k}.vay_tin_chap", int(tran), "VND", "số tiền tối đa của sản phẩm khi không có tài sản bảo đảm",
                  sources=(Source("docs/recommendation-logic.md", v["ma"], "trần vay khi không có tài sản"),))
            L.put(f"{k}.phu_tin_chap_pct", round(100 * tran / ctx.need, 1), "%", "số vay tín chấp ÷ nhu cầu",
                  inputs=(f"{k}.vay_tin_chap", "nhu_cau_von"))
            better.append(say(f"Nếu khách không cầm cố tài sản như {top['ma']} đòi hỏi, {v['ma']} chỉ cho vay tín chấp "
                              f"tối đa {{{k}.vay_tin_chap:trieu}}, phủ {{{k}.phu_tin_chap_pct:pct}} nhu cầu"))
    return {"ma": v["ma"], "ten": v["ten"], "hang": v["hang"], "chenh_chi_phi": v["tong_chi_phi"] - top["tong_chi_phi"],
            "chenh_ty_le_phu_pct": round(v["ty_le_phu_pct"] - top["ty_le_phu_pct"], 1), "som_hon_ngay": early,
            "lai_hoa_von_pct": L.get(ids["lai_hoa_von_pct"]).value if "lai_hoa_von_pct" in ids else None,
            "tot_hon_khi": better, "dieu_kien_chan": None, "dieu_kien_so": None, "ma_phep_tinh": ids}
