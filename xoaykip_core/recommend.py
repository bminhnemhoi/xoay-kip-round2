"""T013: khuyến nghị cho RM, từ cổng "có nên vay" (F3) và bảng phương án (T011).

Thứ tự quyết định:

1. Không cần vốn → ``khong_can_lam_gi``.
2. Cổng F3 khuyên không vay → ``khong_vay``: không trình bày gói vay nào như lời khuyên (FR-012), chỉ có việc
   thay thế. Lời ròng âm của kênh vay hạng 1 được nêu làm bằng chứng (góp ý mentor 19/12).
3. Có kênh phủ từ 70% về kịp → ``vay`` kênh hạng 1. Hạng 1 phủ chưa đủ mà ghép hai kênh phủ nhiều hơn → ``vay`` cặp
   ghép. Không kênh nào kịp nhưng giãn cầu nối được → ``gian_no`` (giãn rồi vay). Còn kênh kịp mà chỉ phủ một phần →
   ``vay`` một phần, phần còn lại là vốn chủ hoặc giãn. Không còn kênh vay nào → ``gian_no`` hoặc ``khong_vay``.

Mọi khuyến nghị ở dạng có điều kiện ("đủ điều kiện hồ sơ theo tiêu chí sản phẩm, chưa phải kết quả thẩm định"). Nguồn
trả nợ là hóa đơn khách hoặc đơn hàng có mã và ngày, về trong thời gian vay; không đủ thì ``nguon_tra_du = false`` kèm
câu RM cần hỏi khách. Điều kiện có giá trần phụ thu nằm riêng ở ``dieu_kien_noi_bo``, không vào bản gửi khách.
"""
from __future__ import annotations

import datetime as dt

from .clock import D0, HORIZON_WEEKS, parse
from .data import to_int
from .deadline import channel_clocks
from .gate import GateResult
from .ledger import Source
from .options import Ctx, slug
from .reference import FULL_COVER, collection_dates, recovery_date


# Việc RM bàn với khách theo từng tín hiệu đang bật, trước khi xem xét lại khoản vay.
NEXT_STEP = {
    "lo_co_cau": "Bàn với khách kế hoạch xử lý lỗ từ hoạt động chính trước khi xem xét bất kỳ khoản vay nào",
    "icr_duoi_1": "Bàn với khách cách tăng lời hoạt động đủ trả lãi trước khi vay thêm",
    "nguon_tra_chua_co_ten": "Xác định nguồn trả nợ có tên (hợp đồng, đơn hàng, hóa đơn khách đã xác nhận) rồi đánh giá lại",
    "khong_tra_noi_goc": "Lập lại kế hoạch dòng tiền với khách: số dư chưa hồi phục trong kỳ dự báo",
    "cic_hoac_qua_han": "Làm rõ với khách khoản nợ nhóm CIC hiện tại và kế hoạch xử lý",
}


KEYS = ("hanh_dong", "phuong_an", "loai_phuong_an", "so_tien", "ngay", "ngay_tra", "nop_ho_so_cham_nhat", "nguon_tra",
        "nguon_tra_du", "ly_do", "rui_ro", "loi_ich", "dieu_kien", "neu_khong", "so_ngay_can_gian", "cac_dieu_kien",
        "dieu_kien_noi_bo", "viec_thay_the", "cau_hoi_rm", "ma_phep_tinh")


def _out(**kw) -> dict:
    """Mọi nhánh trả cùng một bộ khóa (contracts/api.md): khóa không dùng là ``None`` hoặc danh sách rỗng."""
    blank = {k: None for k in KEYS} | {k: [] for k in ("nguon_tra", "ly_do", "rui_ro", "loi_ich", "cac_dieu_kien",
                                                         "dieu_kien_noi_bo", "viec_thay_the", "cau_hoi_rm")}
    blank["ma_phep_tinh"] = {}
    extra = set(kw) - set(KEYS)
    if extra:
        raise KeyError(f"khóa ngoài hợp đồng: {sorted(extra)}")
    return blank | kw


def _rows(rows: list[dict], loai: str) -> list[dict]:
    return [r for r in rows if r["loai"] == loai and r["ap_dung_duoc"]]


def _signal_lines(ctx: Ctx, g: GateResult) -> list[str]:
    L, say = ctx.led, ctx.say
    out = []
    for s in g.signals:
        if not s.on:
            continue
        e = s.evidence
        if s.code == "icr_duoi_1":
            L.ensure("cong_vay.ebitda_12m", e["ebitda_12m"], "VND", "tổng EBITDA 12 tháng",
                     sources=(Source("monthly_financials", ctx.sme_id, "ebitda_vnd"),))
            L.ensure("cong_vay.lai_12m", e["lai_12m"], "VND", "tổng lãi vay đã trả 12 tháng",
                     sources=(Source("bank_transactions", ctx.sme_id, "so_tien_vnd (loai = chi_lai_vay)"),))
            out.append(say("Lời hoạt động không đủ trả lãi: EBITDA {ho_so.so_thang_lich_su} tháng {cong_vay.ebitda_12m:trieu} "
                           "so với lãi đã trả {cong_vay.lai_12m:trieu}"))
        elif s.code == "lo_co_cau":
            L.ensure("cong_vay.bien_gop_pct", round(100 * e["bien_gop"], 1), "%", "biên lợi nhuận gộp",
                     sources=(ctx.src("loi_nhuan_gop_pct"),))
            L.ensure("cong_vay.chi_phi_van_hanh_pct", round(100 * e["chi_phi_van_hanh_tren_doanh_thu"], 1), "%",
                     "chi phí vận hành trên doanh thu", sources=(ctx.src("chi_phi_van_hanh_tren_doanh_thu"),))
            out.append(say("Lỗ từ hoạt động chính: biên gộp {cong_vay.bien_gop_pct:pct} thấp hơn chi phí vận hành "
                           "{cong_vay.chi_phi_van_hanh_pct:pct} doanh thu"))
        elif s.code == "nguon_tra_chua_co_ten":
            L.ensure("cong_vay.nguon_co_ten", e["hoa_don_khach"] + e["don_hang"], "VND",
                     "hóa đơn khách còn nợ + đơn hàng tài trợ có ngày thu từ 03/12/2026 đến ngày số dư hồi phục",
                     sources=(Source("accounts_receivable", ctx.sme_id, "con_lai_vnd, ngay_thu_du_kien"),
                              Source("sales_orders", ctx.sme_id, "gia_tri_hop_dong_vnd, da_tam_ung_vnd")))
            L.ensure("cong_vay.den_ngay", e["den_ngay"], "", "ngày số dư trở lại mức an toàn")
            out.append(say("Chưa có nguồn trả nợ có tên: đến {cong_vay.den_ngay:ngay} hóa đơn khách và đơn hàng có tên "
                           "chỉ {cong_vay.nguon_co_ten:trieu} so với nhu cầu {nhu_cau_von:trieu}"))
        elif s.code == "khong_tra_noi_goc":
            out.append(say("Không trả nổi nợ gốc: sau tuần thấp nhất, số dư không lần nào trở lại mức an toàn trong "
                           "{phan_tich.so_tuan_du_bao} tuần dự báo"))
        elif s.code == "cic_hoac_qua_han":
            L.ensure("cong_vay.nhom_no_cic", e["nhom_no_cic"], "nhóm", "nhóm nợ CIC", sources=(ctx.src("nhom_no_cic"),))
            tail = " và đang có nợ quá hạn" if e["no_qua_han"] else ""
            out.append(say("Nhóm nợ CIC {cong_vay.nhom_no_cic}, từ nhóm {cong_vay.cic_tu_nhom} là tín hiệu rủi ro" + tail))
    L.ensure("cong_vay.nguong", g.threshold, "tín hiệu", "khuyên không vay khi số tín hiệu bật từ ngưỡng này")
    L.ensure("cong_vay.so_tin_hieu_toi_da", len(g.signals), "tín hiệu", "số tín hiệu của cổng F3")
    out.append(say("{cong_vay.so_tin_hieu} trên {cong_vay.so_tin_hieu_toi_da} tín hiệu rủi ro bật; ngưỡng khuyên "
                   "không vay là {cong_vay.nguong}"))
    return out


def _alternatives(ctx: Ctx, rows: list[dict]) -> list[str]:
    say = ctx.say
    out = []
    for r in _rows(rows, "khong_vay"):
        k = f"phuong_an.{r['ma']}"
        if r["ma"] == "gian_no":
            out.append(say(f"Xin nhà cung cấp dời hóa đơn {{{k}.ma_hoa_don}} sang {{{k}.han_moi:ngay}}, không phụ thu: "
                           f"giảm nhu cầu {{{k}.so_tien:trieu}}"))
        elif r["ma"] == "thu_dung_han":
            out.append(say(f"Nhắc khách trả đúng hạn hợp đồng {{{k}.so_hoa_don}} hóa đơn: giảm nhu cầu "
                           f"{{{k}.so_tien:trieu}}"))
    out.append("Hỏi chủ doanh nghiệp có thể góp thêm vốn hay không (dữ liệu chưa có)")
    return out


REFUSED_NO_LOAN = ("Nếu nhà cung cấp từ chối giãn: vẫn không vay thêm; ưu tiên thu tiền khách, giảm chi và hỏi chủ "
                   "góp vốn, rồi RM bàn với khách lịch trả nhà cung cấp theo tiền thu về")
REFUSED_NOTHING = ("Nếu nhà cung cấp từ chối: chưa có khoản vay nào về kịp hạn; RM bàn lại với khách việc thu sớm tiền "
                   "khách và vốn chủ, rồi báo nhà cung cấp lịch trả mới")


def _if_refused(ctx: Ctx, top: dict | None) -> str:
    """``neu_khong``: cách làm khi nhà cung cấp không đồng ý giãn (FR-032, góp ý mentor #22)."""
    if top and top["kip_han"]:
        k = f"phuong_an.{slug(top['ma'])}"
        if top["ty_le_phu_pct"] >= 100:
            return ctx.say(f"Nếu nhà cung cấp từ chối: vay {top['ma']} {{{k}.so_tien:trieu}}, tiền về "
                           f"{{{k}.ngay_tien_ve:ngay}}, kịp hạn")
        return ctx.say(f"Nếu nhà cung cấp từ chối: vay {top['ma']} {{{k}.so_tien:trieu}} về kịp nhưng chỉ phủ "
                       f"{{{k}.ty_le_phu_pct:pct}} nhu cầu; phần còn thiếu cần thu tiền khách hoặc vốn chủ")
    return REFUSED_NOTHING


def _sources(ctx: Ctx, choice: dict, start: dt.date, end: dt.date, amount: int) -> tuple[list[dict], int]:
    """Nguồn trả nợ có tên: nguồn riêng của sản phẩm trước (phải thu đã xác nhận, đơn hàng), rồi hóa đơn khách và đơn
    hàng có ngày thu trong (ngày rút vốn, ngày trả], theo ngày, cộng dồn tới khi đủ số tiền vay."""
    ds, s = ctx.ds, ctx.sme_id
    items: list[dict] = []
    seen: set[str] = set()
    product = choice.get("kenh") or choice.get("ma")  # giãn rồi vay: nguồn theo kênh vay sau khi giãn
    source = ds.products[product]["nguon_tai_san"] if product in ds.products else None
    if source in ("khoan_phai_thu", "chuoi_cung_ung"):
        when = collection_dates(ds, s).get(source)
        confirmed = to_int(ds.case(s)["cong_no_xac_nhan_vnd"])
        for r in ds.open_receivables(s):
            if r["xac_nhan_cong_no"] == "1" and abs(to_int(r["con_lai_vnd"]) - confirmed) < 1000 and \
                    parse(r["ngay_thu_du_kien"]) == when:
                items.append(_ar(r, "phai_thu_da_xac_nhan"))
                seen.add(r["invoice_id"])
                break
    pool = []
    for r in ds.open_receivables(s):
        d = parse(r["ngay_thu_du_kien"])
        if r["invoice_id"] not in seen and d and start < d <= end and (r.get("ngoai_te") or "VND") == "VND":
            pool.append(_ar(r, "hoa_don_khach"))
    for r in ds.financed_orders(s):
        d = parse(r["ngay_thu_tien_du_kien"])
        left = max(0, to_int(r["gia_tri_hop_dong_vnd"]) - to_int(r["da_tam_ung_vnd"]))
        if d and start < d <= end and left:
            pool.append({"ma": r["order_id"], "loai": "don_hang", "khach": None, "so_tien": left, "ngay": d,
                         "nguon": f"sales_orders[{r['order_id']}]"})
    pool.sort(key=lambda x: (x["ngay"], -x["so_tien"]))
    total = sum(x["so_tien"] for x in items)
    for x in pool:
        if total >= amount:
            break
        items.append(x)
        total += x["so_tien"]
    return items, total


def _ar(r: dict, kind: str) -> dict:
    return {"ma": r["invoice_id"], "loai": kind, "khach": r["customer_id"], "so_tien": to_int(r["con_lai_vnd"]),
            "ngay": parse(r["ngay_thu_du_kien"]), "nguon": f"accounts_receivable[{r['invoice_id']}]"}


def _no_loan(ctx: Ctx, rows: list[dict], g: GateResult, loans: list[dict]) -> dict:
    say, L = ctx.say, ctx.led
    reasons = _signal_lines(ctx, g)
    benefit = []
    if loans:
        top = loans[0]
        k = f"phuong_an.{slug(top['ma'])}"
        if top["loi_rong"] < 0:
            benefit.append(say(f"Nếu vay {top['ma']} {{{k}.so_tien:trieu}}: lời giữ được {{{k}.loi_giu_duoc:trieu}}, chi phí "
                               f"{{{k}.tong_chi_phi:trieu}}, lời ròng {{{k}.loi_rong:trieu}}. Vay thêm làm lỗ thêm"))
    benefit.append("Không tạo thêm dư nợ khi chưa có nguồn trả; giữ chất lượng dư nợ cho ngân hàng và khách")
    risks = [say("Không vay thì vẫn thiếu {thieu_thuc_te:trieu} từ {phan_tich.thieu_tu:ngay}; cần xử lý bằng các việc thay thế")
             if ctx.pos.factual_deficit else say("Không vay thì số dư xuống dưới mức an toàn {muc_dem_an_toan:trieu}")]
    alt = _alternatives(ctx, rows)
    if any(s.on and s.code == "lo_co_cau" for s in g.signals):
        alt.insert(0, say("Rà lại giá bán và chi phí vận hành: biên gộp {cong_vay.bien_gop_pct:pct} chưa đủ bù chi phí "
                          "vận hành {cong_vay.chi_phi_van_hanh_pct:pct} doanh thu"))
    on = {s.code for s in g.signals if s.on}
    for code, text in NEXT_STEP.items():
        if code in on:
            alt.append(text)
    refused = REFUSED_NO_LOAN if any(r["ma"] == "gian_no" for r in _rows(rows, "khong_vay")) else None
    return _out(hanh_dong="khong_vay", ly_do=reasons, rui_ro=risks, loi_ich=benefit, viec_thay_the=alt,
                neu_khong=refused)


def pick(rows: list[dict]) -> tuple[dict | None, str]:
    """Cách máy đề xuất và hành động của nó (thứ tự 3 ở đầu file). Không xét cổng F3."""
    loans = sorted(_rows(rows, "vay"), key=lambda r: r["hang"])
    top = loans[0] if loans else None
    combo = next((r for r in _rows(rows, "vay_ghep") if not r.get("chi_de_chon")), None)
    bridge = next((r for r in _rows(rows, "gian_va_vay") if not r["chi_de_chon"]), None)
    supplier = next((r for r in _rows(rows, "khong_vay") if r["ma"] == "gian_no"), None)
    if top and top["kip_han"] and top["ty_le_phu_pct"] >= 100 * FULL_COVER:
        return top, "vay"
    if combo and (top is None or combo["ty_le_phu_pct"] > top["ty_le_phu_pct"]):
        return combo, "vay"
    if bridge:
        return bridge, "gian_no"
    if top and top["kip_han"]:
        return top, "vay"
    if supplier:
        return supplier, "gian_no"
    return None, "khong_vay"


class KhongChonDuoc(ValueError):
    """RM chọn một cách không dùng được cho hồ sơ này. Nội dung là câu báo cho RM."""


def rm_pick(rows: list[dict], g: GateResult | None, ma: str) -> tuple[dict, str]:
    """Cách RM chọn thay cho đề xuất của máy. Chỉ nhận cách áp dụng được và kịp hạn; cổng F3 đóng thì không nhận khoản
    vay nào (FR-012)."""
    row = next((r for r in rows if r["ma"] == ma), None)
    if row is None or (row["loai"] == "khong_vay" and ma != "gian_no"):
        raise KhongChonDuoc("Hồ sơ này không có cách đã chọn.")
    if not row["ap_dung_duoc"]:
        raise KhongChonDuoc("Cách đã chọn không áp dụng được cho hồ sơ này.")
    if g is not None and g.advise_against and row["loai"] != "khong_vay":
        raise KhongChonDuoc("Hồ sơ không nên vay thêm nên không chọn được khoản vay.")
    if not row["kip_han"]:
        raise KhongChonDuoc("Tiền về sau hạn trả nên không chọn được cách này.")
    return row, "gian_no" if row["loai"] in ("khong_vay", "gian_va_vay") else "vay"


def recommend(ctx: Ctx, rows: list[dict], g: GateResult | None, *, has_ceiling: bool,
              jit_product: str | None, chon: tuple[dict, str] | None = None) -> dict:
    """``rows``: bảng ``phuong_an``. ``has_ceiling``: sổ có ``dam_phan.gia_tran`` (giá trần 30 ngày).
    ``jit_product``: sản phẩm của ``rut_dung_ngay`` (để nêu tiền tiết kiệm khi rút đúng ngày).
    ``chon``: kết quả ``rm_pick`` khi RM chọn khác đề xuất của máy."""
    L, say = ctx.led, ctx.say
    if ctx.need == 0:
        return _out(hanh_dong="khong_can_lam_gi", ly_do=[say(
            "Số dư thấp nhất {so_du_thap_nhat:trieu} không xuống dưới mức an toàn {muc_dem_an_toan:trieu} "
            "trong {phan_tich.so_tuan_du_bao} tuần dự báo")])
    loans = sorted(_rows(rows, "vay"), key=lambda r: r["hang"])
    if g is not None and g.advise_against:
        return _no_loan(ctx, rows, g, loans)

    top = loans[0] if loans else None
    supplier = next((r for r in _rows(rows, "khong_vay") if r["ma"] == "gian_no"), None)
    choice, action = chon or pick(rows)
    if choice is None:
        alt = _alternatives(ctx, rows)
        return _out(hanh_dong="khong_vay",
                    ly_do=["Không có kênh vay nào đủ điều kiện và về kịp; xem lý do từng sản phẩm bị loại"],
                    rui_ro=[say("Vẫn thiếu {thieu_thuc_te:trieu}")] if ctx.pos.factual_deficit else [],
                    viec_thay_the=alt)

    k = "khuyen_nghi"
    ck = f"phuong_an.{slug(choice['ma'])}" if choice["loai"] == "vay" else \
        {"vay_ghep": "phuong_an.han_muc_truoc" if choice.get("chi_de_chon") else "phuong_an.ghep", "gian_va_vay": "phuong_an.gian_va_vay", "khong_vay": "phuong_an.gian_no"}[choice["loai"]]
    ids = {"so_tien": f"{ck}.so_tien", "tong_chi_phi": f"{ck}.tong_chi_phi", "loi_rong": f"{ck}.loi_rong"}
    when = choice.get("ngay_bat_dau_tinh_lai") or ctx.need_day or D0
    ids["ngay"] = L.put(f"{k}.ngay", when.isoformat(), "", "ngày bắt đầu cần tiền: đầu tuần đầu tiên số dư dưới mức an toàn",
                        inputs=("muc_dem_an_toan",))
    end = choice.get("ngay_tra") or recovery_date(ctx.pos.balances, ctx.pos.buffer)
    ids["ngay_tra"] = L.put(f"{k}.ngay_tra", end.isoformat(), "",
                            "ngày nguồn tài trợ thu về, hoặc ngày số dư trở lại mức an toàn")
    reasons, risks, benefit, cond, cond_rm, questions = [], list(choice.get("rui_ro", [])), [], [], [], []
    alt: list[str] = []
    latest = None
    depends, refused, days_needed = None, None, None

    if action == "vay" and choice["loai"] == "vay":
        L.put(f"{k}.hang", choice["hang"], "", "hạng trong bảng phương án (thứ tự của luật tham chiếu)",
              inputs=(f"{ck}.hang",))
        reasons.append(say(f"{choice['ma']} xếp hạng {{{k}.hang}} theo điểm tham chiếu: phủ {{{ck}.ty_le_phu_pct:pct}} nhu "
                           f"cầu, chi phí {{{ck}.tong_chi_phi:trieu}}, tiền về {{{ck}.ngay_tien_ve:ngay}}"))
        rows_clock = [c for c in channel_clocks(ctx.ds, ctx.sme_id, ctx.clock) if c.product == choice["ma"]]
        if rows_clock and rows_clock[0].latest_start:
            latest = rows_clock[0].latest_start
            ids["nop_ho_so_cham_nhat"] = L.put(f"{k}.nop_ho_so_cham_nhat", latest.isoformat(), "",
                                               f"hạn cần tiền − số ngày giải ngân − ngày bổ sung giấy ({ctx.clock.label})",
                                               inputs=(f"{ck}.han_can_tien", "ho_so.ngay_bo_sung_giay"))
        if jit_product == choice["ma"] and "rut_dung_ngay.tiet_kiem" in L.entries and L.get("rut_dung_ngay.tiet_kiem").value:
            benefit.append(say("Rút vốn đúng ngày cần tiền, tiết kiệm {rut_dung_ngay.tiet_kiem:trieu} lãi so với rút ngay khi "
                               "giải ngân"))
    elif choice["loai"] == "vay_ghep":
        reasons.append(say(f"Rút hạn mức sẵn có trước, phần còn lại mới vay thêm; đỡ {{{ck}.tiet_kiem:trieu}} so với vay cả ở "
                           "một kênh") if choice.get("chi_de_chon") else
                       say(f"Không kênh nào phủ đủ một mình; ghép {choice['ma']} phủ {{{ck}.ty_le_phu_pct:pct}} nhu cầu, "
                           f"tổng chi phí {{{ck}.tong_chi_phi:trieu}}"))
    elif choice["loai"] == "gian_va_vay":
        optional = choice["chi_de_chon"]
        reasons.append(say(f"Giãn {{{ck}.so_ngay_gian}} ngày thì chỉ cần vay {{{ck}.kenh}} {{{ck}.so_tien:trieu}} thay vì "
                           "{nhu_cau_von:trieu}") if optional else
                       say(f"Không kênh vay phủ đủ nào về kịp hạn; giãn {{{ck}.so_ngay_gian}} ngày thì {{{ck}.kenh}} về kịp"))
        depends = say(f"Nếu nhà cung cấp đồng ý dời hóa đơn {{{ck}.ma_hoa_don}} thêm " + ("" if optional else "ít nhất ") +
                      f"{{{ck}.so_ngay_gian}} ngày, sang {{{ck}.han_moi:ngay}}, thì vay {{{ck}.kenh}} {{{ck}.so_tien:trieu}} " +
                      ("là đủ" if optional else "về kịp"))
        cond.append(depends)
        refused = _if_refused(ctx, top)
        days_needed = choice["so_ngay_gian"]
        ids["so_ngay_can_gian"] = f"{ck}.so_ngay_gian"
        if choice.get("bat_dau_cham_nhat"):
            latest = choice["bat_dau_cham_nhat"]
            ids["nop_ho_so_cham_nhat"] = L.put(f"{k}.nop_ho_so_cham_nhat", latest.isoformat(), "",
                                               "như phương án giãn rồi vay", inputs=(f"{ck}.bat_dau_cham_nhat",))
    else:  # chỉ còn xin giãn
        reasons.append(say(f"Giãn {{{ck}.so_ngay}} ngày giảm nhu cầu vốn {{{ck}.so_tien:trieu}}, không phát sinh lãi vay")
                       if chon and top and top["kip_han"] else
                       "Không có kênh vay nào đủ điều kiện và về kịp; xin nhà cung cấp giãn là việc làm được ngay")
        depends = next(iter(choice.get("dieu_kien", [])), None)
        refused = _if_refused(ctx, top)
    if L.get("ho_so.so_giay_thieu").value and choice["loai"] != "khong_vay":
        cond.append(say("Cần bổ sung {ho_so.so_giay_thieu} giấy còn thiếu" +
                        ("; bắt đầu làm hồ sơ chậm nhất ngày {khuyen_nghi.nop_ho_so_cham_nhat:ngay}" if latest else "")))
    cond += [c for c in choice.get("dieu_kien", []) if c not in cond and not c.startswith(("Chỉ kịp nếu", "Số tiền vay này"))]
    if choice["loai"] != "khong_vay":
        benefit.append(say(f"Lời giữ được {{{ck}.loi_giu_duoc:trieu}}, trừ chi phí còn lời ròng {{{ck}.loi_rong:trieu}}"))
        if supplier and has_ceiling:
            cond_rm.append(say("Song song xin nhà cung cấp giãn {phuong_an.gian_no.so_ngay} ngày không phụ thu; nếu nhà cung "
                               "cấp đồng ý với phụ thu không quá {dam_phan.gia_tran:trieu} thì giãn không đắt hơn vay"))
        alt = [a for a in _alternatives(ctx, rows) if not a.startswith("Hỏi chủ")]

    # nguồn trả nợ có tên
    sources, total = ([], 0) if choice["loai"] == "khong_vay" else _sources(ctx, choice, when, end, choice["so_tien"])
    out_sources = []
    for i, x in enumerate(sources, 1):
        src = Source(*x["nguon"].rstrip("]").split("["), "con_lai_vnd, ngay_thu_du_kien")
        L.put(f"{k}.nguon_tra.{i}.ma", x["ma"], "", "mã hóa đơn khách hoặc đơn hàng", sources=(src,))
        L.put(f"{k}.nguon_tra.{i}.so_tien", x["so_tien"], "VND", "số còn phải thu", sources=(src,))
        L.put(f"{k}.nguon_tra.{i}.ngay", x["ngay"].isoformat(), "", "ngày thu dự kiến", sources=(src,))
        out_sources.append({**x, "ma_phep_tinh": {"so_tien": f"{k}.nguon_tra.{i}.so_tien", "ngay": f"{k}.nguon_tra.{i}.ngay"}})
    enough = None
    if choice["loai"] != "khong_vay":
        ids["nguon_tra_tong"] = L.put(f"{k}.nguon_tra_tong", total, "VND", "cộng các nguồn trả nợ có tên đã liệt kê",
                                      inputs=tuple(f"{k}.nguon_tra.{i}.so_tien" for i in range(1, len(sources) + 1)))
        enough = total >= choice["so_tien"]
        if sources:
            reasons.append(say("Nguồn trả nợ có tên: " + "; ".join(
                f"{{{k}.nguon_tra.{i}.ma}} {{{k}.nguon_tra.{i}.so_tien:trieu}} ngày {{{k}.nguon_tra.{i}.ngay:ngay}}"
                for i in range(1, len(sources) + 1))))
        if not enough:
            L.put(f"{k}.nguon_tra_con_thieu", choice["so_tien"] - total, "VND", "số tiền vay − nguồn trả có tên",
                  inputs=(ids["so_tien"], ids["nguon_tra_tong"]))
            risks.insert(0, say("Nguồn trả nợ có tên chỉ {khuyen_nghi.nguon_tra_tong:trieu}, thiếu "
                                "{khuyen_nghi.nguon_tra_con_thieu:trieu} so với số tiền vay"))
            questions.append(say("Hỏi khách: khoản nào sẽ trả {khuyen_nghi.nguon_tra_con_thieu:trieu} còn lại trước "
                                 "{khuyen_nghi.ngay_tra:ngay}? Chưa có hóa đơn khách hay đơn hàng có tên nào đủ"))
    if "phan_tich.du_no" in L.entries and L.get("phan_tich.du_no").value:
        risks.append(say("Dự báo chưa gồm tiền gốc dư nợ hiện hữu {phan_tich.du_no:trieu}"))
        questions.append(say("Hỏi khách lịch trả gốc của dư nợ {phan_tich.du_no:trieu} trong {phan_tich.so_tuan_du_bao} "
                             "tuần tới"))
    risks.append("Lãi suất là mức minh họa của dataset, không phải lãi thật của ngân hàng")
    if g is not None:
        reasons += _signal_lines(ctx, g)
    return _out(hanh_dong=action, phuong_an=choice["ma"], loai_phuong_an=choice["loai"], so_tien=choice["so_tien"],
                ngay=when, ngay_tra=end, nop_ho_so_cham_nhat=latest, nguon_tra=out_sources, nguon_tra_du=enough,
                ly_do=[r for r in reasons if r], rui_ro=risks, loi_ich=benefit, dieu_kien=depends, neu_khong=refused,
                so_ngay_can_gian=days_needed, cac_dieu_kien=cond, dieu_kien_noi_bo=cond_rm, viec_thay_the=alt, cau_hoi_rm=questions, ma_phep_tinh=ids)
