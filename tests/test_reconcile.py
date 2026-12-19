"""T042: cảnh báo lệch số giữa hai nguồn. Chạy: python -m unittest discover -s tests -v"""
import unittest

from xoaykip_core import plan
from xoaykip_core.data import Dataset, to_int


class ReconcileTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ds = Dataset()
        cls.addClassCleanup(cls.ds.con.close)

    def test_sme1091_states_both_numbers(self):
        p = plan.build(self.ds, "SME1091")
        [warn] = p.data["canh_bao_lech"]
        on_file = to_int(self.ds.case("SME1091")["cong_no_xac_nhan_vnd"])
        total = sum(to_int(r["con_lai_vnd"]) for r in self.ds.open_receivables("SME1091") if r["xac_nhan_cong_no"] == "1")
        self.assertEqual((warn["so_a"], warn["so_b"]), (on_file, total))
        self.assertNotEqual(on_file, total)
        for code in warn["ma_phep_tinh"].values():
            self.assertIn(code, p.ledger.entries)
        self.assertEqual(p.data["loi_chot_chan"], [])

    def test_no_warning_when_sources_agree(self):
        for sme in ("SME0144", "SME0009", "SME0007"):
            self.assertEqual(plan.build(self.ds, sme).data["canh_bao_lech"], [], sme)
