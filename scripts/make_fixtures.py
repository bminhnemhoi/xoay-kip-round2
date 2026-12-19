"""Sinh dữ liệu mẫu cho web từ lõi, chỉ để làm giao diện khi API chưa xong.

Chạy: python scripts/make_fixtures.py   ->  web/.fixtures/<mã>.json (git bỏ qua, không commit)
"""
from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from xoaykip_core.data import Dataset  # noqa: E402
from xoaykip_core.guard import mask  # noqa: E402
from xoaykip_core.negotiation import key_bill  # noqa: E402
from xoaykip_core.plan import build  # noqa: E402

DEMO = ("SME0009", "SME1091", "SME0007", "SME0144")


def fixture(ds: Dataset, sme_id: str) -> dict:
    data = build(ds, sme_id, cic_from=3).data
    cash, bill = data["dong_tien"], key_bill(ds, sme_id)
    thieu = max(0, -cash["so_du_thap_nhat"])
    weeks = [{"tuan": w.tuan, "tu": w.ngay_bat_dau, "den": w.ngay_ket_thuc, "thu": w.thu, "chi": w.chi, "so_du": b}
             for w, b in zip(ds._weeks[sme_id], cash["so_du_cuoi_tuan"], strict=True)]
    am = [w for w in weeks if w["so_du"] < 0]
    data["phan_tich"] = {
        "tuan": weeks, "thieu_thuc_te": thieu, "muc_dem": cash["muc_an_toan"], "nhu_cau": cash["nhu_cau_von"],
        "thieu_tu": am[0]["tu"] if am else None, "thieu_den": am[-1]["den"] if am else None,
        "nguyen_nhan": bill and {"ma_hoa_don": bill.bill_id, "nha_cung_cap": "Nhà cung cấp chính",
                                 "so_tien": bill.amount, "han": bill.due.isoformat()},
    }
    text = json.dumps(data, ensure_ascii=False, sort_keys=True)
    text, _ = mask(text, ds, sme_id)
    out = json.loads(text)
    out["plan_hash"] = hashlib.sha256(text.encode()).hexdigest()
    return out


if __name__ == "__main__":
    dst = ROOT / "web" / ".fixtures"
    dst.mkdir(parents=True, exist_ok=True)
    ds = Dataset()
    for s in DEMO:
        (dst / f"{s}.json").write_text(json.dumps(fixture(ds, s), ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"{s}: xong")
