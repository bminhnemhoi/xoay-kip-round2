"""Kiểm bộ tin thử và khóa tập thử (T029). Dữ liệu tự dựng, không phải dữ liệu thị trường.

    python eval/check.py            # kiểm nhãn; nếu đã khóa thì kiểm luôn mã băm của tập thử
    python eval/check.py --freeze   # khóa tập thử (chỉ làm sau khi người đã duyệt nhãn)
"""
import csv
import datetime as dt
import hashlib
import re
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).parent
LOCK = HERE / "test.sha256"
COLS = "id nhom cap loai ngay pct dieu_kien chac nguon tin".split()
LOAI = ("dong_y", "dong_y_co_dieu_kien", "tu_choi", "hoi_lai")
CHAC = ("chac", "khong_chac", "can_hoi_lai")


def load(name: str) -> list[dict]:
    with open(HERE / f"{name}.tsv", encoding="utf-8", newline="") as f:
        rows = list(csv.reader(f, delimiter="\t", quoting=csv.QUOTE_NONE))
    assert rows[0] == COLS, f"{name}: sai cột"
    assert all(len(r) == len(COLS) for r in rows), f"{name}: dòng sai số cột"
    return [dict(zip(COLS, r)) for r in rows[1:]]


def check_row(r: dict) -> None:
    i = r["id"]
    assert r["loai"] in LOAI and r["chac"] in CHAC, f"{i}: loại hoặc độ chắc lạ"
    assert r["tin"].strip() and r["nguon"].strip(), f"{i}: thiếu tin hoặc người viết"
    if r["ngay"].startswith("->"):  # hạn mới dạng ->dd/mm
        d, m = map(int, r["ngay"][2:].split("/"))
        dt.date(2026 if m == 12 else 2027, m, d)
    else:
        assert not r["ngay"] or int(r["ngay"]) > 0, f"{i}: số ngày"
    assert re.fullmatch(r"(\d+(,\d+)?|\d+d)?", r["pct"]), f"{i}: phụ thu {r['pct']!r}"
    assert all(c in r["tin"] for c in r["dieu_kien"].split(";") if c), f"{i}: điều kiện không có trong tin"
    agrees = r["loai"].startswith("dong_y")
    assert agrees == bool(r["ngay"]), f"{i}: chỉ tin đồng ý mới có số ngày"
    assert (r["loai"] == "dong_y_co_dieu_kien") == bool(r["dieu_kien"]), f"{i}: điều kiện lệch loại"


def digest() -> str:
    # chuẩn hóa xuống dòng để mã băm giống nhau trên Windows và Linux
    return hashlib.sha256((HERE / "test.tsv").read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def check() -> dict[str, list[dict]]:
    sets = {n: load(n) for n in ("dev", "test")}
    rows = sets["dev"] + sets["test"]
    for r in rows:
        check_row(r)
    for col in ("id", "tin"):
        dup = [k for k, n in Counter(r[col] for r in rows).items() if n > 1]
        assert not dup, f"trùng {col}: {dup[:3]}"
    both = {r["cap"] for r in sets["dev"] if r["cap"]} & {r["cap"] for r in sets["test"]}
    assert not both, f"cặp tin bị chia đôi giữa dev và test: {both}"
    assert 150 <= len(rows) <= 200, f"{len(rows)} tin, cần 150 đến 200"
    if LOCK.exists():
        assert LOCK.read_text().split()[0] == digest(), "tập thử đã khóa nhưng bị sửa"
    return sets


if __name__ == "__main__":
    s = check()
    if "--freeze" in sys.argv:
        LOCK.write_text(f"{digest()}  test.tsv\n")
    print({n: len(r) for n, r in s.items()}, "| khóa:", "có" if LOCK.exists() else "CHƯA")
    print(Counter(r["nhom"] for r in s["dev"] + s["test"]).most_common())
