"""T022: đối chiếu đầu ra kế hoạch với sổ phép tính qua HTTP."""

import os
from unittest.mock import patch

from tests.api_support import ApiCase

CASE = "/api/ho-so/SME0009"
RESOURCES = ("ke-hoach", "phep-tinh/nhu_cau_von")


class PlanContractTests(ApiCase):
    def test_missing_dataset_blocks_both_resources(self) -> None:
        with patch.dict(os.environ, {"H4B_DATASET": self.directory}):
            for resource in RESOURCES:
                with self.subTest(resource=resource):
                    response = self.client.get(f"{CASE}/{resource}")
                    self.assertEqual(response.status_code, 503)
                    self.assertEqual(response.json()["ma"], "thieu_dataset")

    def test_case_and_consent_checks_precede_calculation(self) -> None:
        self.load_dataset()
        for resource in RESOURCES:
            with self.subTest(resource=resource):
                unknown = self.client.get(f"/api/ho-so/SME9999/{resource}")
                self.assertEqual(unknown.status_code, 404)
                self.assertEqual(unknown.json()["ma"], "khong_thay_ho_so")
                denied = self.client.get(f"{CASE}/{resource}")
                self.assertEqual(denied.status_code, 403)
                self.assertEqual(denied.json()["ma"], "chua_dong_y")
        self.consent(CASE)
        missing = self.client.get(f"{CASE}/phep-tinh/khong-ton-tai")
        self.assertEqual(missing.status_code, 404)
        self.assertEqual(missing.json()["ma"], "khong_thay_phep_tinh")

    def test_trace_matches_forecast_and_rounded_need(self) -> None:
        self.load_dataset()
        for code in ("SME0009", "SME1091", "SME0007", "SME0144", "SME0003"):
            with self.subTest(code=code):
                path = f"/api/ho-so/{code}"
                self.consent(path)
                response = self.client.get(f"{path}/ke-hoach")
                self.assertEqual(response.status_code, 200)
                plan = response.json()
                self.assertTrue(plan["plan_hash"])
                analysis = plan["phan_tich"]
                self.assertEqual(len(analysis["tuan"]), 26)
                minimum = min(week["so_du"] for week in analysis["tuan"])
                self.assertEqual(analysis["thieu_thuc_te"], max(0, -minimum))
                gap = max(0, analysis["muc_dem"] - minimum)
                need = ((gap + 999_999) // 1_000_000) * 1_000_000
                self.assertEqual(analysis["nhu_cau"], need)
                expected = {
                    "nhu_cau_von": need,
                    "muc_dem_an_toan": analysis["muc_dem"],
                    "so_du_thap_nhat": minimum,
                }
                for key, value in expected.items():
                    trace = self.client.get(f"{path}/phep-tinh/{key}")
                    self.assertEqual(trace.status_code, 200)
                    calc = trace.json()
                    self.assertEqual(calc["ma"], key)
                    self.assertEqual(calc["gia_tri"], value)
                    self.assertEqual(calc["don_vi"], "VND")
                    self.assertTrue(calc["cong_thuc"])
                    if key == "nhu_cau_von":
                        self.assertCountEqual(
                            calc["dau_vao"], ["muc_dem_an_toan", "so_du_thap_nhat"]
                        )
                    if key == "so_du_thap_nhat":
                        self.assertTrue(calc["nguon"])
