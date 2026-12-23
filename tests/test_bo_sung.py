"""F12 đến F15: sổ đàm phán, đồng ý thứ ba và xác nhận hạn trả, thưởng Tết, dùng hạn mức sẵn có trước."""
import datetime as dt
import sqlite3
import tempfile
import unittest
from pathlib import Path

from api import store as kho
from tests.api_support import ApiCase
from xoaykip_core import scenarios
from xoaykip_core.clock import week_of
from xoaykip_core.data import Dataset, to_int
from xoaykip_core.plan import build

DEMO = ("SME0009", "SME0144", "SME0007", "SME1091")


class LoiTinh(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ds = Dataset()

    def test_thuong_tet_chi_cong_vao_mot_tuan(self):
        for s in DEMO:
            luong = next(to_int(r["so_tien_moi_ky_vnd"]) for r in self.ds.recurring(s) if r["loai"] == "luong")
            (x,) = scenarios.thuong_tet(self.ds, s)
            self.assertEqual(x["so_tien"], luong)
            self.assertLess(x["ngay"], scenarios.TET)
            self.assertGreaterEqual(x["ngay"], scenarios.TET - dt.timedelta(days=31))
            cu, moi = self.ds.weeks(s), scenarios.apply(self.ds, s, "thuong_tet").weeks(s)
            w = week_of(x["ngay"])
            self.assertEqual([(m.tuan, m.chi - c.chi) for c, m in zip(cu, moi) if m.chi != c.chi], [(w, luong)])
            self.assertEqual([m.thu for m in moi], [c.thu for c in cu])
            self.assertEqual(moi[-1].so_du_cuoi_dataset, cu[-1].so_du_cuoi_dataset - luong)

    def test_thuong_tet_hien_trong_ke_hoach_va_khong_doi_ke_hoach_goc(self):
        goc = build(self.ds, "SME0009")
        self.assertNotIn("chi_them", goc.data["phan_tich"])
        thu = build(scenarios.apply(self.ds, "SME0009", "thuong_tet"), "SME0009")
        self.assertEqual(len(thu.data["phan_tich"]["chi_them"]), 1)
        self.assertTrue(any("thưởng Tết" in x for x in thu.data["phan_tich"]["gia_dinh"]))
        self.assertGreaterEqual(thu.data["phan_tich"]["thieu_thuc_te"], goc.data["phan_tich"]["thieu_thuc_te"])
        self.assertEqual(build(self.ds, "SME0009").plan_hash, goc.plan_hash)

    def test_dung_han_muc_truoc_re_hon_va_may_khong_tu_de_xuat(self):
        thay = 0
        for s in list(self.ds.cases)[:260]:
            plan = build(self.ds, s)
            rows = plan.data.get("phuong_an") or []
            row = next((r for r in rows if r.get("chi_de_chon") and r.get("kieu") == "vay_ghep"), None)
            if row is None:
                continue
            thay += 1
            nhat = next(r for r in rows if r.get("hang") == 1)
            self.assertLess(row["tong_chi_phi"], nhat["tong_chi_phi"], s)
            self.assertEqual(row["so_tien"], nhat["so_tien"], s)
            self.assertTrue(row["kip_han"], s)
            self.assertNotEqual(plan.data["khuyen_nghi"]["phuong_an"], row["ma"], s)
            if plan.data["co_nen_vay"]["ket_luan"] == "co_the_vay":
                chon = build(self.ds, s, chon=row["ma"])
                self.assertEqual(chon.data["khuyen_nghi"]["phuong_an"], row["ma"], s)
                self.assertTrue(any("hạn mức sẵn có" in x for x in chon.data["khuyen_nghi"]["ly_do"]), s)
        self.assertGreater(thay, 0)


class Kho(unittest.TestCase):
    def test_nang_cap_tu_ban_3_giu_du_lieu(self):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / "app.db"
            con = sqlite3.connect(f)
            con.executescript("CREATE TABLE dong_y (id INTEGER PRIMARY KEY AUTOINCREMENT, sme_id TEXT NOT NULL, dung_du_lieu "
                              "INTEGER NOT NULL, tra_cuu_cic INTEGER NOT NULL, rm_id TEXT NOT NULL, luc TEXT NOT NULL);"
                              "INSERT INTO dong_y (sme_id, dung_du_lieu, tra_cuu_cic, rm_id, luc) VALUES ('SME0009',1,1,'RM','x');"
                              "PRAGMA user_version = 3;")
            con.close()
            st = kho.Store(f)
            self.assertTrue(st.da_dong_y("SME0009"))
            self.assertFalse(st.dong_y_cuoi("SME0009")["chia_se"])
            self.assertEqual(st.tinh_trang(), {"phien_ban": kho.PHIEN_BAN, "nguyen_ven": True})


class Api(ApiCase):
    def setUp(self):
        super().setUp()
        self.load_dataset()

    def test_o_chia_se_khong_bat_buoc(self):
        p = "/api/ho-so/SME0009"
        r = self.client.post(f"{p}/dong-y", json={"dung_du_lieu": True, "tra_cuu_cic": True}).json()
        self.assertEqual((r["mo_ke_hoach"], r["chia_se"]), (True, False))
        self.assertEqual(self.client.get(f"{p}/xac-nhan").json(), {"chia_se": False, "han": {}})
        self.client.post(f"{p}/dong-y", json={"dung_du_lieu": True, "tra_cuu_cic": True, "chia_se": True})
        self.assertTrue(self.client.get(f"{p}/xac-nhan").json()["chia_se"])
        r = self.client.post(f"{p}/dong-y", json={"dung_du_lieu": True, "tra_cuu_cic": False, "chia_se": True}).json()
        self.assertFalse(r["mo_ke_hoach"])
        self.assertEqual(self.client.get(f"{p}/xac-nhan").status_code, 403)

    def test_xac_nhan_han_lay_ngay_tu_hoa_don(self):
        p = "/api/ho-so/SME0009"
        self.client.post(f"{p}/dong-y", json={"dung_du_lieu": True, "tra_cuu_cic": True})
        kh = self.client.get(f"{p}/ke-hoach").json()
        nn = kh["phan_tich"]["nguyen_nhan"]
        r = self.client.post(f"{p}/xac-nhan-han", json={"ma_hoa_don": nn["ma_hoa_don"]})
        self.assertEqual(r.json()["han"], {nn["ma_hoa_don"]: nn["han"]})
        self.assertEqual(self.client.post(f"{p}/xac-nhan-han", json={"ma_hoa_don": "KHONG-CO"}).status_code, 404)
        self.assertEqual(self.client.get(f"{p}/nhat-ky").json()[-1]["hanh_dong"], "xac_nhan_han")
        self.assertEqual(self.client.get(f"{p}/ke-hoach").json()["plan_hash"], kh["plan_hash"])

    def test_so_dam_phan_chi_dem_lan_da_xac_nhan(self):
        self.assertEqual(self.client.get("/api/ket-qua-dam-phan").json()["tong"], 0)
        p = "/api/ho-so/SME0009"
        self.client.post(f"{p}/dong-y", json={"dung_du_lieu": True, "tra_cuu_cic": True})
        ma = self.client.get(f"{p}/ke-hoach").json()["phan_tich"]["nguyen_nhan"]["ma_hoa_don"]
        tin = {"ma_hoa_don": ma, "loai_tra_loi": "dong_y_co_dieu_kien", "ngay_gian_them": 20, "phu_phi_pct": 1.5,
               "dieu_kien": ["trả trước một nửa"], "trich_nguyen_van": [], "do_chac": "chac"}
        i = self.client.post(f"{p}/loi-hua", json=tin).json()["id"]
        self.assertEqual(self.client.get("/api/ket-qua-dam-phan").json()["tong"], 0)
        self.client.post(f"{p}/loi-hua/{i}/xac-nhan")
        so = self.client.get("/api/ket-qua-dam-phan").json()
        self.assertEqual((so["tong"], so["dem"]["dong_y_co_dieu_kien"], so["ngay_gian_giua"], so["phu_phi_giua"]), (1, 1, 20, 1.5))
        self.assertTrue(so["cac_lan"][0]["tra_mot_phan"])
        self.client.post(f"{p}/loi-hua/{i}/bo")
        self.assertEqual(self.client.get("/api/ket-qua-dam-phan").json()["tong"], 0)
