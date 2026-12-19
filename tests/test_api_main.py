import unittest

try:
    from fastapi.testclient import TestClient
except ImportError:  # lõi vẫn kiểm được khi chưa cài phần web
    raise unittest.SkipTest("Chưa cài requirements.txt")

from api.main import app


class ApiMainTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.c = TestClient(app)

    def test_health_reads_dataset_repeatedly(self):
        for _ in range(3):  # bắt lỗi dùng kết nối SQLite khác luồng
            self.assertEqual(self.c.get("/api/suc-khoe").json()["so_ho_so"], 1350)

    def test_unknown_api_uses_error_shape(self):
        r = self.c.get("/api/khong-co")
        self.assertEqual((r.status_code, set(r.json())), (404, {"ma", "thong_bao"}))

    def test_web_does_not_serve_files_outside_dist(self):
        r = self.c.get("/..%2f..%2frequirements.txt")
        self.assertNotIn("uvicorn", r.text)


if __name__ == "__main__":
    unittest.main()
