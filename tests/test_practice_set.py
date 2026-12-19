"""Kiểm hồi quy với practice_set của BTC (50 ca dòng tiền, 684 dòng điều kiện).

Chạy: python -m unittest discover -s tests -v
Practice set không có chấm tự động; đây là cách đội tự chứng minh logic đúng
trước mỗi commit (Booklet 3.2: tài liệu và code có thể bị đối chiếu ở Vòng 3).
"""
import csv
import unittest

from xoaykip_core.cash import cash_position
from xoaykip_core.data import Dataset, to_int
from xoaykip_core.eligibility import check, in_scope


class PracticeSet(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ds = Dataset()
        base = cls.ds.path / "practice_set"
        with open(base / "practice_t1_cashflow.csv", encoding="utf-8-sig") as f:
            cls.cash_rows = list(csv.DictReader(f))
        with open(base / "practice_t1_eligibility.csv", encoding="utf-8-sig") as f:
            cls.elig_rows = list(csv.DictReader(f))

    def test_cash_position_matches_all_50_cases(self):
        self.assertEqual(len(self.cash_rows), 50)
        wrong = []
        for r in self.cash_rows:
            pos = cash_position(self.ds, r["case_id"])
            expected = (to_int(r["so_du_thap_nhat_vnd"]), int(r["tuan_so_du_thap_nhat"]),
                        int(r["tuan_am_dau_tien"]) if r["tuan_am_dau_tien"] else None)
            got = (pos.min_balance, pos.week_of_min, pos.first_negative_week)
            if got != expected:
                wrong.append((r["case_id"], expected, got))
        self.assertEqual(wrong, [])

    def test_eligibility_matches_all_684_rows(self):
        self.assertEqual(len(self.elig_rows), 684)
        wrong = []
        for r in self.elig_rows:
            v = check(self.ds.case(r["case_id"]), self.ds.products[r["ma_san_pham"]])
            if v.eligible != (r["phu_hop"] == "1"):
                wrong.append((r["case_id"], r["ma_san_pham"], r["ly_do"], v.reason))
        self.assertEqual(wrong, [])

    def test_practice_set_lists_exactly_the_in_scope_products(self):
        listed = {(r["case_id"], r["ma_san_pham"]) for r in self.elig_rows}
        for case_id in {r["case_id"] for r in self.elig_rows}:
            case = self.ds.case(case_id)
            expected = {(case_id, p) for p, prod in self.ds.products.items() if in_scope(case, prod)}
            self.assertEqual({x for x in listed if x[0] == case_id}, expected, case_id)

    def test_reason_text_matches_first_failed_condition(self):
        """Câu lý do khớp nguyên văn cột ly_do, nên màn hình RM nói đúng như BTC."""
        mismatched = []
        for r in self.elig_rows:
            v = check(self.ds.case(r["case_id"]), self.ds.products[r["ma_san_pham"]])
            if v.reason != r["ly_do"]:
                mismatched.append((r["case_id"], r["ma_san_pham"], r["ly_do"], v.reason))
        self.assertEqual(mismatched, [])


if __name__ == "__main__":
    unittest.main()
