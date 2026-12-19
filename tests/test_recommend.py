"""T016: kiểm các căn cứ của khuyến nghị trên bốn hồ sơ demo US1."""

import unittest

from xoaykip_core.data import Dataset
from xoaykip_core.negotiation import key_bill
from xoaykip_core.plan import build


class DemoPlanTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.dataset = Dataset()
        cls.addClassCleanup(cls.dataset.con.close)

    def test_sme0009_distinguishes_shortfall_buffer_and_invoice(self) -> None:
        plan = build(self.dataset, "SME0009", cic_from=3)
        cash = plan.data["dong_tien"]
        self.assertEqual(round(-min(cash["so_du_cuoi_tuan"]) / 1_000_000), 4_960)
        self.assertEqual(round(cash["muc_an_toan"] / 1_000_000), 346)
        self.assertEqual(cash["nhu_cau_von"], 5_306_000_000)

        bill = key_bill(self.dataset, "SME0009")
        if bill is None:
            self.fail("Thiếu hóa đơn trọng yếu của SME0009")
        self.assertEqual(bill.due.isoformat(), "2026-12-25")
        self.assertEqual(round(bill.amount / 1_000_000), 5_780)
        self.assertEqual(plan.ledger.get("xin_gian.ma_hoa_don").value, bill.bill_id)
        self.assertEqual(plan.ledger.get("xin_gian.hoa_don").value, bill.amount)

    def test_sme1091_vpbank_factoring_is_available_and_selected(self) -> None:
        plan = build(self.dataset, "SME1091", cic_from=3).data
        self.assertEqual(plan["ho_so"]["pham_vi_tu_van"], "chi_vpbank")
        cash = plan["dong_tien"]
        self.assertEqual(round(-min(cash["so_du_cuoi_tuan"]) / 1_000_000), 3_158)
        self.assertEqual(cash["nhu_cau_von"], 4_035_000_000)
        channels = {c["product"] for c in plan["dong_ho_han"]["kenh"]}
        self.assertIn("P-VPB-FACT", channels)
        self.assertEqual(plan["tham_chieu"]["phuong_an"]["product"], "P-VPB-FACT")

    def test_vpbank_only_scope_across_products_and_channels(self) -> None:
        # Dùng danh mục gốc để kiểm độc lập với bộ lọc phạm vi của lõi.
        allowed = {
            code
            for code, product in self.dataset.products.items()
            if product["nha_cung_cap"] == "VPBank"
        }
        cases = [
            code
            for code, case in self.dataset.cases.items()
            if case["pham_vi_tu_van"] == "chi_vpbank"
        ]
        self.assertIn("SME1091", cases)
        for code in cases:
            with self.subTest(code=code):
                plan = build(self.dataset, code, cic_from=3).data
                products = plan["san_pham"]
                self.assertCountEqual([p["product"] for p in products], allowed)
                if plan["dong_tien"]["nhu_cau_von"] == 0:
                    self.assertEqual(plan["ket_luan"], "khong_can_von")
                    continue
                eligible = {p["product"] for p in products if p["eligible"]}
                clocks = plan["dong_ho_han"]
                for channel in clocks["kenh"]:
                    self.assertIn(channel["product"], eligible)
                for summary in clocks["tom_tat"].values():
                    best = summary["kenh_tot_nhat"]
                    if best is not None:
                        self.assertIn(best, eligible)
                for method in ("tham_chieu", "rut_dung_ngay"):
                    choice = plan[method].get("phuong_an")
                    if choice is not None:
                        self.assertIn(choice["product"], eligible)

    def test_sme0007_explains_why_not_to_borrow(self) -> None:
        plan = build(self.dataset, "SME0007", cic_from=3).data
        gate = plan["co_nen_vay"]
        self.assertEqual(gate["ket_luan"], "khong_nen_vay")
        active = {s["code"]: s["evidence"] for s in gate["tin_hieu"] if s["on"]}
        self.assertEqual(gate["so_tin_hieu"], len(active))
        self.assertEqual(set(active), {"icr_duoi_1", "lo_co_cau", "khong_tra_noi_goc"})
        icr = active["icr_duoi_1"]
        self.assertLess(icr["ebitda_12m"], icr["lai_12m"])
        loss = active["lo_co_cau"]
        self.assertLess(loss["bien_gop"], loss["chi_phi_van_hanh_tren_doanh_thu"])
        self.assertIsNone(active["khong_tra_noi_goc"]["hoi_phuc"])

    def test_sme0144_missing_documents_and_insufficient_named_inflows(self) -> None:
        plan = build(self.dataset, "SME0144", cic_from=3).data
        self.assertCountEqual(
            [doc["ma"] for doc in plan["giay_thieu"]], ["dk_kd", "bctc"]
        )
        timing = plan["dong_ho_han"]["tom_tat"]["lich_co_giay"]
        self.assertIs(timing["co_kenh_kip"], False)
        self.assertEqual(timing["can_xin_gian_toi_thieu_ngay"], 1)
        active = {
            s["code"]: s["evidence"] for s in plan["co_nen_vay"]["tin_hieu"] if s["on"]
        }
        sources = active["nguon_tra_chua_co_ten"]
        self.assertEqual(sources["nhu_cau"], 610_000_000)
        self.assertEqual(sources["nhu_cau"], plan["dong_tien"]["nhu_cau_von"])
        self.assertLess(
            sources["hoa_don_khach"] + sources["don_hang"], sources["nhu_cau"]
        )
