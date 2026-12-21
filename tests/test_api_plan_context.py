"""#47, #50: truy vết và đàm phán phải dùng cùng đầu vào với kế hoạch."""

import os
from unittest.mock import patch

from tests.api_support import ApiCase


class PlanContextTests(ApiCase):
    def setUp(self) -> None:
        super().setUp()
        self.load_dataset()
        self.enterContext(patch.dict(os.environ, {"XOAYKIP_READER": "luat"}))

    def test_trace_and_both_offer_paths_follow_plan(self) -> None:
        for code, scenario, fee, action in (
            ("SME0144", "chi_tra_mot_nua", 3, "tra_gia"),
            ("SME0009", "tre_1_tuan", 2, "chua_du_ngay"),
        ):
            path = f"/api/ho-so/{code}"
            self.consent(path)
            with self.subTest(code=code):
                self.check_offer(path, {"tinh_huong": scenario}, fee, action)

    def test_document_days_and_return_to_baseline(self) -> None:
        path = "/api/ho-so/SME0144"
        self.consent(path)
        base = self.client.get(f"{path}/ke-hoach").json()
        days = [f"{item['ma']}:9" for item in base["giay_thieu"]]
        self.assertGreater(len(days), 1)
        # 3,5% nằm giữa hai mức trần khi giấy về mặc định và khi cần 9 ngày.
        self.check_offer(path, {"giay": days}, 3.5, "tra_gia")
        self.check_offer(path, {}, 3.5, "nhan")

    def check_offer(
        self, path: str, params: dict[str, str | list[str]], fee: float, action: str
    ) -> None:
        plan = self.client.get(f"{path}/ke-hoach", params=params).json()
        bill = plan["phan_tich"]["nguyen_nhan"]["ma_hoa_don"]
        offer = plan["dam_phan"]["loi_khuyen_30_ngay_0pct"]
        cap = offer["gia_tran_noi_bo"]["vnd"]
        for key, value in (
            ("thieu_thuc_te", plan["phan_tich"]["thieu_thuc_te"]),
            ("dam_phan.gia_tran", cap),
        ):
            trace = self.client.get(f"{path}/phep-tinh/{key}", params=params)
            self.assertEqual(trace.json()["gia_tri"], value)

        message = f"Ok em, cho chậm 30 ngày, phí {fee}% nhé"
        manual = {
            "loai_tra_loi": "dong_y",
            "ngay_gian_them": 30,
            "phu_phi_pct": fee,
            "dieu_kien": [],
            "trich_nguyen_van": [],
            "do_chac": "chac",
        }
        for endpoint, body in (("doc-tin", {"tin_nhan": message}), ("loi-hua", manual)):
            with self.subTest(endpoint=endpoint, params=params):
                response = self.client.post(
                    f"{path}/{endpoint}",
                    params=params,
                    json={"ma_hoa_don": bill, **body},
                )
                self.assertEqual(response.status_code, 200, response.text)
                advice = response.json()["loi_khuyen"]
                self.assertEqual(advice["gia_tran_noi_bo"]["vnd"], cap)
                self.assertEqual(advice["hanh_dong"], action)
