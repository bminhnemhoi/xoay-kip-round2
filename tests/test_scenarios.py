"""T041: hai tình huống xấu đổi dự báo mà không ghi dataset. Chạy: python -m unittest discover -s tests -v"""
import unittest

from xoaykip_core import plan, scenarios
from xoaykip_core.cash import cash_position
from xoaykip_core.data import Dataset

DEMO = ("SME0009", "SME1091", "SME0007", "SME0144")


class ScenarioTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ds = Dataset()
        cls.addClassCleanup(cls.ds.con.close)

    def test_sme0144_needs_more_in_both(self):
        base = cash_position(self.ds, "SME0144").need
        for name in ("tre_1_tuan", "chi_tra_mot_nua"):  # thưởng Tết rơi sau tuần thấp nhất: xem test_bo_sung
            self.assertGreater(cash_position(scenarios.apply(self.ds, "SME0144", name), "SME0144").need, base, name)

    def test_demo_cases_stay_sane(self):
        """Số thu không âm, không khá lên, dataset giữ nguyên, và kế hoạch vẫn qua chốt chặn."""
        for sme in DEMO:
            before = (self.ds.weeks(sme), self.ds.open_receivables(sme), dict(self.ds.case(sme)))
            base = cash_position(self.ds, sme).need
            for name in scenarios.TINH_HUONG:
                view = scenarios.apply(self.ds, sme, name)
                self.assertTrue(all(w.thu >= 0 for w in view.weeks(sme)), (sme, name))
                self.assertGreaterEqual(cash_position(view, sme).need, base, (sme, name))
                self.assertEqual(plan.build(view, sme).data["loi_chot_chan"], [], (sme, name))
            self.assertEqual(before, (self.ds.weeks(sme), self.ds.open_receivables(sme), dict(self.ds.case(sme))))

    def test_late_by_a_week_loses_no_money(self):
        """Trễ 1 tuần chỉ dời tiền, không làm mất (trừ phần rơi ra ngoài 26 tuần)."""
        weeks = self.ds.weeks("SME0009")
        late = scenarios.apply(self.ds, "SME0009", "tre_1_tuan").weeks("SME0009")
        self.assertLessEqual(sum(w.thu for w in late), sum(w.thu for w in weeks))
        self.assertGreaterEqual(sum(w.thu for w in late), sum(w.thu for w in weeks) - weeks[-1].thu)

    def test_unknown_name(self):
        with self.assertRaises(ValueError):
            scenarios.apply(self.ds, "SME0144", "xyz")
