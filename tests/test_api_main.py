"""T001: khung FastAPI, dạng lỗi chung cho mọi phương thức HTTP, thiếu dataset, phục vụ web."""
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
import api.main as main_mod
import api.store as store_mod
from api.main import API_METHODS, app
from xoaykip_core.data import Dataset


def _has_dataset() -> bool:
    try:
        Dataset().con.close()
        return True
    except Exception:
        return False


def _err(test: unittest.TestCase, r, status: int, ma: str | None = None):
    test.assertEqual(r.status_code, status, r.text)
    test.assertTrue(r.headers["content-type"].startswith("application/json"), r.headers)
    if r.request.method == "HEAD":  # HTTP không trả thân cho HEAD
        return
    body = r.json()
    test.assertTrue({"ma", "thong_bao"} <= set(body), body)
    test.assertTrue(isinstance(body["ma"], str) and body["ma"] and isinstance(body["thong_bao"], str) and body["thong_bao"])
    if ma:
        test.assertEqual(body["ma"], ma)


class NoDatasetTest(unittest.TestCase):
    """Chạy không cần dataset: thiếu dataset trả 503 thieu_dataset, đường dẫn sai ra lỗi đúng dạng."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.env = mock.patch.dict(os.environ, {"XOAYKIP_DANG_NHAP": "tat", "H4B_DATASET": str(Path(cls.tmp.name) / "khong-co"),
                                               store_mod.ENV_PATH: str(Path(cls.tmp.name) / "app.db")})
        cls.env.start()
        deps.reset_dataset()
        store_mod.reset_store()
        cls.c = TestClient(app, raise_server_exceptions=False)

    @classmethod
    def tearDownClass(cls):
        cls.env.stop()
        deps.reset_dataset()
        store_mod.reset_store()
        cls.tmp.cleanup()

    def test_health_without_dataset_is_503(self):
        _err(self, self.c.get("/api/suc-khoe"), 503, "thieu_dataset")

    def test_unknown_api_paths_every_method_use_error_shape(self):
        for path in ("/api/khong-co", "/api/suc-khoe/thua", "/api/khong-co/"):
            for method in API_METHODS:
                with self.subTest(method=method, path=path):
                    _err(self, self.c.request(method, path), 404, "chua_co")
        # Dưới /ho-so/{ma} hoặc /api: không bao giờ trả 200 hay lỗi không đúng dạng.
        for path in ("/api/ho-so/SME0009/khong-co", "/api/ho-so/SME9999/khong-co", "/api"):
            for method in API_METHODS:
                with self.subTest(method=method, path=path):
                    r = self.c.request(method, path)
                    _err(self, r, r.status_code)
                    self.assertIn(r.status_code, (404, 405, 503), r.text)

    def test_wrong_method_on_known_api_uses_error_shape(self):
        for method, path in (("POST", "/api/suc-khoe"), ("DELETE", "/api/suc-khoe"), ("HEAD", "/api/suc-khoe"),
                             ("PUT", "/api/suc-khoe"), ("GET", "/api/ho-so/SME0009/dong-y"),
                             ("DELETE", "/api/ho-so/SME0009/dong-y")):
            with self.subTest(method=method, path=path):
                r = self.c.request(method, path)
                _err(self, r, r.status_code)
                self.assertIn(r.status_code, (404, 405), r.text)

    def test_known_case_routes_without_dataset_are_503(self):
        _err(self, self.c.get("/api/ho-so/SME0009/nhat-ky"), 503, "thieu_dataset")
        _err(self, self.c.post("/api/ho-so/SME0009/dong-y", json={"dung_du_lieu": True, "tra_cuu_cic": True}),
             503, "thieu_dataset")
        _err(self, self.c.post("/api/ho-so/SME0009/duyet", json={"plan_hash": "x", "quyet_dinh": "duyet"}),
             503, "thieu_dataset")

    def test_bad_body_is_422_error_shape(self):
        r = self.c.post("/api/ho-so/SME0009/dong-y", content="không phải json",
                        headers={"content-type": "application/json"})
        _err(self, r, 422, "du_lieu_sai")
        self.assertTrue(all(r.json()["truong"]), r.json())

    def _dist(self, da_build: bool) -> Path:
        """Thư mục web tạm, để bài kiểm không phụ thuộc máy đang có web/dist hay chưa."""
        goc = tempfile.TemporaryDirectory()
        self.addCleanup(goc.cleanup)
        dist = Path(goc.name) / "web" / "dist"
        (dist / "assets").mkdir(parents=True)
        (Path(goc.name) / "bi-mat.txt").write_text("bi-mat", encoding="utf-8")
        if da_build:
            (dist / "index.html").write_text("<title>trang</title>", encoding="utf-8")
            (dist / "assets" / "a-123.js").write_text("//" + "x" * 5000, encoding="utf-8")
        p = mock.patch.object(main_mod, "DIST", dist)
        p.start()
        self.addCleanup(p.stop)
        return dist

    def test_web_without_build_is_503_error_shape(self):
        self._dist(False)
        _err(self, self.c.get("/"), 503, "chua_build_web")

    def test_web_does_not_serve_files_outside_dist(self):
        for da_build in (False, True):
            self._dist(da_build)
            with self.subTest(da_build=da_build):
                self.assertNotIn("bi-mat", self.c.get("/..%2f..%2fbi-mat.txt").text)

    def test_web_build_is_cached_and_compressed(self):
        self._dist(True)
        r = self.c.get("/ho-so/SME0144/ke-hoach")
        self.assertEqual((r.status_code, r.headers["cache-control"]), (200, "no-cache"))
        self.assertIn("trang", r.text)
        r = self.c.get("/assets/a-123.js", headers={"accept-encoding": "gzip"})
        self.assertIn("immutable", r.headers["cache-control"])
        self.assertEqual(r.headers.get("content-encoding"), "gzip")
        _err(self, self.c.get("/assets/cu-000.js"), 404, "chua_co")

    def test_api_docs_still_work(self):
        self.assertEqual(self.c.get("/api/docs").status_code, 200)
        self.assertEqual(self.c.get("/api/openapi.json").status_code, 200)


@unittest.skipUnless(_has_dataset(), "BỎ QUA: chưa có dataset")
class WithDatasetTest(unittest.TestCase):
    """Cần dataset BTC (không có trong repo): kiểm /api/suc-khoe đọc được 1.350 hồ sơ nhiều lần."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.env = mock.patch.dict(os.environ, {store_mod.ENV_PATH: str(Path(cls.tmp.name) / "app.db"), "XOAYKIP_DANG_NHAP": "tat"})
        cls.env.start()
        deps.reset_dataset()
        store_mod.reset_store()
        cls.c = TestClient(app)

    @classmethod
    def tearDownClass(cls):
        cls.env.stop()
        deps.reset_dataset()
        store_mod.reset_store()
        cls.tmp.cleanup()

    def test_health_reads_dataset_repeatedly(self):
        for _ in range(3):  # bắt lỗi dùng kết nối SQLite khác luồng
            self.assertEqual(self.c.get("/api/suc-khoe").json()["so_ho_so"], 1350)

    def test_unknown_case_is_404(self):
        _err(self, self.c.post("/api/ho-so/SME-KHONG-CO/dong-y",
                               json={"dung_du_lieu": True, "tra_cuu_cic": True}), 404, "khong_thay_ho_so")


if __name__ == "__main__":
    unittest.main()
