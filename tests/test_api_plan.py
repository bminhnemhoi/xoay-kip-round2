"""T008, T014, T023, T039: endpoint kế hoạch, phép tính, bản cho khách, việc hôm nay trên dataset thật."""
import datetime as dt
import importlib.util
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

try:
    from fastapi.testclient import TestClient
except ImportError:  # lõi vẫn kiểm được khi chưa cài phần web
    raise unittest.SkipTest("Chưa cài requirements.txt")

import api.deps as deps
import api.routes_plan as rp
import api.store as store_mod
from api.main import app
from xoaykip_core import guard
from xoaykip_core.data import Dataset
from xoaykip_core.plan import build

try:
    Dataset().con.close()
except Exception:  # máy không có dataset: bỏ qua, như test_practice_set
    raise unittest.SkipTest("Chưa đặt H4B_DATASET")

DEMO = ("SME0009", "SME0144", "SME0007", "SME1091")


class PlanApi(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.env = mock.patch.dict(os.environ, {store_mod.ENV_PATH: str(Path(cls.tmp.name) / "app.db"), "XOAYKIP_DANG_NHAP": "tat"})
        cls.env.start()
        deps.reset_dataset()
        store_mod.reset_store()
        for d in (rp._plans, rp._by_hash, rp._curves):
            d.clear()
        cls.c = TestClient(app, raise_server_exceptions=False)
        cls.ds = Dataset()
        for s in DEMO + ("SME0041",):
            r = cls.c.post(f"/api/ho-so/{s}/dong-y", json={"dung_du_lieu": True, "tra_cuu_cic": True})
            assert r.status_code == 200, r.text

    @classmethod
    def tearDownClass(cls):
        cls.env.stop()
        deps.reset_dataset()
        store_mod.reset_store()
        cls.tmp.cleanup()

    def plan(self, s, **params):
        r = self.c.get(f"/api/ho-so/{s}/ke-hoach", params=params)
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()

    def test_plan_is_the_core_plan_with_stable_hash(self):
        p = self.plan("SME0009")
        self.assertEqual(p["plan_hash"], build(self.ds, "SME0009").plan_hash)
        self.assertEqual(p["plan_hash"], self.plan("SME0009")["plan_hash"])
        self.assertEqual(len(p["plan_hash"]), 64)
        self.assertEqual(p["khuyen_nghi"]["phuong_an"], "P-MB-WC")
        self.assertEqual(len(p["mo_phong_gian"]), 31)
        self.assertEqual(p["mo_phong_gian"][0]["goi_y"], "P-MB-WC")
        self.assertIsInstance(p["chuan_bi_ho_so"]["khach_dua"][0], str)
        self.assertEqual(p["loi_chot_chan"], [])
        for s in DEMO:  # hộp "So tất cả" hiện tên sản phẩm, không hiện mã
            self.assertTrue(all(x["ten"] and x["product"] not in x["ten"] for x in self.plan(s)["san_pham"]), s)

    def test_consent_is_required(self):
        r = self.c.get("/api/ho-so/SME0006/ke-hoach")
        self.assertEqual((r.status_code, r.json()["ma"]), (403, "chua_dong_y"))

    def test_doc_days_change_the_plan_and_bad_input_is_rejected(self):
        base = self.plan("SME0009")["plan_hash"]
        self.assertNotEqual(self.plan("SME0009", giay="to_khai_thue:9")["plan_hash"], base)
        for bad in ("khong_co:3", "bctc", "bctc:-1"):
            r = self.c.get("/api/ho-so/SME0009/ke-hoach", params={"giay": bad})
            self.assertEqual((r.status_code, r.json()["ma"]), (422, "du_lieu_sai"), bad)

    def test_scenarios(self):
        r = self.c.get("/api/ho-so/SME0009/ke-hoach", params={"tinh_huong": "khong_co"})
        self.assertEqual((r.status_code, r.json()["ma"]), (422, "du_lieu_sai"))
        r = self.c.get("/api/ho-so/SME0009/ke-hoach", params={"tinh_huong": "tre_1_tuan"})
        if importlib.util.find_spec("xoaykip_core.scenarios") is None:  # T041 chưa có
            self.assertEqual((r.status_code, r.json()["ma"]), (503, "chua_co_tinh_huong"))
        else:
            self.assertEqual(r.status_code, 200, r.text)

    def test_infinite_numbers_become_null(self):
        """SME0041 có lãi năm tương đương vô hạn trong sổ: API vẫn trả JSON hợp lệ."""
        text = self.c.get("/api/ho-so/SME0041/ke-hoach").text
        self.assertNotIn("Infinity", text)
        json.loads(text)

    def test_calculation_endpoint(self):
        p = self.plan("SME0009")
        r = self.c.get("/api/ho-so/SME0009/phep-tinh/thieu_thuc_te")
        self.assertEqual(r.status_code, 200, r.text)
        x = r.json()
        self.assertEqual(set(x), {"ma", "gia_tri", "don_vi", "cong_thuc", "dau_vao", "nguon"})
        self.assertEqual(x["gia_tri"], p["phan_tich"]["thieu_thuc_te"])
        r = self.c.get("/api/ho-so/SME0009/phep-tinh/khong.co")
        self.assertEqual((r.status_code, r.json()["ma"]), (404, "khong_thay_phep_tinh"))

    def test_no_names_leave_the_api(self):
        """T014: không tên doanh nghiệp, đối tác, mã số thuế trong JSON của 4 hồ sơ, kể cả phép tính xin giãn."""
        board = guard._fold(self.c.get("/api/viec-hom-nay").text)
        for s in DEMO:
            terms = [guard._fold(t) for t in guard.pii_terms(self.ds, s)]
            body = guard._fold(json.dumps(self.plan(s), ensure_ascii=False))
            led = build(self.ds, s).ledger
            calc = " ".join(self.c.get(f"/api/ho-so/{s}/phep-tinh/{m}").text for m in led.entries if m.startswith("xin_gian"))
            for t in terms:
                self.assertNotIn(t, body, s)
                self.assertNotIn(t, guard._fold(calc), s)
                self.assertNotIn(t, board, s)

    def test_today_list(self):
        """T039: 10 khách, có 4 hồ sơ demo, xếp theo hạn, mỗi dòng có lý do, không có nhóm nợ CIC."""
        r = self.c.get("/api/viec-hom-nay")
        self.assertEqual(r.status_code, 200, r.text)
        rows = r.json()["khach"]
        self.assertEqual(len(rows), 10)
        self.assertTrue(set(DEMO) <= {x["sme_id"] for x in rows})
        due = [x["han"] for x in rows if x["han"]]
        self.assertEqual(due, sorted(due))
        self.assertTrue(all(x["han"] is None for x in rows[len(due):]))
        self.assertTrue(all(x["ly_do_uu_tien"] and x["viec_can_lam"] for x in rows))
        self.assertNotRegex(" ".join(x["viec_can_lam"] for x in rows), r"\bP-[A-Z]")  # màn Hôm nay không lộ mã sản phẩm
        self.assertNotIn("cic", r.text.lower())
        self.assertNotIn("nhom_no", r.text)
        # Hóa đơn chính đến hạn trước khi tài khoản âm: câu nói ngày bắt đầu thiếu, không gán số thiếu cho hóa đơn đó.
        todo = next(x["viec_can_lam"] for x in rows if x["sme_id"] == "SME0007")
        self.assertIn("từ 24/12/2026", todo)
        self.assertNotIn("AP-SME0007", todo)
        portfolio = json.loads(rp.PORTFOLIO.read_text(encoding="utf-8"))
        self.assertTrue(all(isinstance(x, str) and x.startswith("SME") for x in portfolio["khach"]))

    def test_confirmed_promise_reaches_the_plan(self):
        """T031 qua API: lời hứa đã xác nhận trong app.db vào kế hoạch; bỏ đi thì kế hoạch về như cũ."""
        base = self.plan("SME0144")
        st = store_mod.get_store()
        luc = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
        row = st.ghi_loi_hua("SME0144", "AP-SME0144-0035", 7, 1.0, [], [], "chac", "nhap_tay", "cho_rm_xac_nhan",
                             None, luc)
        self.assertEqual(self.plan("SME0144")["plan_hash"], base["plan_hash"])  # chưa xác nhận: không đổi
        st.doi_trang_thai_loi_hua(row["id"], "SME0144", "da_xac_nhan", "RM-GIA-LAP")
        p = self.plan("SME0144")
        self.assertNotEqual(p["plan_hash"], base["plan_hash"])
        self.assertEqual(p["phan_tich"]["nguyen_nhan"]["han"], "2026-12-12")
        self.assertEqual(len(p["loi_hua_da_xac_nhan"]), 1)
        st.doi_trang_thai_loi_hua(row["id"], "SME0144", "da_bo", "RM-GIA-LAP")
        self.assertEqual(self.plan("SME0144")["plan_hash"], base["plan_hash"])

    def test_customer_summary_after_approval(self):
        """T023 qua endpoint 8, 9: duyệt đúng plan_hash rồi mới mở được bản cho khách, bản đã qua chốt chặn."""
        for s in DEMO:
            r = self.c.get(f"/api/ho-so/{s}/ban-cho-khach")
            self.assertEqual(r.status_code, 403, r.text)
            h = self.plan(s)["plan_hash"]
            r = self.c.post(f"/api/ho-so/{s}/duyet", json={"plan_hash": h, "quyet_dinh": "duyet", "ghi_chu": ""})
            self.assertEqual(r.status_code, 200, r.text)
            r = self.c.get(f"/api/ho-so/{s}/ban-cho-khach")
            self.assertEqual(r.status_code, 200, r.text)
            b = r.json()
            self.assertIn("chưa phải phê duyệt khoản vay", b["cam_ket"])
            self.assertEqual(b["hanh_dong"], self.plan(s)["khuyen_nghi"]["hanh_dong"])
            self.assertTrue(b["cac_buoc"])
            self.assertNotIn("gia_tran", r.text)


if __name__ == "__main__":
    unittest.main()
