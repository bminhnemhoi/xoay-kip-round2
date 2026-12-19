"""Xem nhanh một hồ sơ.

    python -m xoaykip_core SME0009
    python -m xoaykip_core SME0009 --trace rut_dung_ngay.tiet_kiem
    python -m xoaykip_core SME0144 --clock than_trong
    python -m xoaykip_core SME0144 --json > SME0144.json
    python -m xoaykip_core SME0144 --cic-tu 3                    # tín hiệu CIC của F3 bật từ nhóm 3
    python -m xoaykip_core SME0144 --ngay-giay bctc=5 --ngay-giay dk_kd=1   # RM sửa số ngày từng giấy
"""
from __future__ import annotations

import argparse
import json
import sys

from .clock import CLOCKS, DEFAULT_CLOCK
from .data import Dataset
from .gate import CIC_FROM
from .plan import build


def vnd(x: int | None) -> str:
    return "—" if x is None else f"{x / 1e6:,.1f} triệu".replace(",", "X").replace(".", ",").replace("X", ".")


def main(argv: list[str] | None = None) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(prog="xoaykip_core")
    ap.add_argument("sme_id")
    ap.add_argument("--clock", choices=sorted(CLOCKS), default=DEFAULT_CLOCK.name, help="cách đếm ngày tiền về")
    ap.add_argument("--json", action="store_true", help="in toàn bộ kế hoạch dạng JSON")
    ap.add_argument("--trace", metavar="MA_PHEP_TINH", help="truy ngược một con số về dữ liệu gốc")
    ap.add_argument("--cic-tu", type=int, choices=(2, 3), default=CIC_FROM,
                    help=f"tín hiệu CIC của F3 bật từ nhóm nợ này (mặc định {CIC_FROM})")
    ap.add_argument("--ngay-giay", action="append", default=[], metavar="MA=SO_NGAY",
                    help="số ngày xử lý một giấy còn thiếu, ví dụ bctc=5; lặp lại cho nhiều giấy")
    args = ap.parse_args(argv)

    doc_days = {}
    for item in args.ngay_giay:
        code, _, n = item.partition("=")
        if not n.strip().isdigit():
            ap.error(f"--ngay-giay cần dạng MA=SO_NGAY, nhận được {item!r}")
        doc_days[code.strip()] = int(n)
    ds = Dataset()
    try:
        p = build(ds, args.sme_id, CLOCKS[args.clock], cic_from=args.cic_tu, doc_days=doc_days)
    except ValueError as e:
        ap.error(str(e))
    d = p.data
    if args.json:
        print(json.dumps(d, ensure_ascii=False, indent=2))
        return 0

    h, c = d["ho_so"], d["dong_tien"]
    print(f"{args.sme_id} · {h['loai_hinh']} · {h['nganh']} · phạm vi {h['pham_vi_tu_van']} · CIC {h['nhom_no_cic']}")
    print(f"Thấp nhất {vnd(c['so_du_thap_nhat'])} ở tuần {c['tuan_thap_nhat']}; âm từ tuần "
          f"{c['tuan_am_dau_tien'] or '—'}; mức an toàn {vnd(c['muc_an_toan'])}; nhu cầu vốn {vnd(c['nhu_cau_von'])}")
    print("Sản phẩm đạt: " + ", ".join(v["product"] for v in d["san_pham"] if v["eligible"]))
    if d["giay_thieu"]:
        print("Giấy còn thiếu: " + "; ".join(g["ten"] for g in d["giay_thieu"]))
    if "tham_chieu" in d:
        g = d["co_nen_vay"]
        print(f"\nCó nên vay: {g['ket_luan']} ({g['so_tin_hieu']}/5 tín hiệu, ngưỡng {g['nguong']}, "
              f"CIC tính từ nhóm {d['cic_tu_nhom']})")
        for s in g["tin_hieu"]:
            if s["on"]:
                print(f"  - {s['name']}: {s['detail']}")
        print("\nĐồng hồ hạn:")
        for name, row in d["dong_ho_han"]["tom_tat"].items():
            print(f"  [{name}] {row['cau']}")
        print("\nSo với luật tham chiếu:")
        for r in d["so_voi_tham_chieu"]:
            delta = f"  (chênh {vnd(r['delta_vnd'])})" if r["delta_vnd"] else ""
            print(f"  {r['item']}: {r['reference']} → {r['xoay_kip']}{delta}")
            print(f"      vì {r['why']}")
        a = d["dam_phan"]["loi_khuyen_30_ngay_0pct"]
        print(f"\nNếu nhà cung cấp cho giãn 30 ngày, 0%: {a['action']} — {a['reason']}")
        if "gia_tran_noi_bo" in a:
            t = a["gia_tran_noi_bo"]
            pct = f"{t['pct']:.2f}".replace(".", ",")
            year = f"{t['lai_nam_tuong_duong_pct']:.1f}".replace(".", ",")
            print(f"  Giá trần nội bộ (không gửi nhà cung cấp): {vnd(t['vnd'])} = {pct}% hóa đơn ≈ {year}%/năm")
        if "tin_xin_gian" in d["dam_phan"]:
            m = d["dam_phan"]["tin_xin_gian"]
            state = "qua chốt chặn" if m["hop_le"] else "BỊ CHẶN: " + "; ".join(m["vi_pham"])
            print(f"\nTin xin giãn soạn sẵn ({state}):\n  {m['van_ban']}")
    else:
        print("Kết luận: không cần vốn.")
    if args.trace:
        print(f"\nTruy vết {args.trace}:")
        print("\n".join(p.ledger.explain(args.trace)))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
