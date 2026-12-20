"""T016: kiểm các căn cứ của khuyến nghị trên bốn hồ sơ demo US1."""

import re
import unittest

from xoaykip_core.customer_summary import build_summary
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
        analysis = plan.data["phan_tich"]
        self.assertEqual(analysis["nguyen_nhan"]["ma_hoa_don"], bill.bill_id)
        self.assertEqual(analysis["nguyen_nhan"]["so_tien"], bill.amount)
        self.assertEqual(analysis["nguyen_nhan"]["han"], bill.due.isoformat())
        rows = {row["ma"]: row for row in plan.data["phuong_an"]}
        first = rows[plan.data["khuyen_nghi"]["phuong_an"]]
        self.assertEqual(first["hang"], 1)
        self.assertFalse(first["la_vpbank"])
        nearest = plan.data["vpbank_gan_nhat"]
        bank = rows[nearest["ma"]]
        self.assertTrue(bank["la_vpbank"])
        self.assertTrue(nearest["tot_hon_khi"])
        self.assertEqual(
            nearest["chenh_chi_phi"], bank["tong_chi_phi"] - first["tong_chi_phi"]
        )

    def test_sme1091_vpbank_factoring_is_available_and_selected(self) -> None:
        plan = build(self.dataset, "SME1091", cic_from=3).data
        self.assertEqual(plan["ho_so"]["pham_vi_tu_van"], "chi_vpbank")
        cash = plan["dong_tien"]
        self.assertEqual(round(-min(cash["so_du_cuoi_tuan"]) / 1_000_000), 3_158)
        self.assertEqual(cash["nhu_cau_von"], 4_035_000_000)
        channels = {c["product"] for c in plan["dong_ho_han"]["kenh"]}
        self.assertIn("P-VPB-FACT", channels)
        self.assertEqual(plan["tham_chieu"]["phuong_an"]["product"], "P-VPB-FACT")
        self.assertEqual(plan["khuyen_nghi"]["phuong_an"], "P-VPB-FACT")
        self.assertTrue(
            any(
                row["loai"] == "khong_vay" and row["ap_dung_duoc"]
                for row in plan["phuong_an"]
            )
        )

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
                self.assertIsNone(plan["vpbank_gan_nhat"])
                for row in plan["phuong_an"]:
                    if row["loai"] == "vay":
                        self.assertIn(row["ma"], allowed)
                        self.assertTrue(row["la_vpbank"])
                    if row["loai"] == "ket_hop" and row["ap_dung_duoc"]:
                        for part in row["thanh_phan"]:
                            if part["ma"] in self.dataset.products:
                                self.assertIn(part["ma"], allowed)
                advice = plan["khuyen_nghi"]
                if advice["hanh_dong"] == "vay":
                    self.assertIn(advice["phuong_an"], allowed)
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
        advice = plan["khuyen_nghi"]
        self.assertEqual(advice["hanh_dong"], "khong_vay")
        self.assertIsNone(advice["phuong_an"])
        self.assertTrue(advice["ly_do"])
        self.assertTrue(advice["viec_thay_the"])
        self.assertTrue(plan["vpbank_gan_nhat"]["chi_tham_khao"])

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
        advice = plan["khuyen_nghi"]
        self.assertIs(advice["nguon_tra_du"], False)
        self.assertTrue(advice["cau_hoi_rm"])
        self.assertEqual(advice["phuong_an"], "gian_va_vay")
        self.assertEqual(
            advice["so_ngay_can_gian"], timing["can_xin_gian_toi_thieu_ngay"]
        )
        self.assertTrue(advice["dieu_kien"])
        self.assertTrue(advice["neu_khong"])
        # Với ngưỡng CIC từ nhóm 2, cùng hồ sơ phải chuyển sang không vay.
        strict = build(self.dataset, "SME0144", cic_from=2).data["khuyen_nghi"]
        self.assertEqual(strict["hanh_dong"], "khong_vay")
        self.assertIsNone(strict["phuong_an"])

    def test_demo_loan_coverage_gap_and_net_profit(self) -> None:
        for code in ("SME0009", "SME1091", "SME0007", "SME0144"):
            plan = build(self.dataset, code, cic_from=3).data
            need = plan["phan_tich"]["nhu_cau"]
            self.assertEqual(need, plan["dong_tien"]["nhu_cau_von"])
            loans = [
                r for r in plan["phuong_an"] if r["loai"] == "vay" and r["ap_dung_duoc"]
            ]
            self.assertTrue(loans, code)
            for row in loans:
                with self.subTest(code=code, product=row["ma"]):
                    amount = row["so_tien"]
                    self.assertEqual(
                        row["ty_le_phu_pct"], round(100 * amount / need, 1)
                    )
                    self.assertEqual(row["con_thieu"], max(0, need - amount))
                    self.assertEqual(
                        row["loi_rong"], row["loi_giu_duoc"] - row["tong_chi_phi"]
                    )
                    if code == "SME0007":
                        self.assertLess(row["loi_rong"], 0)

    def test_customer_sheet_has_no_internal_wording(self) -> None:
        """Cả 1.350 hồ sơ: bản cho khách không có lời dặn RM, nhóm nợ CIC, số tín hiệu hay ngưỡng chấm rủi ro."""
        internal = re.compile(r"\bRM\b|với khách|hỏi khách|Hỏi chủ|nhóm nợ|nhóm CIC|tín hiệu|ngưỡng|giá trần", re.IGNORECASE)
        bad = []
        for code in self.dataset.cases:
            out = build_summary(build(self.dataset, code))
            if not out["hop_le"]:
                bad.append((code, out["vi_pham"][0]))
            bad += [(code, x) for x in out["dong"] + out["cac_buoc"] + out["luu_y"] if internal.search(x)]
        self.assertEqual(bad[:5], [])

    def test_customer_sheet_states_the_new_due_date_after_a_confirmed_extension(self) -> None:
        promise = {"ma_hoa_don": "AP-SME0144-0035", "ngay_gian_them": 30, "phu_phi_pct": 2.0, "rm_id": "RM-GIA-LAP"}
        out = build_summary(build(self.dataset, "SME0144", promises=[promise]))
        self.assertTrue(out["hop_le"], out["vi_pham"])
        self.assertIn("AP-SME0144-0035 vào 04/01/2027, kèm phụ phí 12 triệu", out["cac_buoc"][0])
        self.assertIn("không cần vay thêm", out["cac_buoc"][1])

    def test_customer_sheet_keeps_calculation_ids_of_reworded_lines(self) -> None:
        out = build_summary(build(self.dataset, "SME0007"))
        self.assertIn("Cùng ngân hàng lập lại kế hoạch dòng tiền", out["van_ban"])
        self.assertIn("phan_tich.bien_gop_pct", out["ma_phep_tinh"])
