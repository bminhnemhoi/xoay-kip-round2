"""T023: bản tóm tắt một trang gửi chủ doanh nghiệp, soạn từ ``khuyen_nghi`` sau khi RM duyệt.

Bốn điều cố định:

* Không có giá trần nội bộ, không có điều kiện ``dieu_kien_noi_bo``, không có gì của phần đàm phán.
* Không có lời dặn RM, nhóm nợ CIC hay ngưỡng chấm rủi ro: câu nội bộ được bỏ hoặc đổi sang lời nói với khách.
* Luôn có câu "Đây là gợi ý ..., chưa phải phê duyệt khoản vay" và "chưa phải kết quả thẩm định".
* Toàn văn đi qua ``guard``: mẫu không có chữ số, mọi số qua mã phép tính, không có cụm cấm.
  Câu dùng lại từ ``khuyen_nghi`` (đã soạn bằng ``guard``) được kiểm lại bằng ``guard.check_text``.

Dùng mã thay cho tên (khách, nhà cung cấp) như mọi đầu ra khác (FR-021). Hàm này không gửi gì cho ai: API chỉ trả
bản này sau khi RM duyệt đúng ``plan_hash`` hiện tại (FR-019, phần của Tiến).
"""
from __future__ import annotations

from .guard import Writer, check_text

DISCLAIMER = ("Đây là gợi ý để anh/chị cân nhắc, chưa phải phê duyệt khoản vay. Điều kiện hồ sơ được xét theo tiêu chí "
              "sản phẩm, chưa phải kết quả thẩm định. Lãi suất và chi phí là ước tính.")
INTERNAL = ("dam_phan.", "xin_gian.")
# Lý do chỉ để RM đọc (số tín hiệu, ngưỡng, nhóm nợ CIC): không đưa vào bản cho khách.
RM_ONLY = ("tín hiệu",)
# ``khuyen_nghi`` viết cho RM. Bản cho khách nói thẳng với chủ doanh nghiệp.
TO_CUSTOMER = (
    ("RM bàn lại với khách việc thu sớm tiền khách và vốn chủ, rồi báo",
     "anh/chị cùng ngân hàng bàn việc thu sớm tiền khách và góp vốn chủ, rồi báo"),
    ("rồi RM bàn với khách lịch trả nhà cung cấp", "rồi cùng ngân hàng bàn lịch trả nhà cung cấp"),
    ("Hỏi chủ doanh nghiệp có thể góp thêm vốn hay không (dữ liệu chưa có)", "Cân nhắc góp thêm vốn chủ"),
    ("; lời hứa chỉ vào kế hoạch khi RM xác nhận", "; báo ngân hàng khi nhà cung cấp trả lời để tính lại kế hoạch"),
    ("Làm rõ với khách khoản nợ nhóm CIC hiện tại", "Làm rõ với ngân hàng khoản nợ hiện tại"),
    ("Lập lại kế hoạch dòng tiền với khách", "Cùng ngân hàng lập lại kế hoạch dòng tiền"),
    ("Bàn với khách", "Cùng ngân hàng bàn"),
    ("; RM xác nhận với khách trước khi tính vào kế hoạch", ""),
)


def for_customer(text: str) -> str:
    for rm, customer in TO_CUSTOMER:
        text = text.replace(rm, customer)
    return text


def doi_ma(cau: str, phuong_an: list[dict]) -> str:
    """Đổi mã sản phẩm trong câu thành tên người đọc được ("P-MB-WC" → "MB"; sau chữ "qua" thì ghi đủ tên gói, vì
    một nơi có thể cho vay nhiều gói). Tên gói có chữ số thì chỉ ghi nơi cho vay, để số không có trong sổ không lọt ra.

    Web tự đổi (``thayMa``) ở màn có kế hoạch; bản in cho khách và màn Hôm nay thì không."""
    for p in sorted(phuong_an, key=lambda p: -len(p["ma"])):  # mã ghép "A+B" trước mã đơn
        if p["loai"] in ("vay", "vay_ghep"):
            ncc = p.get("nha_cung_cap")
            ten = p["ten"]
            if p["loai"] == "vay" and not any(c.isdigit() for c in ten):
                noi = "" if not ncc or ncc in ten else f" ({ncc.replace(' (', ', ').rstrip(')')})"
                cau = cau.replace(f"qua {p['ma']}", f"qua gói {ten}{noi}")
            cau = cau.replace(p["ma"], ncc if ncc and "đối tác" not in ncc.lower() else ten)
    return cau


def _cau(x: str) -> str:
    return x if x.endswith((".", "?")) else x + "."


def _buoc(lines: list[str]) -> list[str]:
    """Web đánh số từng phần tử: gộp các gạch đầu dòng vào câu dẫn, để tiêu đề và ý con không thành bước."""
    out: list[str] = []
    for x in lines:
        if x.startswith("- ") and out:
            out[-1] += (" " if out[-1].endswith((":", ".")) else "; ") + x[2:].rstrip(".")
        else:
            out.append(x)
    return [_cau(x) for x in out]


def _nhom(lines: list[str]) -> list[dict]:
    """Cùng nội dung với ``_buoc`` nhưng giữ ý con riêng, để tờ in xếp thành gạch đầu dòng dưới việc chính."""
    out: list[dict] = []
    for x in lines:
        if x.startswith("- ") and out:
            out[-1]["y_con"].append(x[2:])
        else:
            out.append({"viec": x, "y_con": []})
    return out


def build_summary(plan) -> dict:
    """``plan``: ``plan.Plan``. Trả ``{tieu_de, dong, van_ban, hop_le, vi_pham, ma_phep_tinh}``."""
    d, L = plan.data, plan.ledger
    say = Writer(L)
    kn = d["khuyen_nghi"]
    L.ensure("khach.ma_ho_so", d["sme_id"], "", "mã hồ sơ, thay cho tên doanh nghiệp")
    title = say("Kế hoạch dòng tiền gợi ý cho hồ sơ {khach.ma_ho_so}")
    lines: list[str] = []
    origin: dict[str, str] = {}  # câu cho khách -> câu gốc trong khuyến nghị, để truy mã phép tính

    def reuse(sentences) -> list[str]:
        sentences = list(sentences)
        out = [f"- {for_customer(x)}" for x in sentences]
        origin.update(zip(out, sentences))
        return out

    if d["dong_tien"]["nhu_cau_von"]:
        if d["phan_tich"]["thieu_thuc_te"]:
            lines.append(say("Theo dự báo, từ {phan_tich.thieu_tu:ngay} tài khoản sẽ thiếu khoảng {thieu_thuc_te:trieu}. "
                             "Tính cả mức đệm an toàn {muc_dem_an_toan:trieu}, cần thêm khoảng {nhu_cau_von:trieu}."))
        else:
            lines.append(say("Theo dự báo, số dư xuống dưới mức đệm an toàn {muc_dem_an_toan:trieu}; cần thêm khoảng "
                             "{nhu_cau_von:trieu} để giữ mức đệm."))
        if "phan_tich.nguyen_nhan.ma_hoa_don" in L.entries:
            # Khách lỗ từ hoạt động chính thì hóa đơn chỉ là khoản lớn nhất phải trả, không phải nguyên nhân.
            lead = "Khoản phải trả lớn nhất" if d["phan_tich"]["nguyen_nhan_chinh"] == "lo_hoat_dong" else "Nguyên nhân chính"
            lines.append(say(lead + ": hóa đơn {phan_tich.nguyen_nhan.ma_hoa_don} trị giá "
                             "{phan_tich.nguyen_nhan.so_tien:trieu} đến hạn {phan_tich.nguyen_nhan.han:ngay}."))
    else:
        lines.append(say("Theo dự báo {phan_tich.so_tuan_du_bao} tuần, số dư không xuống dưới mức đệm an toàn."))

    forecast = len(lines)  # phần dự báo; từ đây trở đi là việc cần làm
    promises = [p for p in d.get("loi_hua_da_xac_nhan", []) if p["ngay_gian_them"]]
    for i, p in enumerate(d.get("loi_hua_da_xac_nhan", []), 1):
        if p in promises:
            L.ensure(f"loi_hua.{i}.ma_hoa_don", p["ma_hoa_don"], "", "hóa đơn nhà cung cấp đã đồng ý giãn")
            fee = f", kèm phụ phí {{loi_hua.{i}.phu_thu:trieu}}" if p["phu_phi_vnd"] else ", không phụ phí"
            lines.append(say(f"Nhà cung cấp đã đồng ý giãn: trả hóa đơn {{loi_hua.{i}.ma_hoa_don}} vào "
                             f"{{loi_hua.{i}.han_moi:ngay}}{fee}."))

    action = kn["hanh_dong"]
    if action == "vay":
        ids = kn["ma_phep_tinh"]
        lines.append(say(f"Gợi ý: cân nhắc vay {{{ids['so_tien']}:trieu}} qua {kn['phuong_an']} từ ngày "
                         f"{{{ids['ngay']}:ngay}}; tổng lãi và phí ước tính {{{ids['tong_chi_phi']}:trieu}}."))
    elif action == "gian_no":
        lines.append("Gợi ý: đề nghị nhà cung cấp dời hạn thanh toán trước, rồi mới vay nếu cần:")
        lines += reuse(c for c in kn["cac_dieu_kien"] if not c.startswith("Đủ điều kiện"))
        if kn["neu_khong"]:
            lines += reuse([kn["neu_khong"]])
    elif action == "khong_vay":
        lines.append("Gợi ý: chưa nên vay thêm lúc này.")
        lines += reuse([x for x in kn["ly_do"] if not any(w in x for w in RM_ONLY)][:3])
    else:
        lines.append("Gợi ý: không cần vay thêm; giữ đúng lịch trả mới." if promises else "Gợi ý: chưa cần làm gì thêm.")

    if kn["nguon_tra"]:
        lines.append("Nguồn trả nợ dự kiến: " + "; ".join(
            say(f"{{{x['ma_phep_tinh']['so_tien'].rsplit('.', 1)[0]}.ma}} {{{x['ma_phep_tinh']['so_tien']}:trieu}} ngày "
                f"{{{x['ma_phep_tinh']['ngay']}:ngay}}") for x in kn["nguon_tra"]) + ".")
        if kn["nguon_tra_du"] is False:
            lines.append("Nguồn trả nợ có tên chưa đủ số tiền vay; anh/chị cho biết thêm khoản thu nào sẽ dùng để trả.")
    if kn["viec_thay_the"]:
        lines.append("Việc nên làm thêm:")
        lines += reuse(kn["viec_thay_the"])
    prep = d.get("chuan_bi_ho_so")
    missing = (prep or {}).get("chi_tiet", {}).get("con_thieu", [])
    if missing:
        lines.append("Giấy tờ cần bổ sung: " + "; ".join(say(f"{{chuan_bi_ho_so.con_thieu.{m['ma']}.ten}}")
                                                       for m in missing) + ".")
    end = len(lines)
    risks = [r for r in kn["rui_ro"] if "dataset" not in r and "nội bộ" not in r]
    notes = reuse(risks[:4])
    if notes:
        lines.append("Cần lưu ý:")
        lines += notes
    lines.append(DISCLAIMER)

    shown = [doi_ma(x, d["phuong_an"]) for x in lines]  # ``lines`` giữ nguyên để tra mã phép tính bên dưới
    text = "\n".join([title, *shown])
    final = check_text(text, L)
    violations = say.errors + final.violations
    used = list(say.used)
    for line in lines:  # câu dùng lại từ khuyến nghị: lấy mã phép tính câu đó đã dùng khi soạn
        for u in plan.ids_of.get(origin.get(line, line), ()):
            if u not in used:
                used.append(u)
    violations += [f"dùng số nội bộ: {u}" for u in used if u.startswith(INTERNAL) or "gia_tran" in u]
    todo = shown[forecast:end]
    return {"tieu_de": title, "dong": shown, "van_ban": text, "hop_le": not violations, "vi_pham": violations,
            "ma_phep_tinh": used, "cac_buoc": _buoc(todo), "nhom_viec": _nhom(todo),
            "luu_y": [_cau(doi_ma(x, d["phuong_an"]).removeprefix("- ")) for x in notes], "cam_ket": DISCLAIMER}
