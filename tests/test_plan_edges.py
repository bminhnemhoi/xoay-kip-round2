"""Kiểm cách lõi xử lý ba tình huống biên trong mục Testing."""

import unittest
from dataclasses import replace
from unittest.mock import patch

from xoaykip_core.data import Dataset
from xoaykip_core.plan import build


class PlanEdgeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.dataset = Dataset()
        cls.addClassCleanup(cls.dataset.con.close)

    def test_no_funding_needed_above_buffer(self) -> None:
        plan = build(self.dataset, "SME0003").data
        cash = plan["dong_tien"]
        self.assertGreaterEqual(min(cash["so_du_cuoi_tuan"]), cash["muc_an_toan"])
        self.assertEqual(cash["nhu_cau_von"], 0)
        self.assertEqual(plan["ket_luan"], "khong_can_von")

    def test_overdue_debt_blocks_new_credit(self) -> None:
        plan = build(self.dataset, "SME0006").data
        self.assertGreater(plan["dong_tien"]["nhu_cau_von"], 0)
        products = plan["san_pham"]
        self.assertTrue(products)
        self.assertFalse(any(product["eligible"] for product in products))
        self.assertIn("c2_overdue", {product["code"] for product in products})
        for method in ("tham_chieu", "rut_dung_ngay"):
            with self.subTest(method=method):
                self.assertEqual(
                    plan[method]["ma_quyet_dinh"], "khong_du_dieu_kien_tin_dung"
                )
                self.assertIs(plan[method]["co_vay"], False)
        advice = plan["dam_phan"]["loi_khuyen_30_ngay_0pct"]
        self.assertEqual(advice["action"], "chuyen_rm")
        self.assertNotIn("gia_tran_noi_bo", advice)

    def test_incomplete_or_inconsistent_forecast_stops_planning(self) -> None:
        # Dùng bản sao trong bộ nhớ để giữ nguyên dữ liệu gốc và bộ nhớ đệm.
        weeks = self.dataset.weeks("SME0009")
        incorrect = replace(
            weeks[0], so_du_cuoi_dataset=weeks[0].so_du_cuoi_dataset + 1
        )
        scenarios = (
            (weeks[1:], "không đủ 26 tuần"),
            ([incorrect, *weeks[1:]], "tuần 1: B.*khác so_du_cuoi_vnd"),
        )
        for forecast, reason in scenarios:
            with (
                self.subTest(reason=reason),
                patch.object(self.dataset, "weeks", return_value=forecast),
                self.assertRaisesRegex(ValueError, reason),
            ):
                build(self.dataset, "SME0009")
