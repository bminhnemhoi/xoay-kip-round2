"""T025, T026: đồng ý, duyệt, bản cho khách, nhật ký; chặn chưa đồng ý và duyệt sai plan_hash.

Không cần dataset: ``api.deps.Dataset`` được thay bằng danh sách mã hồ sơ giả, và hai phần
còn chờ Luân (T008 kế hoạch, T023 bản cho khách) được thay bằng hàm giả ở ``api.sources``.
"""
import hashlib
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

try:
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
except ImportError:  # lõi vẫn kiểm được khi chưa cài phần web
    raise unittest.SkipTest("Chưa cài requirements.txt")

import api.deps as deps
import api.sources as sources
import api.store as store_mod
from api.errors import ApiError
from api.main import add_consent_guard, app
from api.routes_review import RM_GIA_LAP
from xoaykip_core.ledger import Ledger

CASES = {"SME0009", "SME0144", "SME0007", "SME1091"}
OK_BODY = {"dung_du_lieu": True, "tra_cuu_cic": True}
REAL_PLAN, REAL_SUMMARY = sources.lay_ke_hoach, sources.lay_ban_cho_khach


# T008, T023 đã nối (Luân): nhánh "chưa có nguồn" vẫn phải trả 503 đúng dạng, nên kiểm bằng hàm chờ.
def _chua_co_ke_hoach(*_a):
    raise ApiError(503, "chua_co_ke_hoach", "Phần kế hoạch chưa được nối vào hệ thống.")


def _chua_co_ban_cho_khach(*_a):
    raise ApiError(503, "chua_co_ban_cho_khach", "Phần bản cho khách chưa được nối vào hệ thống.")


class FakeDataset:
    def __init__(self, *args, **kwargs):
        self.cases = {c: {"sme_id": c} for c in CASES}


def make_plan(sme_id: str, giay: dict, tinh_huong: str | None) -> sources.KeHoach:
    """Kế hoạch giả: plan_hash đổi theo số ngày giấy và tình huống, như T008 sẽ làm."""
    raw = json.dumps([sme_id, sorted(giay.items()), tinh_huong])
    led = Ledger(sme_id)
    led.record("nhu_cau_von", 5_306_000_000, "VND", "thử")
    return sources.KeHoach(
        data={"sme_id": sme_id, "plan_hash": hashlib.sha256(raw.encode()).hexdigest(), "giay": giay,
              "tinh_huong": tinh_huong},
        ledger=led,
    )


def make_summary(sme_id: str, ke_hoach: sources.KeHoach) -> dict:
    return {
        "tieu_de": "Xoay Kịp gợi ý cho khách",
        "noi_dung": "Cần 5.306 triệu để xoay vòng.",
        "luu_y": "Đây là gợi ý, chưa phải phê duyệt khoản vay.",
    }


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        env = mock.patch.dict(os.environ, {store_mod.ENV_PATH: str(Path(self.tmp.name) / "app.db")})
        env.start()
        self.addCleanup(env.stop)
        ds = mock.patch("api.deps.Dataset", FakeDataset)
        ds.start()
        self.addCleanup(ds.stop)
        deps.reset_dataset()
        store_mod.reset_store()
        self.addCleanup(deps.reset_dataset)
        self.addCleanup(store_mod.reset_store)

        self.calls: list[tuple] = []
        self.summary_calls: list[tuple] = []
        self.plan_error: Exception | None = None
        self.summary_override = None

        def fake_plan(sme_id, giay, tinh_huong):
            self.calls.append((sme_id, dict(giay), tinh_huong))
            if self.plan_error is not None:
                raise self.plan_error
            return make_plan(sme_id, giay, tinh_huong)

        def fake_summary(sme_id, ke_hoach):
            self.summary_calls.append((sme_id, ke_hoach))
            return self.summary_override if self.summary_override is not None else make_summary(sme_id, ke_hoach)

        self._fake_plan, self._fake_summary = fake_plan, fake_summary
        self._patchers = [mock.patch("api.sources.lay_ke_hoach", fake_plan),
                          mock.patch("api.sources.lay_ban_cho_khach", fake_summary)]
        for patcher in self._patchers:
            patcher.start()
            self.addCleanup(patcher.stop)
        self.c = TestClient(app, raise_server_exceptions=False)

    # helpers
    def consent(self, sme="SME0009", body=None):
        return self.c.post(f"/api/ho-so/{sme}/dong-y", json=OK_BODY if body is None else body)

    def hash_of(self, sme="SME0009", giay=None, tinh_huong=None):
        return make_plan(sme, giay or {}, tinh_huong).data["plan_hash"]

    def duyet(self, sme="SME0009", plan_hash=None, quyet_dinh="duyet", ghi_chu="", params=None):
        body = {"plan_hash": self.hash_of(sme) if plan_hash is None else plan_hash,
                "quyet_dinh": quyet_dinh, "ghi_chu": ghi_chu}
        return self.c.post(f"/api/ho-so/{sme}/duyet", json=body, params=params or {})

    def log(self, sme="SME0009"):
        r = self.c.get(f"/api/ho-so/{sme}/nhat-ky")
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()

    def assertErr(self, r, status, ma=None):
        self.assertEqual(r.status_code, status, r.text)
        body = r.json()
        self.assertEqual(set(body) >= {"ma", "thong_bao"}, True, body)
        self.assertIsInstance(body["ma"], str)
        self.assertIsInstance(body["thong_bao"], str)
        if ma:
            self.assertEqual(body["ma"], ma)
        return body


class ConsentTest(Base):  # endpoint 2
    def test_records_consent_with_rm_and_simulation_label(self):
        r = self.consent()
        self.assertEqual(r.status_code, 200, r.text)
        b = r.json()
        self.assertEqual((b["sme_id"], b["dung_du_lieu"], b["tra_cuu_cic"], b["mo_ke_hoach"]), ("SME0009", True, True, True))
        self.assertEqual(b["rm_id"], RM_GIA_LAP)
        self.assertIn("gia-lap", RM_GIA_LAP.lower())  # giả lập, ghi rõ
        self.assertTrue(b["gia_lap"])
        self.assertTrue(b["luc"])
        log = self.log()
        self.assertEqual([e["hanh_dong"] for e in log], ["dong_y"])
        self.assertEqual(log[0]["chi_tiet"]["dung_du_lieu"], True)
        self.assertEqual(log[0]["chi_tiet"]["gia_lap"], True)

    def test_client_cannot_pick_rm_id(self):
        r = self.consent(body={**OK_BODY, "rm_id": "ke-khac"})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["rm_id"], RM_GIA_LAP)

    def test_one_box_only_does_not_open_case(self):
        for body in ({"dung_du_lieu": True, "tra_cuu_cic": False}, {"dung_du_lieu": False, "tra_cuu_cic": True}):
            with self.subTest(body=body):
                r = self.consent(body=body)
                self.assertEqual(r.status_code, 200, r.text)
                self.assertFalse(r.json()["mo_ke_hoach"])
                self.assertErr(self.c.get("/api/ho-so/SME0009/nhat-ky"), 403, "chua_dong_y")
        self.assertTrue(self.consent().json()["mo_ke_hoach"])
        self.assertEqual(self.log()[-1]["hanh_dong"], "dong_y")

    def test_latest_record_counts(self):
        self.assertEqual(self.consent().status_code, 200)
        self.consent(body={"dung_du_lieu": True, "tra_cuu_cic": False})  # rút lại ô CIC
        self.assertErr(self.c.get("/api/ho-so/SME0009/nhat-ky"), 403, "chua_dong_y")

    def test_unknown_case_and_bad_body(self):
        self.assertErr(self.consent(sme="SME9999"), 404, "khong_thay_ho_so")
        self.assertErr(self.consent(body={"dung_du_lieu": True}), 422, "du_lieu_sai")
        self.assertErr(self.consent(body={"dung_du_lieu": 1, "tra_cuu_cic": True}), 422, "du_lieu_sai")
        self.assertErr(self.c.post("/api/ho-so/SME0009/dong-y", content="hỏng",
                                   headers={"content-type": "application/json"}), 422, "du_lieu_sai")


class ApprovalTest(Base):  # endpoint 8
    def test_duyet_blocked_before_consent_and_plan_not_computed(self):
        self.assertErr(self.duyet(), 403, "chua_dong_y")
        self.assertEqual(self.calls, [])
        self.assertEqual(store_mod.get_store().doc_nhat_ky("SME0009"), [])

    def test_wrong_hash_is_409_and_not_recorded(self):
        self.consent()
        r = self.duyet(plan_hash="0" * 64, ghi_chu="Ổn")
        self.assertErr(r, 409, "ke_hoach_da_doi")
        self.assertEqual([e["hanh_dong"] for e in self.log()], ["dong_y"])

    def test_matching_hash_approved_and_note_not_copied_to_log(self):
        self.consent()
        ghi_chu = "Khách cần bổ sung sao kê tháng chín trước khi nộp."
        h = self.hash_of()
        r = self.duyet(plan_hash=h, ghi_chu=ghi_chu)
        self.assertEqual(r.status_code, 200, r.text)
        b = r.json()
        self.assertEqual((b["sme_id"], b["plan_hash"], b["quyet_dinh"], b["ghi_chu"], b["rm_id"]),
                         ("SME0009", h, "duyet", ghi_chu, RM_GIA_LAP))
        log = self.log()
        self.assertEqual([e["hanh_dong"] for e in log], ["dong_y", "duyet"])
        entry = log[-1]
        self.assertEqual(entry["chi_tiet"], {"plan_hash": h, "co_ghi_chu": True})
        raw = json.dumps(log, ensure_ascii=False)
        self.assertNotIn("sao kê", raw)
        self.assertNotIn("tháng chín", raw)
        for key in ("ghi_chu", "noi_dung", "tin_nhan", "ten"):
            self.assertNotIn(key, entry["chi_tiet"])

    def test_plan_hash_follows_document_days_and_scenario(self):
        self.consent()
        old = self.hash_of()
        # Kế hoạch hiện tại (đổi số ngày giấy bctc=5) khác bản RM đang cầm -> 409.
        self.assertErr(self.duyet(plan_hash=old, params={"giay": "bctc:5"}), 409, "ke_hoach_da_doi")
        self.assertEqual(self.calls[-1], ("SME0009", {"bctc": 5}, None))
        ok = self.duyet(plan_hash=self.hash_of(giay={"bctc": 5}), params={"giay": "bctc:5"})
        self.assertEqual(ok.status_code, 200, ok.text)
        # Lặp tham số và dấu phẩy đều hiểu như nhau; tình huống cũng vào plan_hash.
        self.assertEqual(self.duyet(plan_hash=self.hash_of(giay={"bctc": 5, "dk_kd": 1}),
                                    params=[("giay", "bctc:5"), ("giay", "dk_kd:1")]).status_code, 200)
        self.assertEqual(self.calls[-1], ("SME0009", {"bctc": 5, "dk_kd": 1}, None))
        self.assertEqual(self.duyet(plan_hash=self.hash_of(giay={"bctc": 5}, tinh_huong="tre_1_tuan"),
                                    params={"giay": "bctc:5", "tinh_huong": "tre_1_tuan"}).status_code, 200)

    def test_bad_giay_param_is_422(self):
        self.consent()
        for bad in ("bctc", "bctc:abc", ":5", "bctc:-1"):
            with self.subTest(bad=bad):
                self.assertErr(self.duyet(params={"giay": bad}), 422, "du_lieu_sai")

    def test_note_with_forbidden_phrase_is_422_with_violation(self):
        self.consent()
        for note in ("Ngân hàng đã duyệt khoản vay cho anh.", "Anh chắc chắn được giải ngân ngay.",
                     "Ho so duoc vay 500 trieu"):
            with self.subTest(note=note):
                r = self.duyet(ghi_chu=note)
                b = self.assertErr(r, 422, "cau_chu_khong_an_toan")
                self.assertTrue(b["vi_pham"], b)
                self.assertTrue(any("cụm cấm" in v or "không truy" in v for v in b["vi_pham"]), b["vi_pham"])
        self.assertEqual([e["hanh_dong"] for e in self.log()], ["dong_y"])

    def test_note_with_number_not_from_ledger_is_422(self):
        self.consent()
        b = self.assertErr(self.duyet(ghi_chu="Hồ sơ còn thiếu 2 giấy."), 422, "cau_chu_khong_an_toan")
        self.assertTrue(any("2" in v for v in b["vi_pham"]), b["vi_pham"])
        self.assertEqual([e["hanh_dong"] for e in self.log()], ["dong_y"])

    def test_note_with_number_from_ledger_passes(self):
        self.consent()
        r = self.duyet(ghi_chu="Khách cần 5.306 triệu, bổ sung hồ sơ trước hạn.")
        self.assertEqual(r.status_code, 200, r.text)

    def test_tra_lai_is_recorded_and_logged(self):
        self.consent()
        r = self.duyet(quyet_dinh="tra_lai", ghi_chu="Thiếu báo cáo tài chính.")
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["quyet_dinh"], "tra_lai")
        self.assertEqual(self.log()[-1]["hanh_dong"], "tra_lai")
        self.assertNotIn("báo cáo tài chính", json.dumps(self.log(), ensure_ascii=False))

    def test_invalid_body(self):
        self.consent()
        self.assertErr(self.c.post("/api/ho-so/SME0009/duyet",
                                   json={"plan_hash": self.hash_of(), "quyet_dinh": "khac", "ghi_chu": ""}),
                       422, "du_lieu_sai")
        self.assertErr(self.c.post("/api/ho-so/SME0009/duyet",
                                   json={"plan_hash": "", "quyet_dinh": "duyet", "ghi_chu": ""}), 422, "du_lieu_sai")

    def test_plan_source_error_is_passed_as_error_shape(self):
        self.consent()
        self.plan_error = ApiError(503, "chua_co_ke_hoach", "Phần kế hoạch chưa được nối vào hệ thống.")
        self.assertErr(self.duyet(), 503, "chua_co_ke_hoach")


class CustomerSummaryTest(Base):  # endpoint 9
    def test_blocked_before_any_approval(self):
        self.consent()
        self.assertErr(self.c.get("/api/ho-so/SME0009/ban-cho-khach"), 403, "chua_duyet")
        self.assertEqual(self.summary_calls, [])

    def test_blocked_after_tra_lai(self):
        self.consent()
        self.assertEqual(self.duyet(quyet_dinh="tra_lai", ghi_chu="Cần xem lại.").status_code, 200)
        self.assertErr(self.c.get("/api/ho-so/SME0009/ban-cho-khach"), 403, "chua_duyet")
        # Trả lại xong mà chưa duyệt lại thì vẫn không mở.
        self.assertEqual(self.summary_calls, [])

    def test_opened_after_approval_and_logged(self):
        self.consent()
        h = self.hash_of()
        self.assertEqual(self.duyet(plan_hash=h).status_code, 200)
        r = self.c.get("/api/ho-so/SME0009/ban-cho-khach")
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json(), make_summary("SME0009", make_plan("SME0009", {}, None)))
        self.assertEqual([e["hanh_dong"] for e in self.log()], ["dong_y", "duyet", "mo_ban_cho_khach"])
        self.assertEqual(self.log()[-1]["chi_tiet"], {"plan_hash": h})
        # Nội dung bản cho khách không bị chép vào nhật ký.
        self.assertNotIn("Xoay Kịp gợi ý", json.dumps(self.log(), ensure_ascii=False))

    def test_blocked_when_plan_changed_after_approval(self):
        self.consent()
        self.assertEqual(self.duyet().status_code, 200)  # duyệt bản giay={}
        self.assertErr(self.c.get("/api/ho-so/SME0009/ban-cho-khach", params={"giay": "bctc:5"}), 403, "chua_duyet")
        self.assertErr(self.c.get("/api/ho-so/SME0009/ban-cho-khach", params={"tinh_huong": "tre_1_tuan"}),
                       403, "chua_duyet")
        self.assertEqual(self.summary_calls, [])
        # Duyệt lại đúng bản mới thì mở được, với cùng tham số.
        new_hash = self.hash_of(giay={"bctc": 5})
        self.assertEqual(self.duyet(plan_hash=new_hash, params={"giay": "bctc:5"}).status_code, 200)
        r = self.c.get("/api/ho-so/SME0009/ban-cho-khach", params={"giay": "bctc:5"})
        self.assertEqual(r.status_code, 200, r.text)
        # Bản cũ (không giấy) giờ lại bị chặn vì lần duyệt gần nhất là cho bản có giấy.
        self.assertErr(self.c.get("/api/ho-so/SME0009/ban-cho-khach"), 403, "chua_duyet")

    def test_summary_through_guard(self):
        self.consent()
        self.assertEqual(self.duyet().status_code, 200)
        for bad in ({"tieu_de": "Khoản vay đã duyệt", "noi_dung": "Cần 5.306 triệu."},
                    {"noi_dung": "Cần 9.999 triệu."}):
            with self.subTest(bad=bad):
                self.summary_override = bad
                b = self.assertErr(self.c.get("/api/ho-so/SME0009/ban-cho-khach"), 422, "cau_chu_khong_an_toan")
                self.assertTrue(b["vi_pham"])
        self.assertEqual([e["hanh_dong"] for e in self.log()], ["dong_y", "duyet"])

    def test_unknown_case_and_other_customer(self):
        self.consent()
        self.assertEqual(self.duyet().status_code, 200)
        self.assertErr(self.c.get("/api/ho-so/SME9999/ban-cho-khach"), 404, "khong_thay_ho_so")
        self.assertErr(self.c.get("/api/ho-so/SME0144/ban-cho-khach"), 403, "chua_dong_y")

    def test_approval_of_one_customer_does_not_open_another(self):
        self.consent("SME0009")
        self.consent("SME0144")
        self.assertEqual(self.duyet("SME0009").status_code, 200)
        self.assertErr(self.c.get("/api/ho-so/SME0144/ban-cho-khach"), 403, "chua_duyet")
        self.assertEqual(self.c.get("/api/ho-so/SME0009/ban-cho-khach").status_code, 200)
        self.assertEqual([e["hanh_dong"] for e in self.log("SME0144")], ["dong_y"])
        self.assertEqual([e["hanh_dong"] for e in self.log("SME0009")], ["dong_y", "duyet", "mo_ban_cho_khach"])


class LogTest(Base):  # endpoint 10
    def test_requires_consent(self):
        self.assertErr(self.c.get("/api/ho-so/SME0009/nhat-ky"), 403, "chua_dong_y")

    def test_unknown_case_is_404(self):
        self.assertErr(self.c.get("/api/ho-so/SME9999/nhat-ky"), 404, "khong_thay_ho_so")

    def test_lists_actions_with_who_when_and_no_sensitive_text(self):
        note = "Khách nên chuẩn bị báo cáo tài chính quý bốn."
        self.consent()
        self.assertEqual(self.duyet(ghi_chu=note).status_code, 200)
        self.assertEqual(self.c.get("/api/ho-so/SME0009/ban-cho-khach").status_code, 200)
        log = self.log()
        self.assertEqual([e["hanh_dong"] for e in log], ["dong_y", "duyet", "mo_ban_cho_khach"])
        for e in log:
            self.assertEqual(set(e), {"id", "sme_id", "hanh_dong", "chi_tiet", "rm_id", "luc"})
            self.assertEqual(e["rm_id"], RM_GIA_LAP)
            self.assertTrue(e["luc"])
        raw = json.dumps(log, ensure_ascii=False)
        for secret in (note, "quý bốn", "Xoay Kịp gợi ý", "5.306 triệu"):
            self.assertNotIn(secret, raw)

    def test_two_customers_have_separate_logs(self):
        self.consent("SME0009")
        self.consent("SME0144", body={"dung_du_lieu": True, "tra_cuu_cic": False})
        self.consent("SME0144")
        self.assertEqual([e["hanh_dong"] for e in self.log("SME0009")], ["dong_y"])
        self.assertEqual([e["hanh_dong"] for e in self.log("SME0144")], ["dong_y", "dong_y"])
        self.assertTrue(all(e["sme_id"] == "SME0009" for e in self.log("SME0009")))
        self.assertTrue(all(e["sme_id"] == "SME0144" for e in self.log("SME0144")))


class ConsentGuardTest(Base):  # T026
    PROTECTED = [
        ("GET", "/api/ho-so/SME0009/ke-hoach"),
        ("GET", "/api/ho-so/SME0009/phep-tinh/nhu_cau_von"),
        ("POST", "/api/ho-so/SME0009/doc-tin"),
        ("POST", "/api/ho-so/SME0009/loi-hua"),
        ("POST", "/api/ho-so/SME0009/loi-hua/1/xac-nhan"),
        ("POST", "/api/ho-so/SME0009/loi-hua/1/bo"),
        ("POST", "/api/ho-so/SME0009/duyet"),
        ("GET", "/api/ho-so/SME0009/ban-cho-khach"),
        ("GET", "/api/ho-so/SME0009/nhat-ky"),
        ("GET", "/api/ho-so/SME0009/nhat-ky/"),
        ("POST", "/api/ho-so/SME0009/khong-co-that"),
    ]

    def test_endpoints_3_to_10_blocked_without_consent(self):
        for method, path in self.PROTECTED:
            with self.subTest(method=method, path=path):
                r = self.c.request(method, path, json={})
                self.assertErr(r, 403, "chua_dong_y")
        self.assertEqual(self.calls + self.summary_calls, [])

    def test_one_box_or_withdrawn_consent_still_blocked(self):
        self.consent(body={"dung_du_lieu": True, "tra_cuu_cic": False})
        self.assertErr(self.c.get("/api/ho-so/SME0009/nhat-ky"), 403, "chua_dong_y")
        self.assertErr(self.c.get("/api/ho-so/SME0009/ke-hoach"), 403, "chua_dong_y")
        self.consent()
        self.assertEqual(self.c.get("/api/ho-so/SME0009/nhat-ky").status_code, 200)

    def test_wrong_case_is_404_even_before_consent(self):
        self.assertErr(self.c.get("/api/ho-so/SME9999/ke-hoach"), 404, "khong_thay_ho_so")
        self.assertErr(self.c.post("/api/ho-so/SME9999/doc-tin", json={}), 404, "khong_thay_ho_so")

    def test_consent_for_one_customer_does_not_open_another(self):
        self.consent("SME0009")
        self.assertEqual(self.c.get("/api/ho-so/SME0009/nhat-ky").status_code, 200)
        for sme in ("SME0144", "SME0007", "SME1091"):
            with self.subTest(sme=sme):
                self.assertErr(self.c.get(f"/api/ho-so/{sme}/nhat-ky"), 403, "chua_dong_y")
        self.assertErr(self.duyet(sme="SME0144"), 403, "chua_dong_y")

    def test_router_added_later_is_blocked_automatically(self):
        """Router của Luân (routes_plan) và Hiếu (routes_reader) nối sau vẫn bị chặn vì guard ở app."""
        future = FastAPI(redirect_slashes=False)
        add_consent_guard(future)

        @future.get("/api/ho-so/{sme_id}/ke-hoach")
        async def _ke_hoach(sme_id: str):
            return {"ok": True, "sme_id": sme_id}

        @future.post("/api/ho-so/{sme_id}/doc-tin")
        async def _doc_tin(sme_id: str):
            return {"ok": True}

        @future.post("/api/ho-so/{sme_id}/loi-hua/{loi_id}/xac-nhan")
        async def _xac_nhan(sme_id: str, loi_id: int):
            return {"ok": True}

        fc = TestClient(future, raise_server_exceptions=False)
        for method, path in (("GET", "/api/ho-so/SME0009/ke-hoach"),
                             ("GET", "/api/ho-so/SME0009/ke-hoach/"),
                             ("POST", "/api/ho-so/SME0009/doc-tin"),
                             ("POST", "/api/ho-so/SME0009/loi-hua/3/xac-nhan")):
            with self.subTest(path=path):
                self.assertErr(fc.request(method, path, json={}), 403, "chua_dong_y")
        self.assertErr(fc.get("/api/ho-so/SME9999/ke-hoach"), 404, "khong_thay_ho_so")
        # Ghi nhận đồng ý qua API chính thì router mới mở, của đúng khách đó.
        self.assertEqual(self.consent("SME0009").status_code, 200)
        self.assertEqual(fc.get("/api/ho-so/SME0009/ke-hoach").status_code, 200)
        self.assertEqual(fc.post("/api/ho-so/SME0009/doc-tin", json={}).status_code, 200)
        self.assertErr(fc.get("/api/ho-so/SME0144/ke-hoach"), 403, "chua_dong_y")


class DefaultSourcesTest(Base):
    """Nguồn kế hoạch / bản cho khách chưa sẵn sàng: mọi chỗ gọi phải trả 503 đúng dạng, không cho qua."""

    def setUp(self):
        super().setUp()
        for patcher in self._patchers:  # gỡ hàm giả, dùng đúng hàm thật trong api.sources
            patcher.stop()
        self.addCleanup(lambda: (setattr(sources, "lay_ke_hoach", self._fake_plan),
                                 setattr(sources, "lay_ban_cho_khach", self._fake_summary)))
        sources.lay_ke_hoach, sources.lay_ban_cho_khach = _chua_co_ke_hoach, _chua_co_ban_cho_khach

    def test_plan_dependent_endpoints_return_503(self):
        self.consent()
        self.assertErr(self.duyet(), 503, "chua_co_ke_hoach")

    def test_customer_summary_returns_503_when_plan_missing(self):
        self.consent()
        store_mod.get_store().ghi_ban_duyet("SME0009", "bat-ky", "duyet", "", "RM", "2026-12-19T00:00:00+00:00")
        self.assertErr(self.c.get("/api/ho-so/SME0009/ban-cho-khach"), 503, "chua_co_ke_hoach")

    def test_plan_without_hash_never_passes(self):
        self.consent()
        sources.lay_ke_hoach = lambda *a: sources.KeHoach(data={"sme_id": "SME0009"})
        self.assertErr(self.duyet(), 503, "chua_co_ke_hoach")
        store_mod.get_store().ghi_ban_duyet("SME0009", "bat-ky", "duyet", "", "RM", "2026-12-19T00:00:00+00:00")
        self.assertErr(self.c.get("/api/ho-so/SME0009/ban-cho-khach"), 503, "chua_co_ke_hoach")

    def test_customer_summary_not_wired_returns_503(self):
        self.consent()
        sources.lay_ke_hoach = lambda sme_id, giay, tinh_huong: make_plan(sme_id, giay, tinh_huong)
        self.assertEqual(self.duyet().status_code, 200)
        self.assertErr(self.c.get("/api/ho-so/SME0009/ban-cho-khach"), 503, "chua_co_ban_cho_khach")


if __name__ == "__main__":
    unittest.main()
