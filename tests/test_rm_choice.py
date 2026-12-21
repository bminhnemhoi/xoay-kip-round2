"""RM tự chọn cách xoay tiền: lõi, API duyệt, tình trạng hồ sơ và nâng cấp app.db."""

import sqlite3
import tempfile
import unittest
from pathlib import Path

from api.store import PHIEN_BAN, Store
from tests.api_support import ApiCase
from xoaykip_core.data import Dataset
from xoaykip_core.plan import build
from xoaykip_core.recommend import KhongChonDuoc

DEMO = ("SME0009", "SME1091", "SME0144", "SME0007")


class CoreChoiceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.ds = Dataset()
        cls.plans = {s: build(cls.ds, s) for s in DEMO}

    def test_choosing_the_suggestion_changes_nothing(self) -> None:
        for s in ("SME0009", "SME1091", "SME0144"):
            with self.subTest(s):
                p = self.plans[s]
                self.assertEqual(build(self.ds, s, chon=p.data["de_xuat"]["phuong_an"]).plan_hash, p.plan_hash)

    def test_other_choice_drives_plan_and_keeps_suggestion(self) -> None:
        base = self.plans["SME0009"]
        for ma in ("gian_va_vay", "gian_no", "P-VPB-REV"):
            with self.subTest(ma):
                p = build(self.ds, "SME0009", chon=ma)
                self.assertEqual(p.data["khuyen_nghi"]["phuong_an"], ma)
                self.assertEqual(p.data["de_xuat"]["phuong_an"], base.data["de_xuat"]["phuong_an"])
                self.assertTrue(p.data["de_xuat"]["rm_chon_khac"])
                self.assertNotEqual(p.plan_hash, base.plan_hash)
                kn = p.data["khuyen_nghi"]
                for cau in [*kn["ly_do"], *kn["rui_ro"], kn["dieu_kien"] or "", kn["neu_khong"] or ""]:
                    self.assertNotRegex(cau, r"[{}]")

    def test_extend_then_borrow_costs_less_than_full_loan(self) -> None:
        for s in ("SME0009", "SME1091"):
            with self.subTest(s):
                d = self.plans[s].data
                rows = {r["ma"]: r for r in d["phuong_an"]}
                both, loan = rows["gian_va_vay"], rows[d["de_xuat"]["phuong_an"]]
                self.assertTrue(both["chi_de_chon"])
                self.assertLess(both["so_tien"], loan["so_tien"])
                self.assertGreater(both["loi_rong"], loan["loi_rong"])

    def test_late_unknown_and_gated_choices_are_refused(self) -> None:
        for s, ma in (("SME0144", "P-NV-FAST"), ("SME0009", "KHONG-CO"), ("SME0007", "P-VCB-OD")):
            with self.subTest(s), self.assertRaises(KhongChonDuoc):
                build(self.ds, s, chon=ma)


class ApiChoiceTests(ApiCase):
    def setUp(self) -> None:
        super().setUp()
        self.load_dataset()

    def row(self, sme: str) -> dict:
        r = self.client.get("/api/viec-hom-nay")
        self.assertEqual(r.status_code, 200)
        return next(k for k in r.json()["khach"] if k["sme_id"] == sme)

    def test_other_choice_needs_reason_then_opens_matching_summary(self) -> None:
        case = "/api/ho-so/SME0009"
        self.consent(case)
        for ma in ("gian_va_vay", "gian_no", "P-VPB-REV"):
            with self.subTest(ma):
                q = {"chon": ma}
                h = self.client.get(f"{case}/ke-hoach", params=q).json()["plan_hash"]
                body = {"plan_hash": h, "quyet_dinh": "duyet"}
                r = self.client.post(f"{case}/duyet", params=q, json=body)
                self.assertEqual((r.status_code, r.json()["ma"]), (422, "thieu_ly_do"))
                r = self.client.post(f"{case}/duyet", params=q, json={**body, "ly_do_chon": "Khách muốn giảm dư nợ"})
                self.assertEqual(r.status_code, 200, r.text)
                self.assertEqual(r.json()["dau_vao"]["chon"], ma)
                self.assertEqual(self.client.get(f"{case}/ban-cho-khach", params=q).status_code, 200)
                self.assertEqual(self.client.get(f"{case}/ban-cho-khach").status_code, 403)
                self.assertEqual(self.row("SME0009")["tinh_trang"], "da_duyet")

    def test_refused_choice_is_422(self) -> None:
        self.consent("/api/ho-so/SME0144")
        r = self.client.get("/api/ho-so/SME0144/ke-hoach", params={"chon": "P-NV-FAST"})
        self.assertEqual((r.status_code, r.json()["ma"]), (422, "khong_chon_duoc"))

    def test_status_follows_the_work(self) -> None:
        case = "/api/ho-so/SME0144"
        self.assertEqual((self.row("SME0144")["tinh_trang"], self.row("SME0144")["dong_y"]), ("can_goi", False))
        self.consent(case)
        self.assertEqual((self.row("SME0144")["tinh_trang"], self.row("SME0144")["dong_y"]), ("can_goi", True))
        self.assertEqual(self.client.post(f"{case}/da-nhan-ncc").status_code, 200)
        self.assertEqual(self.row("SME0144")["tinh_trang"], "cho_ncc")
        bill = self.client.get(f"{case}/ke-hoach").json()["phan_tich"]["nguyen_nhan"]["ma_hoa_don"]
        row = self.client.post(f"{case}/loi-hua", json={
            "ma_hoa_don": bill, "loai_tra_loi": "dong_y", "ngay_gian_them": 7, "phu_phi_pct": 0.0, "dieu_kien": [],
            "trich_nguyen_van": [], "do_chac": "chac"}).json()
        self.assertEqual(self.client.post(f"{case}/loi-hua/{row['id']}/xac-nhan").status_code, 200)
        self.assertEqual(self.row("SME0144")["tinh_trang"], "cho_duyet")

    def test_mark_sent_needs_consent(self) -> None:
        self.assertEqual(self.client.post("/api/ho-so/SME0009/da-nhan-ncc").status_code, 403)


class MigrationTests(unittest.TestCase):
    def test_v1_file_keeps_rows(self) -> None:
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / "app.db"
            con = sqlite3.connect(f)
            con.executescript("""CREATE TABLE ban_duyet (id INTEGER PRIMARY KEY AUTOINCREMENT, sme_id TEXT NOT NULL,
                plan_hash TEXT NOT NULL, quyet_dinh TEXT NOT NULL, ghi_chu TEXT NOT NULL DEFAULT '', rm_id TEXT NOT NULL,
                luc TEXT NOT NULL);
                INSERT INTO ban_duyet (sme_id, plan_hash, quyet_dinh, rm_id, luc) VALUES ('SME0009','abc','duyet','RM','x');
                PRAGMA user_version = 1;""")
            con.close()
            st = Store(f)
            self.assertEqual(st.tinh_trang(), {"phien_ban": PHIEN_BAN, "nguyen_ven": True})
            row = st.ban_duyet_cuoi("SME0009")
            self.assertEqual((row["plan_hash"], row["dau_vao"], row["ly_do_chon"]), ("abc", {}, ""))


if __name__ == "__main__":
    unittest.main()
