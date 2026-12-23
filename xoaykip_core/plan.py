"""Gói mọi phần của lõi thành một kế hoạch cho một hồ sơ, kèm sổ phép tính.

Đây là đầu ra mà giao diện (luồng C) và bộ đọc tin (luồng B) dùng. ``to_dict`` trả về dữ liệu
JSON được: mọi số tiền là VND nguyên, mọi ngày là ISO. Hợp đồng: ``specs/001-xoay-kip-mvp/contracts/api.md``.

Khối mới (T010–T015, T031, T061): ``phan_tich``, ``phuong_an``, ``vpbank_gan_nhat``, ``khuyen_nghi``,
``chuan_bi_ho_so``, ``canh_bao_no_goc``, ``loi_hua_da_xac_nhan`` và ``plan_hash``. Web chỉ lấy lời khuyên từ
``khuyen_nghi``, không suy ra từ ``rut_dung_ngay`` hay ``tham_chieu``.
"""
from __future__ import annotations

import dataclasses
import datetime as dt
import hashlib
import json
from typing import Iterable

from .cash import cash_position
from .clock import DEFAULT_CLOCK, HORIZON_WEEKS, Clock, D0, parse, week_end, week_of, week_start
from .compare import compare
from .data import Dataset, to_int
from .deadline import channel_clocks, summary as deadline_summary
from .dossier import household, prepare as prepare_dossier, principal_warning
from .drawdown import plan as drawdown_plan
from .eligibility import evaluate_case
from .gate import CIC_FROM, evaluate as gate
from .guard import Writer, to_codes
from .intake import ConfirmedPromise
from .ledger import Ledger, Source
from .negotiation import advise, draft_ask, key_bill, record as record_negotiation
from .options import Ctx, table as option_table, vpbank_nearest
from .overlay import shift_payable
from .recommend import pick, recommend, rm_pick
from .reconcile import mismatches
from .reference import STRUCTURAL_GAP, structural_gap

# Ba mức tin cậy của ngày đến hạn một khoản chi (góp ý mentor 19/12, phục vụ tình huống 4).
TIN_CAY = {
    1: "Hóa đơn hoặc hợp đồng",
    2: "Suy ra từ sao kê và lịch chi định kỳ",
    3: "Khách hoặc nhà cung cấp báo; chỉ dùng khi RM đã xác nhận",
}


@dataclasses.dataclass
class Plan:
    sme_id: str
    clock: str
    data: dict
    ledger: Ledger
    ids_of: dict = dataclasses.field(default_factory=dict, repr=False)  # câu → mã phép tính (Writer.ids_of)
    view: object = dataclasses.field(default=None, repr=False, compare=False)  # dataset đã áp lời hứa
    clock_used: object = dataclasses.field(default=None, repr=False, compare=False)  # Clock đã nhận số ngày giấy

    @property
    def plan_hash(self) -> str:
        return self.data["plan_hash"]


def _ten_san_pham(p: dict) -> str:
    """Tên để người đọc: tên sản phẩm, thêm đơn vị cho vay nếu tên chưa nói."""
    ten, ncc = p["ten_san_pham"], p["nha_cung_cap"]
    return ten if ncc in ten else f"{ten} ({ncc})"


def build(ds: Dataset, sme_id: str, clock: Clock = DEFAULT_CLOCK, *, cic_from: int = CIC_FROM,
          doc_days: dict[str, int] | None = None, promises: Iterable = (), chon: str | None = None) -> Plan:
    """``cic_from``: tín hiệu CIC của F3 bật từ nhóm nợ này. ``doc_days``: số ngày RM nhập cho từng giấy.

    ``promises``: lời hứa giãn nợ **đã được RM xác nhận** (T031), mỗi lời hứa là ``intake.ConfirmedPromise`` hoặc
    dict ``{ma_hoa_don, ngay_gian_them, phu_phi_pct}`` (dạng lưu trong ``app.db``). Lõi dời hóa đơn theo lời hứa rồi
    tính lại toàn bộ kế hoạch trên dự báo mới; lời hứa chưa xác nhận không bao giờ được đưa vào đây.

    ``chon``: mã cách RM chọn trong ``phuong_an``. ``khuyen_nghi``, giấy tờ và bản cho khách soạn theo cách đó, nên
    ``plan_hash`` cũng đổi; ``de_xuat`` luôn giữ cách máy đề xuất. Chọn đúng cách máy đề xuất thì như không chọn. Cách
    không dùng được thì báo ``recommend.KhongChonDuoc``."""
    clock = clock.with_doc_days(doc_days or {})
    led = Ledger(sme_id)
    say = Writer(led)
    ds, kept = _apply_promises(ds, sme_id, promises, led)
    case = ds.case(sme_id)
    pos = cash_position(ds, sme_id, ledger=led)
    led.ensure("ngay_danh_gia", D0.isoformat(), "", "ngày đánh giá của dataset (D0, docs/business-context.md)")
    data: dict = {
        "sme_id": sme_id,
        "ngay_danh_gia": D0.isoformat(),
        "cach_dem_ngay": clock.name,
        "nhan_cach_dem": clock.label,
        "so_ngay_giay_rm_nhap": dict(clock.doc_overrides),
        "cic_tu_nhom": cic_from,
        "ho_so": {k: case[k] for k in ("loai_hinh", "nganh", "pham_vi_tu_van", "nhom_no_cic", "ngay_chi_trong_yeu",
                                       "so_ngay_co_the_tu_xoay")},
        "loi_hua_da_xac_nhan": kept,
        "dong_tien": {
            "so_du_cuoi_tuan": pos.balances,
            "so_du_thap_nhat": pos.min_balance,
            "tuan_thap_nhat": pos.week_of_min,
            "tuan_am_dau_tien": pos.first_negative_week,
            "muc_an_toan": pos.buffer,
            "nhu_cau_von": pos.need,
        },
        "san_pham": [{**dataclasses.asdict(v), "ten": _ten_san_pham(ds.products[v.product])} for v in evaluate_case(ds, sme_id)],
        "giay_thieu": [{"ma": r["ma_ho_so"], "ten": r["ten_ho_so"]} for r in ds.missing_docs(sme_id)],
    }
    data["phan_tich"] = phan_tich(ds, sme_id, pos, led, say, {p["ma_hoa_don"] for p in kept})
    ctx = Ctx.of(ds, sme_id, clock, led, say)
    data["phan_tich"]["ho_kinh_doanh"] = household(ctx)
    data["canh_bao_no_goc"] = principal_warning(ctx)
    data["canh_bao_lech"] = mismatches(ds, sme_id, led, say)
    if pos.need == 0:
        data["ket_luan"] = "khong_can_von"
        data["phuong_an"], data["vpbank_gan_nhat"], data["chuan_bi_ho_so"], data["co_nen_vay"] = [], None, None, None
        data["de_xuat"] = {"phuong_an": None, "hanh_dong": "khong_vay", "rm_chon_khac": False}
        data["khuyen_nghi"] = recommend(ctx, [], None, has_ceiling=False, jit_product=None)
        return _finish(ds, sme_id, clock, data, led, say)

    dd = drawdown_plan(ds, sme_id, ledger=led)
    g = gate(ds, sme_id, ledger=led, cic_from=cic_from)
    led.ensure("cong_vay.cic_tu_nhom", cic_from, "nhóm", "tín hiệu CIC bật từ nhóm nợ này (tham số của đội)")
    data["tham_chieu"] = _decision(dd.reference)
    data["rut_dung_ngay"] = {**_decision(dd.just_in_time), "ngay_can_tien": dd.need_date, "tiet_kiem": dd.saving}
    data["co_nen_vay"] = {"ket_luan": g.verdict, "so_tin_hieu": g.count, "nguong": g.threshold,
                          "tin_hieu": [dataclasses.asdict(s) for s in g.signals]}
    data["dong_ho_han"] = {
        "tom_tat": deadline_summary(ds, sme_id, doc_days),
        "kenh": [dataclasses.asdict(c) for c in channel_clocks(ds, sme_id, clock)],
    }
    adv = advise(ds, sme_id, 30, 0.0, clock=clock)
    if adv.ceiling is not None:
        record_negotiation(led, sme_id, adv)
    data["dam_phan"] = {"loi_khuyen_30_ngay_0pct": _advice(adv)}
    ask = draft_ask(ds, sme_id, led, clock=clock) if adv.action not in ("chuyen_rm", "khong_can_gian") else None
    if ask is not None:
        data["dam_phan"]["tin_xin_gian"] = {"van_ban": ask.text, "hop_le": ask.ok, "vi_pham": ask.violations,
                                            "ma_phep_tinh": ask.used}
    data["so_voi_tham_chieu"] = [dataclasses.asdict(r) for r in compare(ds, sme_id, clock, cic_from)]

    loss = structural_gap(case) < STRUCTURAL_GAP
    _, rows = option_table(ctx, loss)
    data["phuong_an"] = rows
    data["vpbank_gan_nhat"] = vpbank_nearest(ctx, rows, g.advise_against)
    jit = dd.just_in_time.choice.product if dd.just_in_time.borrows else None
    picked, action = (None, "khong_vay") if g.advise_against else pick(rows)
    mine = rm_pick(rows, g, chon) if chon and chon != (picked or {}).get("ma") else None
    if g.advise_against:  # chỉ còn xin giãn và việc thay thế: đã nằm sẵn trong khuyến nghị không vay
        mine = None
    data["de_xuat"] = {"phuong_an": picked["ma"] if picked else None, "hanh_dong": action, "rm_chon_khac": bool(mine)}
    data["khuyen_nghi"] = recommend(ctx, rows, g, has_ceiling="dam_phan.gia_tran" in led.entries, jit_product=jit, chon=mine)
    data["chuan_bi_ho_so"] = prepare_dossier(ctx, data["khuyen_nghi"], rows)
    return _finish(ds, sme_id, clock, data, led, say)


def _finish(ds, sme_id: str, clock: Clock, data: dict, led: Ledger, say: Writer) -> Plan:
    data["loi_chot_chan"] = say.errors  # phải rỗng; bài kiểm chặn mọi câu có số không truy được
    _contract_view(data)
    data = to_codes(_jsonable(data), ds, sme_id)  # T014: không tên công ty, đối tác, mã số thuế trong kế hoạch
    data["plan_hash"] = plan_hash(data)
    return Plan(sme_id, clock.name, data, led, dict(say.ids_of), view=ds, clock_used=clock)


HAN_TU = {1: "hoa_don_hop_dong", 2: "suy_ra_sao_ke", 3: "khach_tu_khai"}
KET_HOP = ("vay_ghep", "gian_va_vay")
NO_DOSSIER = {
    "khong_can_lam_gi": "Không cần vốn thêm trong kỳ dự báo: chưa cần chuẩn bị hồ sơ vay",
    "khong_vay": "Không có hồ sơ vay cần chuẩn bị: khuyến nghị không vay thêm",
    "gian_no": "Chưa có khoản vay cần chuẩn bị hồ sơ: khuyến nghị xin nhà cung cấp giãn trước",
}


def _contract_view(data: dict) -> None:
    """Dạng mà contracts/api.md (bản góp ý mentor, #32) và web dùng. Bản chi tiết giữ ở ``chi_tiet`` và ``kieu``."""
    nn = (data.get("phan_tich") or {}).get("nguyen_nhan")
    if nn:
        nn["han_tu"] = HAN_TU.get(nn.get("muc_tin_cay"))
    for r in data.get("phuong_an") or []:
        r["kieu"] = r["loai"]  # vay | vay_ghep | gian_va_vay | khong_vay
        if r["loai"] in KET_HOP:
            r["loai"] = "ket_hop"
        r.setdefault("thanh_phan", [])
        r["con_thieu"] = r.get("phan_con_thieu")
        r["loi_nhuan_gop_giu_duoc"] = r.get("loi_giu_duoc")
        mp = r.setdefault("ma_phep_tinh", {})
        for alias, field in (("con_thieu", "phan_con_thieu"), ("loi_nhuan_gop_giu_duoc", "loi_giu_duoc")):
            if field in mp:
                mp[alias] = mp[field]  # T015: tên mới của hợp đồng mở cùng phép tính
        r["ly_do_khong_tinh_loi_rong"] = None if r.get("loi_rong") is not None else r.get("ly_do_khong_ap_dung")
    v = data.get("vpbank_gan_nhat")
    if v:
        v["chi_tham_khao"] = bool(v.get("chi_de_so_sanh"))
        better = v.get("tot_hon_khi") or []
        v["tot_hon_khi_ds"] = list(better)
        v["tot_hon_khi"] = "; ".join(better)
    h = data.get("chuan_bi_ho_so")
    action = (data.get("khuyen_nghi") or {}).get("hanh_dong")
    if h is None:
        data["chuan_bi_ho_so"] = {
            "can_chuan_bi": False, "san_pham": [], "ngan_hang_tu_lay": [], "khach_dua": [], "con_thieu": [],
            "bat_dau_cham_nhat": None, "muc_dich": NO_DOSSIER.get(action, NO_DOSSIER["khong_vay"]),
            "nguon_tra": [], "nguon_tra_du": None, "dieu_kien_kem": None, "ho_kinh_doanh": None, "ma_phep_tinh": {},
            "chi_tiet": {"ngan_hang_tu_lay": [], "khach_dua": [], "con_thieu": []}}
    else:
        h["can_chuan_bi"] = True
        h["chi_tiet"] = {k: h[k] for k in ("ngan_hang_tu_lay", "khach_dua", "con_thieu")}
        h["ngan_hang_tu_lay"] = [x["ten"] for x in h["chi_tiet"]["ngan_hang_tu_lay"]]
        h["khach_dua"] = [x["ten"] for x in h["chi_tiet"]["khach_dua"]]
        h["con_thieu"] = [f"{x['ten']} ({x['ma']})" for x in h["chi_tiet"]["con_thieu"]]
    if data.get("canh_bao_no_goc") is None:
        data["canh_bao_no_goc"] = {"du_no": 0, "lai_trong_du_bao_thang": 0, "cau_hoi": None, "ma_phep_tinh": {}}


def plan_hash(data: dict) -> str:
    """SHA-256 của JSON kế hoạch đã sắp khóa (data-model.md). Đổi số liệu, lời hứa, số ngày giấy hay ngưỡng thì đổi."""
    body = {k: v for k, v in data.items() if k != "plan_hash"}
    raw = json.dumps(body, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


# ---------------------------------------------------------------- lời hứa đã xác nhận (T031)

def _promise_fields(p, sme_id: str) -> tuple[str, int, float, str | None]:
    if isinstance(p, ConfirmedPromise):
        if p.offer.sme_id != sme_id:
            raise ValueError(f"Lời hứa của {p.offer.sme_id} không dùng được cho {sme_id}")
        return p.offer.bill.bill_id, p.offer.days, p.offer.surcharge_pct, p.confirmed_by
    if isinstance(p, dict):
        days, pct = p.get("ngay_gian_them"), p.get("phu_phi_pct") or 0
        if not isinstance(days, int) or isinstance(days, bool) or days < 0:
            raise ValueError(f"ngay_gian_them phải là số nguyên không âm: {days!r}")
        if not isinstance(pct, (int, float)) or isinstance(pct, bool) or not 0 <= pct < 100:
            raise ValueError(f"phu_phi_pct phải trong [0, 100): {pct!r}")
        return p["ma_hoa_don"], days, float(pct), p.get("rm_id")
    raise TypeError(f"Lời hứa không hợp lệ: {p!r}")


def _apply_promises(ds, sme_id: str, promises: Iterable, led: Ledger):
    kept = []
    for i, p in enumerate(promises, 1):
        bill_id, days, pct, rm = _promise_fields(p, sme_id)
        ds, sh = shift_payable(ds, sme_id, bill_id, days, pct)
        src = Source("loi_hua", bill_id, "RM đã xác nhận")
        k = f"loi_hua.{i}"
        led.record(f"{k}.han_cu", sh.old_date.isoformat(), "", "max(hạn hóa đơn, 03/12/2026) trước lời hứa",
                   sources=(Source("accounts_payable", bill_id, "han_thanh_toan"),))
        led.record(f"{k}.ngay_gian_them", days, "ngày", "số ngày nhà cung cấp hứa, RM đã xác nhận", sources=(src,))
        led.record(f"{k}.han_moi", sh.new_date.isoformat(), "", "hạn cũ + số ngày giãn",
                   inputs=(f"{k}.han_cu", f"{k}.ngay_gian_them"))
        led.record(f"{k}.phu_thu", sh.extra, "VND", "giá trị hóa đơn × phụ thu %, trả cùng lúc với hóa đơn",
                   sources=(src,))
        kept.append({"ma_hoa_don": bill_id, "nha_cung_cap": sh.party, "ngay_gian_them": days, "phu_phi_pct": pct,
                     "phu_phi_vnd": sh.extra, "han_cu": sh.old_date, "han_moi": sh.new_date,
                     "muc_tin_cay": 3, "nhan_tin_cay": TIN_CAY[3], "rm_xac_nhan": bool(rm),
                     "ma_phep_tinh": {"han_moi": f"{k}.han_moi", "phu_phi_vnd": f"{k}.phu_thu"}})
    return ds, kept


# ---------------------------------------------------------------- phân tích (T010)

def phan_tich(ds, sme_id: str, pos, led: Ledger, say: Writer, promised: set[str]) -> dict:
    """Analyze và Forecast của đề mục 6.2: dòng tiền tuần, thiếu thực tế tách khỏi mức đệm, nguyên nhân, phải thu,
    phải trả, chi định kỳ, dư nợ, hạn mức còn trống và giả định. Mọi số có mã trong sổ."""
    case = ds.case(sme_id)
    L = led
    weeks = ds.weeks(sme_id)
    fsrc = Source("weekly_cashflow_forecast", sme_id, "thu_ky_vong_vnd, chi_ky_vong_vnd, so_du_cuoi_vnd")
    L.record("phan_tich.so_tuan_du_bao", HORIZON_WEEKS, "tuần", "số tuần của dự báo", sources=(fsrc,))
    tuan = [{"tuan": w.tuan, "tu": w.ngay_bat_dau, "den": w.ngay_ket_thuc, "thu": w.thu, "chi": w.chi, "so_du": b,
             "am": b < 0, "duoi_muc_an_toan": b < pos.buffer} for w, b in zip(weeks, pos.balances)]
    ids = {"thieu_thuc_te": "thieu_thuc_te", "muc_dem": "muc_dem_an_toan", "nhu_cau": "nhu_cau_von",
           "so_du_thap_nhat": "so_du_thap_nhat", "tien_dau_ky": "tien_dau_ky"}
    out: dict = {"tuan": tuan, "nguon_tuan": str(fsrc), "tien_dau_ky": to_int(case["tien_kha_dung_vnd"]),
                 "thieu_thuc_te": pos.factual_deficit, "muc_dem": pos.buffer, "nhu_cau": pos.need,
                 "so_du_thap_nhat": pos.min_balance, "tuan_thap_nhat": pos.week_of_min}

    if pos.first_episode:
        a, b = pos.first_episode
        ids["thieu_tu"] = L.put("phan_tich.thieu_tu", week_start(a).isoformat(), "",
                                "ngày đầu của tuần đầu tiên số dư âm", inputs=("tuan_am_dau_tien",))
        ids["thieu_den"] = L.put("phan_tich.thieu_den", week_end(b).isoformat(), "",
                                 "ngày cuối của tuần âm cuối trong đợt âm đầu tiên", inputs=("so_tuan_am_dot_dau",))
        out.update(thieu_tu=week_start(a), thieu_den=week_end(b), so_tuan_thieu=b - a + 1)
    else:
        out.update(thieu_tu=None, thieu_den=None, so_tuan_thieu=0)
    below = pos.weeks_below_buffer
    out["duoi_muc_an_toan_tu"] = week_start(below[0]) if below else None

    # Nguyên nhân: hóa đơn nhà cung cấp chính, nếu đến hạn trước hoặc trong tuần số dư thấp nhất.
    bill = key_bill(ds, sme_id)
    cause = None
    if bill is not None and pos.need and week_of(max(bill.due, D0)) <= pos.week_of_min:
        bsrc = Source("accounts_payable", bill.bill_id, "supplier_id, con_lai_vnd, han_thanh_toan")
        supplier = next(r["supplier_id"] for r in ds.open_payables(sme_id) if r["bill_id"] == bill.bill_id)
        level = 3 if bill.bill_id in promised else 1
        cause = {"ma_hoa_don": bill.bill_id, "nha_cung_cap": supplier, "so_tien": bill.amount, "han": bill.due,
                 "tuan": week_of(max(bill.due, D0)), "muc_tin_cay": level, "nhan_tin_cay": TIN_CAY[level],
                 "ma_phep_tinh": {"so_tien": L.put("phan_tich.nguyen_nhan.so_tien", bill.amount, "VND",
                                                   "số còn nợ của hóa đơn", sources=(bsrc,)),
                                  "han": L.put("phan_tich.nguyen_nhan.han", bill.due.isoformat(), "",
                                               "hạn thanh toán", sources=(bsrc,))}}
        L.record("phan_tich.nguyen_nhan.ma_hoa_don", bill.bill_id, "", "hóa đơn chính gây thiếu tiền", sources=(bsrc,))
        L.record("phan_tich.nguyen_nhan.nha_cung_cap", supplier, "", "mã nhà cung cấp", sources=(bsrc,))
    out["nguyen_nhan"] = cause
    gap = structural_gap(case)
    others = []
    if gap < STRUCTURAL_GAP:
        L.record("phan_tich.bien_gop_pct", round(100 * float(case["loi_nhuan_gop_pct"]), 1), "%", "biên lợi nhuận gộp",
                 sources=(Source("working_capital_cases", sme_id, "loi_nhuan_gop_pct"),))
        L.record("phan_tich.chi_phi_van_hanh_pct", round(100 * float(case["chi_phi_van_hanh_tren_doanh_thu"]), 1), "%",
                 "chi phí vận hành trên doanh thu",
                 sources=(Source("working_capital_cases", sme_id, "chi_phi_van_hanh_tren_doanh_thu"),))
        others.append(say("Lỗ từ hoạt động chính: biên gộp {phan_tich.bien_gop_pct:pct} thấp hơn chi phí vận hành "
                          "{phan_tich.chi_phi_van_hanh_pct:pct} doanh thu"))
    out["nguyen_nhan_chinh"] = "lo_hoat_dong" if gap < STRUCTURAL_GAP else \
        "hoa_don_nha_cung_cap" if cause else "dong_tien_tuan" if pos.need else None

    # Phải thu, phải trả, chi định kỳ.
    ar = sorted(ds.open_receivables(sme_id), key=lambda r: (r["ngay_thu_du_kien"] or "", r["invoice_id"]))
    late = [r for r in ar if r["ngay_thu_du_kien"] and r["han_thanh_toan"]
            and parse(r["ngay_thu_du_kien"]) > max(parse(r["han_thanh_toan"]), D0)]
    if late:
        L.record("phan_tich.khach_tra_tre.so_hoa_don", len(late), "hóa đơn",
                 "hóa đơn khách có ngày thu dự kiến sau hạn hợp đồng",
                 sources=(Source("accounts_receivable", sme_id, "han_thanh_toan, ngay_thu_du_kien"),))
        L.record("phan_tich.khach_tra_tre.so_tien", sum(to_int(r["con_lai_vnd"]) for r in late), "VND",
                 "tổng số còn phải thu của các hóa đơn đó", sources=(Source("accounts_receivable", sme_id, "con_lai_vnd"),))
        others.append(say("{phan_tich.khach_tra_tre.so_hoa_don} hóa đơn khách dự kiến về sau hạn hợp đồng, tổng "
                          "{phan_tich.khach_tra_tre.so_tien:trieu}"))
    out["nguyen_nhan_khac"] = others
    out["khoan_phai_thu"] = [{"ma": r["invoice_id"], "khach": r["customer_id"], "loai_khach": r["phan_loai_khach"],
                              "so_tien": to_int(r["con_lai_vnd"]), "han_hop_dong": parse(r["han_thanh_toan"]),
                              "ngay_du_kien": parse(r["ngay_thu_du_kien"]),
                              "xac_nhan_cong_no": r["xac_nhan_cong_no"] == "1", "ngoai_te": r.get("ngoai_te") or "VND",
                              "nguon": f"accounts_receivable[{r['invoice_id']}]"} for r in ar]
    ap = sorted(ds.open_payables(sme_id), key=lambda r: (r["han_thanh_toan"], r["bill_id"]))
    out["khoan_phai_tra"] = [{"ma": r["bill_id"], "nha_cung_cap": r["supplier_id"], "so_tien": to_int(r["con_lai_vnd"]),
                              "han": parse(r["han_thanh_toan"]),
                              "muc_tin_cay": 3 if r["bill_id"] in promised else 1,
                              "nhan_tin_cay": TIN_CAY[3 if r["bill_id"] in promised else 1],
                              "nguon": f"accounts_payable[{r['bill_id']}]"} for r in ap]
    rec = ds.recurring(sme_id)
    out["chi_dinh_ky"] = [{"loai": r["loai"], "so_tien_thang": to_int(r["so_tien_moi_ky_vnd"]),
                           "ngay_trong_thang": to_int(r["ngay_trong_thang"]), "muc_tin_cay": 2, "nhan_tin_cay": TIN_CAY[2],
                           "nguon": f"recurring_expenses[{r['expense_id']}]"} for r in rec]
    them = getattr(ds, "chi_them", [])  # chỉ có khi RM đang thử tình huống cộng thêm khoản chi (F14)
    if them:
        out["chi_them"] = them
    csrc = lambda col: Source("working_capital_cases", sme_id, col)  # noqa: E731
    scalars = {
        "phai_thu": (sum(x["so_tien"] for x in out["khoan_phai_thu"]), "tổng còn phải thu của hóa đơn khách đang mở",
                     Source("accounts_receivable", sme_id, "con_lai_vnd")),
        "phai_tra": (sum(x["so_tien"] for x in out["khoan_phai_tra"]), "tổng còn phải trả của hóa đơn nhà cung cấp đang mở",
                     Source("accounts_payable", sme_id, "con_lai_vnd")),
        "chi_dinh_ky_thang": (sum(x["so_tien_thang"] for x in out["chi_dinh_ky"]), "tổng chi định kỳ một tháng",
                              Source("recurring_expenses", sme_id, "so_tien_moi_ky_vnd")),
        "du_no": (to_int(case["du_no_hien_huu_vnd"]), "dư nợ vay hiện hữu", csrc("du_no_hien_huu_vnd")),
        "han_muc_tong": (to_int(case["han_muc_tong_vnd"]), "tổng hạn mức tín dụng hiện có", csrc("han_muc_tong_vnd")),
        "han_muc_con": (to_int(case["han_muc_chua_dung_vnd"]), "hạn mức chưa dùng", csrc("han_muc_chua_dung_vnd")),
    }
    for name, (value, formula, src) in scalars.items():
        out[name] = value
        ids[name] = L.put(f"phan_tich.{name}", value, "VND", formula, sources=(src,))
    out["gia_dinh"] = [
        "Dự báo 26 tuần lấy từ weekly_cashflow_forecast; số dư đầu kỳ là tiền khả dụng ngày 03/12/2026.",
        "Mức đệm an toàn = max(14/30 × chi phí vận hành tháng, 30 triệu), theo luật tham chiếu BTC.",
        "Thiếu thực tế là phần âm thật; nhu cầu vốn = đưa số dư thấp nhất lên tới mức đệm, làm tròn lên triệu.",
        "Dự báo đã có tiền lãi của dư nợ hiện hữu nhưng chưa có tiền gốc.",
        "Khoản thu, khoản chi giả định về đúng ngày dự kiến; không cộng hóa đơn đang mở thêm lần nữa.",
        "Lãi suất là mức minh họa của dataset, không phải lãi thật của ngân hàng.",
        "Lời giữ được coi chi phí vận hành biến đổi theo doanh thu (giả định thận trọng của đội).",
    ] + (["Có lời hứa giãn nợ đã được RM xác nhận: dự báo đã dời các hóa đơn đó."] if promised else []) + (
        ["Đang thử có thưởng Tết: cộng thêm một tháng lương vào kỳ lương cuối trước Tết. Hỏi khách mức thưởng thật."]
        if them else [])
    out["ma_phep_tinh"] = ids
    return out


# ---------------------------------------------------------------- tiện ích

def _decision(d) -> dict:
    out = {"ma_quyet_dinh": d.code, "nhu_cau": d.need, "co_vay": d.borrows}
    if d.choice is not None:
        out["phuong_an"] = dataclasses.asdict(d.choice)
    return out


def _advice(a) -> dict:
    out = {k: v for k, v in dataclasses.asdict(a).items() if k != "ceiling"}
    if a.ceiling is not None:
        c = a.ceiling
        out["gia_tran_noi_bo"] = {"vnd": c.vnd, "pct": round(c.pct, 3), "lai_nam_tuong_duong_pct": None if c.annual_pct is None else round(c.annual_pct, 2),
                                  "chi_phi_vay_khong_gian": c.cost_now, "chi_phi_vay_sau_gian": c.cost_after,
                                  "bien_gop_lo_hang": c.lot_margin, "ngay_cau_noi": c.bridge_days,
                                  "ma_hoa_don": c.bill.bill_id}
    return out


def _jsonable(x):
    if isinstance(x, dict):
        return {k: _jsonable(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [_jsonable(v) for v in x]
    if isinstance(x, (dt.date, dt.datetime)):
        return x.isoformat()
    if isinstance(x, float) and x != x:
        return None
    if isinstance(x, float) and x in (float("inf"), float("-inf")):
        return None
    return x
