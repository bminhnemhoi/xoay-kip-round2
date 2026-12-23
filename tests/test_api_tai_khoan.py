"""Đăng ký, đăng nhập, phiên, và cửa chặn API khi chưa vào."""
from __future__ import annotations

import os
import sqlite3
import sys
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parent.parent)]

from api_support import ApiCase, TestClient

from api import routes_tai_khoan as tk
from api.main import app
from api.store import PHIEN_BAN, get_store
from scripts.dat_lai_mat_khau import dat_lai

GOC = "/api/tai-khoan"
LAN = {"ten": "  Lan   Anh ", "email": "Lan@Nganhang.vn", "mat_khau": "mua-dong-2026"}


class TaiKhoan(ApiCase):
    def setUp(self) -> None:
        super().setUp()
        self.enterContext(patch.dict(os.environ, {"XOAYKIP_DANG_NHAP": "", "XOAYKIP_MA_MOI": ""}))
        self.enterContext(patch.object(tk, "_sai", {}))

    def dang_ky(self, c=None, **doi):
        return (c or self.client).post(f"{GOC}/dang-ky", json={**LAN, **doi})

    def vao(self, c, mat_khau=LAN["mat_khau"], email=LAN["email"], **them):
        return c.post(f"{GOC}/dang-nhap", json={"email": email, "mat_khau": mat_khau, **them})

    def may_khac(self):
        return self.enterContext(TestClient(app))

    def test_chua_vao_thi_bi_chan(self):
        for duong in ("viec-hom-nay", "ho-so/SME0009/ke-hoach", "ho-so/KHONG-CO/nhat-ky", "khong-co", "tai-khoan/doi-ten"):
            r = self.client.get(f"/api/{duong}")
            self.assertEqual((r.status_code, r.json()["ma"]), (401, "chua_dang_nhap"), duong)
        self.assertEqual(self.client.post("/api/ho-so/SME0009/duyet", json={}).status_code, 401)
        self.assertEqual(self.client.get(f"{GOC}/toi").json(), {"tai_khoan": None, "can_ma_moi": False, "cho_dung_thu": True})

    def test_dang_ky_xong_la_vao_luon(self):
        r = self.dang_ky()
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.json()["tai_khoan"], {"ten": "Lan Anh", "email": "lan@nganhang.vn", "rm_id": "RM-0001", "dung_thu": False})
        self.assertEqual(self.client.get(f"{GOC}/toi").json(), r.json())

    def test_cookie_kin_va_db_khong_giu_mat_khau_hay_ma_phien(self):
        cookie = self.dang_ky().headers["set-cookie"]
        for x in ("HttpOnly", "SameSite=lax", "Path=/api"):
            self.assertIn(x, cookie)
        self.assertNotIn("Max-Age", cookie)
        self.assertNotIn("Secure", cookie)
        ma = cookie.split("=", 1)[1].split(";")[0]
        with closing(sqlite3.connect(get_store().path)) as con:
            kho = "\n".join(con.iterdump())
        self.assertNotIn(LAN["mat_khau"], kho)
        self.assertNotIn(ma, kho)
        r = self.client.post(f"{GOC}/dang-nhap", json={**LAN, "giu": True}, headers={"x-forwarded-proto": "https"})
        self.assertIn("Secure", r.headers["set-cookie"])
        self.assertIn(f"Max-Age={tk.MOT_THANG}", r.headers["set-cookie"])

    def test_o_sai_thi_bao_dung_o(self):
        for doi, ma, truong in (({"ten": " a "}, 422, "ten"), ({"ten": "x" * 41}, 422, "ten"), ({"email": "lan@nganhang"}, 422, "email"),
                                ({"email": "a b@c.vn"}, 422, "email"), ({"mat_khau": "1234567"}, 422, "mat_khau")):
            r = self.dang_ky(**doi)
            self.assertEqual((r.status_code, r.json()["truong"]), (ma, [truong]), doi)
        self.dang_ky()
        r = self.dang_ky(email="LAN@nganhang.vn ")
        self.assertEqual((r.status_code, r.json()["ma"], r.json()["truong"]), (409, "email_da_co", ["email"]))

    def test_dang_nhap_dang_xuat(self):
        self.dang_ky()
        c = self.may_khac()
        self.assertEqual(self.vao(c, " LAN@nganhang.vn").status_code, 401)
        self.assertEqual(self.vao(c, email=" LAN@nganhang.vn ").status_code, 200)
        cu = c.cookies.get(tk.COOKIE)
        self.assertIsNone(c.post(f"{GOC}/dang-xuat").json()["tai_khoan"])
        c.cookies.set(tk.COOKIE, cu, path="/api")  # giữ lại cookie cũ cũng không dùng được nữa
        self.assertIsNone(c.get(f"{GOC}/toi").json()["tai_khoan"])
        self.assertIsNotNone(self.client.get(f"{GOC}/toi").json()["tai_khoan"])

    def test_email_la_va_mat_khau_sai_bao_nhu_nhau_roi_khoa(self):
        self.dang_ky()
        c = self.may_khac()
        la, sai = self.vao(c, email="ai-do@nganhang.vn"), self.vao(c, "sai-mat-khau")
        self.assertEqual((la.status_code, la.json()), (sai.status_code, sai.json()))
        for _ in range(tk.SAI_TOI_DA - 1):
            self.vao(c, "sai-mat-khau")
        self.assertEqual(self.vao(c).status_code, 429)
        with patch.object(tk.time, "monotonic", return_value=tk.time.monotonic() + tk.CHO_GIAY + 1):
            self.assertEqual(self.vao(c).status_code, 200)

    def test_phien_het_han(self):
        self.dang_ky()
        with patch.object(tk.time, "time", return_value=tk.time.time() + tk.MOT_CA + 1):
            self.assertEqual(self.client.get("/api/viec-hom-nay").status_code, 401)

    def test_doi_ten_va_mat_khau(self):
        self.dang_ky()
        c = self.may_khac()
        self.vao(c)
        self.assertEqual(self.client.post(f"{GOC}/doi-ten", json={"ten": "Lan Chi"}).json()["tai_khoan"]["ten"], "Lan Chi")
        doi = lambda cu, moi: self.client.post(f"{GOC}/doi-mat-khau", json={"mat_khau_cu": cu, "mat_khau_moi": moi})
        self.assertEqual(doi("sai-roi-nhe", "mua-xuan-2027").json()["truong"], ["mat_khau_cu"])
        self.assertEqual(doi(LAN["mat_khau"], "ngan").json()["truong"], ["mat_khau_moi"])
        self.assertEqual(doi(LAN["mat_khau"], "mua-xuan-2027").status_code, 200)
        self.assertIsNotNone(self.client.get(f"{GOC}/toi").json()["tai_khoan"])
        self.assertIsNone(c.get(f"{GOC}/toi").json()["tai_khoan"])  # máy khác phải vào lại
        self.assertEqual((self.vao(c).status_code, self.vao(c, "mua-xuan-2027").status_code), (401, 200))

    def test_quan_tri_dat_lai_mat_khau(self):
        self.dang_ky()
        moi = dat_lai("Lan@nganhang.vn")
        self.assertIsNone(self.client.get(f"{GOC}/toi").json()["tai_khoan"])
        self.assertEqual((self.vao(self.client).status_code, self.vao(self.client, moi).status_code), (401, 200))

    def test_dung_thu(self):
        r = self.client.post(f"{GOC}/dung-thu")
        self.assertEqual(r.json()["tai_khoan"], {"ten": "", "email": None, "rm_id": tk.RM_GIA_LAP, "dung_thu": True})
        r = self.client.post(f"{GOC}/doi-ten", json={"ten": "Lan"})
        self.assertEqual((r.status_code, r.json()["ma"]), (403, "dang_dung_thu"))

    def test_ma_moi_dong_loi_dung_thu(self):
        self.client.post(f"{GOC}/dung-thu")
        with patch.dict(os.environ, {"XOAYKIP_MA_MOI": "cua-hang-7"}):
            self.assertEqual(self.client.get(f"{GOC}/toi").json(), {"tai_khoan": None, "can_ma_moi": True, "cho_dung_thu": False})
            self.assertEqual(self.client.post(f"{GOC}/dung-thu").status_code, 403)
            self.assertEqual(self.dang_ky(ma_moi="đoán bừa").json()["truong"], ["ma_moi"])
            self.assertEqual(self.dang_ky(ma_moi=" cua-hang-7 ").status_code, 201)

    def test_nhat_ky_ghi_dung_nguoi_lam(self):
        self.load_dataset()
        self.dang_ky()
        ho_so = "/api/ho-so/SME0009"
        self.consent(ho_so)
        thu = self.may_khac()
        thu.post(f"{GOC}/dung-thu")
        thu.post(f"{ho_so}/da-nhan-ncc")
        self.assertEqual([(x["hanh_dong"], x["rm_id"]) for x in self.client.get(f"{ho_so}/nhat-ky").json()],
                         [("dong_y", "RM-0001"), ("da_nhan_ncc", tk.RM_GIA_LAP)])
        self.assertEqual(self.client.get("/api/viec-hom-nay").status_code, 200)

    def test_nang_cap_tu_ban_2(self):
        st = get_store()
        with closing(sqlite3.connect(st.path)) as con:
            con.executescript("DROP TABLE phien; DROP TABLE tai_khoan; PRAGMA user_version = 2;")
        self.assertEqual(type(st)(st.path).tinh_trang(), {"phien_ban": PHIEN_BAN, "nguyen_ven": True})
        self.assertEqual(self.dang_ky().status_code, 201)


if __name__ == "__main__":
    unittest.main()
