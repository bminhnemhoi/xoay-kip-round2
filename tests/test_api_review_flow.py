"""T028: kiểm luồng duyệt với kế hoạch thật, từ đồng ý đến bản cho khách."""

from tests.api_support import CONSENT, ApiCase

CASE = "/api/ho-so/SME0144"
PLAN = f"{CASE}/ke-hoach"
REVIEW = f"{CASE}/duyet"
SUMMARY = f"{CASE}/ban-cho-khach"


class ReviewFlowTests(ApiCase):
    def setUp(self) -> None:
        super().setUp()
        self.load_dataset()

    def plan_hash(self, **params: str) -> str:
        response = self.client.get(PLAN, params=params)
        self.assertEqual(response.status_code, 200)
        value = response.json()["plan_hash"]
        self.assertIsInstance(value, str)
        self.assertTrue(value)
        return value

    def test_both_consents_required_even_after_approval(self) -> None:
        self.consent(CASE)
        body = {"plan_hash": self.plan_hash(), "quyet_dinh": "duyet"}
        self.assertEqual(self.client.post(REVIEW, json=body).status_code, 200)
        self.assertEqual(self.client.get(SUMMARY).status_code, 200)
        for field in CONSENT:
            with self.subTest(revoked=field):
                change = self.client.post(
                    f"{CASE}/dong-y", json={**CONSENT, field: False}
                )
                self.assertEqual(change.status_code, 200)
                self.assertIs(change.json()["mo_ke_hoach"], False)
                for response in (
                    self.client.get(PLAN),
                    self.client.post(REVIEW, json=body),
                    self.client.get(SUMMARY),
                ):
                    self.assertEqual(response.status_code, 403)
                    self.assertEqual(response.json()["ma"], "chua_dong_y")
                self.consent(CASE)

    def test_summary_requires_approval_and_closes_on_return(self) -> None:
        self.consent(CASE)
        current = self.plan_hash()
        for decision in (None, "duyet", "tra_lai"):
            with self.subTest(decision=decision):
                if decision:
                    result = self.client.post(
                        REVIEW, json={"plan_hash": current, "quyet_dinh": decision}
                    )
                    self.assertEqual(result.status_code, 200)
                summary = self.client.get(SUMMARY)
                if decision == "duyet":
                    self.assertEqual(summary.status_code, 200)
                    self.assertIn(
                        "chưa phải phê duyệt khoản vay", summary.json()["cam_ket"]
                    )
                else:
                    self.assertEqual(summary.status_code, 403)
                    self.assertEqual(summary.json()["ma"], "chua_duyet")

    def test_changed_document_days_require_fresh_approval(self) -> None:
        self.consent(CASE)
        original = {"plan_hash": self.plan_hash(), "quyet_dinh": "duyet"}
        self.assertEqual(self.client.post(REVIEW, json=original).status_code, 200)
        self.assertEqual(self.client.get(SUMMARY).status_code, 200)

        # Mỗi yêu cầu dựng lại kế hoạch theo bộ tham số của màn hình đang xem.
        changed = {"giay": "bctc:5"}
        updated = self.plan_hash(**changed)
        self.assertNotEqual(updated, original["plan_hash"])
        denied = self.client.get(SUMMARY, params=changed)
        self.assertEqual(denied.status_code, 403)
        self.assertEqual(denied.json()["ma"], "chua_duyet")
        stale = self.client.post(REVIEW, params=changed, json=original)
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.json()["ma"], "ke_hoach_da_doi")
        self.assertEqual(self.client.get(SUMMARY, params=changed).status_code, 403)

        approved = self.client.post(
            REVIEW, params=changed, json={**original, "plan_hash": updated}
        )
        self.assertEqual(approved.status_code, 200)
        self.assertEqual(self.client.get(SUMMARY, params=changed).status_code, 200)
        self.assertEqual(self.client.get(SUMMARY).status_code, 403)

    def test_forbidden_notes_never_approve_or_enter_log(self) -> None:
        self.consent(CASE)
        current = self.plan_hash()
        for note in (
            "Khoản vay đã duyệt.",
            "Khoản vay đã được duyệt.",
            "Chắc chắn ngân hàng sẽ cho anh vay.",
            "Chac chan ngan hang se cho anh vay.",
        ):
            with self.subTest(note=note):
                response = self.client.post(
                    REVIEW,
                    json={
                        "plan_hash": current,
                        "quyet_dinh": "duyet",
                        "ghi_chu": note,
                    },
                )
                self.assertEqual(response.status_code, 422)
                self.assertEqual(response.json()["ma"], "cau_chu_khong_an_toan")
                self.assertEqual(self.client.get(SUMMARY).status_code, 403)
        log = self.client.get(f"{CASE}/nhat-ky")
        self.assertEqual(log.status_code, 200)
        self.assertEqual([row["hanh_dong"] for row in log.json()], ["dong_y"])
