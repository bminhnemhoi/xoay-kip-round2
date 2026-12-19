"""Sinh dữ liệu mẫu cho web từ lõi, chỉ để làm giao diện khi API chưa xong.

Chạy: python scripts/make_fixtures.py   ->  web/.fixtures/<mã>.json (git bỏ qua, không commit)
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from xoaykip_core.data import Dataset, to_int  # noqa: E402
from xoaykip_core.guard import mask  # noqa: E402
from xoaykip_core.negotiation import key_bill  # noqa: E402
from xoaykip_core.plan import build  # noqa: E402

DEMO = ("SME0009", "SME1091", "SME0007", "SME0144")


def _che_gia_tri(x, ds: Dataset, sme_id: str):
    """Che định danh trong các chuỗi, giữ nguyên số và cấu trúc JSON.

    Không gọi mask lên cả chuỗi JSON: mask sẽ đổi số tiền dài thành [SO_DAI_n] và làm hỏng kiểu số.
    """
    if isinstance(x, str):
        text, _ = mask(x, ds, sme_id)
        text = re.sub(r"\[NHA_CUNG_CAP_(\d+)\]", lambda m: f"NCC {int(m.group(1)):02d}", text)
        return re.sub(r"\[KHACH_HANG_(\d+)\]", lambda m: f"KH {int(m.group(1)):02d}", text)
    if isinstance(x, list):
        return [_che_gia_tri(v, ds, sme_id) for v in x]
    if isinstance(x, dict):
        return {k: _che_gia_tri(v, ds, sme_id) for k, v in x.items()}
    return x


def _nha_cung_cap(bill, ds: Dataset, sme_id: str) -> str:
    """Mã nhà cung cấp thay tên, đánh số theo thứ tự tên như guard.pii_terms."""
    names = sorted({r["ten"] for r in ds.suppliers(sme_id)}
                   | {r["ten_nha_cung_cap"] for r in ds.open_payables(sme_id)})
    if bill.supplier in names:
        return f"NCC {names.index(bill.supplier) + 1:02d}"
    return "NCC"


def fixture(ds: Dataset, sme_id: str) -> dict:
    data = build(ds, sme_id, cic_from=3).data
    case = ds.case(sme_id)
    cash, bill = data["dong_tien"], key_bill(ds, sme_id)
    thieu = max(0, -cash["so_du_thap_nhat"])
    weeks = [{"tuan": w.tuan, "tu": w.ngay_bat_dau, "den": w.ngay_ket_thuc, "thu": w.thu, "chi": w.chi, "so_du": b}
             for w, b in zip(ds.weeks(sme_id), cash["so_du_cuoi_tuan"], strict=True)]
    am = [w for w in weeks if w["so_du"] < 0]
    data["phan_tich"] = {
        "tuan": weeks, "thieu_thuc_te": thieu, "muc_dem": cash["muc_an_toan"], "nhu_cau": cash["nhu_cau_von"],
        "thieu_tu": am[0]["tu"] if am else None, "thieu_den": am[-1]["den"] if am else None,
        "nguyen_nhan": bill and {"ma_hoa_don": bill.bill_id, "nha_cung_cap": _nha_cung_cap(bill, ds, sme_id),
                                 "so_tien": bill.amount, "han": bill.due.isoformat()},
        "phai_thu": sum(to_int(r["con_lai_vnd"]) for r in ds.open_receivables(sme_id)),
        "phai_tra": sum(to_int(r["con_lai_vnd"]) for r in ds.open_payables(sme_id)),
        "chi_dinh_ky_thang": to_int(case["chi_phi_van_hanh_thang_vnd"]),
        "du_no": 0,  # chưa có cột dư nợ trong lõi; T010 sẽ điền từ dữ liệu gốc
        "han_muc_con": to_int(case.get("han_muc_chua_dung_vnd", 0)),
        "gia_dinh": [
            "Ngày đánh giá 03/12/2026; tuần 1 là 03–09/12/2026; dự báo 26 tuần.",
            "B(k) = B(k−1) + thu kỳ vọng − chi kỳ vọng; số dư đầu kỳ lấy từ sao kê tài khoản.",
            f"Mức đệm an toàn {cash['muc_an_toan']} VND = max(14/30 × chi phí vận hành tháng, 30 triệu), làm tròn tới nghìn.",
            "Dự báo chưa gồm tiền gốc của các khoản nợ cũ; cần RM hỏi khách lịch trả gốc.",
            "Cách đếm ngày mặc định: ngày lịch, cộng 2 ngày nếu hồ sơ còn thiếu giấy.",
        ],
    }
    data = _che_gia_tri(data, ds, sme_id)
    text = json.dumps(data, ensure_ascii=False, sort_keys=True)
    out = json.loads(text)
    out["plan_hash"] = hashlib.sha256(text.encode("utf-8")).hexdigest()
    return out


if __name__ == "__main__":
    dst = ROOT / "web" / ".fixtures"
    dst.mkdir(parents=True, exist_ok=True)
    ds = Dataset()
    for s in DEMO:
        (dst / f"{s}.json").write_text(json.dumps(fixture(ds, s), ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"{s}: xong")
