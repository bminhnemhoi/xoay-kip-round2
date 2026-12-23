"""T024: app.db bốn bảng theo data-model, nhật ký không sửa/xóa, mở lại vẫn còn, SQL dùng tham số."""
import ast
import json
import os
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from api.store import BANG, ENV_PATH, PHIEN_BAN, Store, db_path

ROOT = Path(__file__).resolve().parents[1]

COT = {
    "dong_y": ["id", "sme_id", "dung_du_lieu", "tra_cuu_cic", "rm_id", "luc", "chia_se"],
    "xac_nhan_han": ["id", "sme_id", "ma_hoa_don", "han", "rm_id", "luc"],
    "loi_hua": ["id", "sme_id", "ma_hoa_don", "ngay_gian_them", "phu_phi_pct", "dieu_kien", "trich_nguyen_van",
                "do_chac", "nguon", "trang_thai", "rm_id", "luc"],
    "ban_duyet": ["id", "sme_id", "plan_hash", "quyet_dinh", "ghi_chu", "rm_id", "luc", "dau_vao",
                  "ly_do_chon"],
    "nhat_ky": ["id", "sme_id", "hanh_dong", "chi_tiet", "rm_id", "luc"],
}


class StoreTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = Path(self.tmp.name) / "var" / "app.db"
        self.st = Store(self.path)

    def tearDown(self):
        self.tmp.cleanup()

    def _con(self):
        return sqlite3.connect(self.path)

    def test_four_tables_with_data_model_columns(self):
        con = self._con()
        try:
            tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
            self.assertTrue(set(BANG) <= tables)
            for name, cols in COT.items():
                got = [r[1] for r in con.execute(f"PRAGMA table_info({name})")]
                self.assertEqual(got, cols, name)
        finally:
            con.close()

    def test_default_path_and_env_override(self):
        with mock.patch.dict(os.environ, {}, clear=False):
            os.environ.pop(ENV_PATH, None)
            self.assertEqual(db_path(), ROOT / "var" / "app.db")
        with mock.patch.dict(os.environ, {ENV_PATH: str(self.path)}):
            self.assertEqual(db_path(), self.path)
            self.assertEqual(Store().path, self.path)

    def test_schema_version_and_newer_file_is_refused(self):
        self.assertEqual(self.st.tinh_trang(), {"phien_ban": PHIEN_BAN, "nguyen_ven": True})
        con = self._con()
        con.execute(f"PRAGMA user_version = {PHIEN_BAN + 1}")
        con.close()
        with self.assertRaises(RuntimeError):
            Store(self.path)

    def test_transaction_saves_all_or_nothing(self):
        luc = "2026-12-19T10:00:00+00:00"
        with self.assertRaises(sqlite3.IntegrityError), self.st.giao_dich():
            self.st.them_nhat_ky("SME0009", "duyet", {}, "RM1", luc)
            self.st.ghi_ban_duyet("SME0009", "abc", "sai", "", "RM1", luc)  # vi phạm CHECK
        self.assertEqual(self.st.doc_nhat_ky("SME0009"), [])
        with self.st.giao_dich(), self.st.giao_dich():  # lồng nhau thì nhập chung
            self.st.ghi_ban_duyet("SME0009", "abc", "duyet", "", "RM1", luc)
            self.st.them_nhat_ky("SME0009", "duyet", {}, "RM1", luc)
        self.assertEqual(len(self.st.doc_nhat_ky("SME0009")), 1)
        self.assertEqual(self.st.ban_duyet_cuoi("SME0009")["plan_hash"], "abc")

    def test_data_survives_reopen(self):
        self.st.ghi_dong_y("SME0009", True, True, "RM1", "2026-12-19T10:00:00+00:00")
        self.st.ghi_ban_duyet("SME0009", "abc", "duyet", "ổn", "RM1", "2026-12-19T10:01:00+00:00")
        self.st.ghi_loi_hua("SME0009", "HD1", 7, 1.0, ["điều kiện"], ["trích"], "chac", "ai",
                            "cho_rm_xac_nhan", None, "2026-12-19T10:02:00+00:00")
        self.st.them_nhat_ky("SME0009", "dong_y", {"mo_ke_hoach": True}, "RM1", "2026-12-19T10:00:00+00:00")

        again = Store(self.path)  # mở lại file đã có
        self.assertTrue(again.da_dong_y("SME0009"))
        self.assertEqual(again.ban_duyet_cuoi("SME0009")["plan_hash"], "abc")
        self.assertEqual(again.doc_loi_hua("SME0009")[0]["dieu_kien"], ["điều kiện"])
        self.assertEqual([r["hanh_dong"] for r in again.doc_nhat_ky("SME0009")], ["dong_y"])

    def test_nhat_ky_cannot_be_updated_or_deleted(self):
        row = self.st.them_nhat_ky("SME0009", "dong_y", {"a": 1}, "RM1", "2026-12-19T10:00:00+00:00")
        con = self._con()
        try:
            attempts = [
                ("UPDATE nhat_ky SET hanh_dong = 'sua' WHERE id = ?", (row["id"],)),
                ("UPDATE nhat_ky SET chi_tiet = '{}' WHERE sme_id = ?", ("SME0009",)),
                ("UPDATE nhat_ky SET id = id WHERE sme_id = ?", ("SME0009",)),
                ("DELETE FROM nhat_ky WHERE id = ?", (row["id"],)),
                ("DELETE FROM nhat_ky WHERE sme_id = ?", ("SME0009",)),
                ("DELETE FROM nhat_ky", ()),
                ("INSERT OR REPLACE INTO nhat_ky (id, sme_id, hanh_dong, chi_tiet, rm_id, luc) "
                 "VALUES (?, 'X', 'sua', '{}', 'RM', 'luc')", (row["id"],)),
            ]
            for sql, args in attempts:
                with self.subTest(sql=sql):
                    with self.assertRaises(sqlite3.IntegrityError):
                        con.execute(sql, args)
            con.rollback()
            self.assertEqual(con.execute("SELECT count(*) FROM nhat_ky").fetchone()[0], 1)
        finally:
            con.close()
        # Trigger vẫn còn sau khi mở lại file.
        con = sqlite3.connect(self.path)
        try:
            triggers = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type = 'trigger'")}
            self.assertEqual(len(triggers), 3)
            for sql in ("DELETE FROM nhat_ky", "UPDATE nhat_ky SET hanh_dong = 'x'"):
                with self.assertRaises(sqlite3.IntegrityError):
                    con.execute(sql)
            con.rollback()
            self.assertEqual(con.execute("SELECT count(*) FROM nhat_ky").fetchone()[0], 1)
        finally:
            con.close()

    def test_log_append_still_works(self):
        self.st.them_nhat_ky("SME0009", "a", {}, "RM", "t1")
        self.st.them_nhat_ky("SME0009", "b", {}, "RM", "t2")
        self.assertEqual([r["hanh_dong"] for r in self.st.doc_nhat_ky("SME0009")], ["a", "b"])

    def test_customers_do_not_mix(self):
        self.st.ghi_dong_y("SME0009", True, True, "RM", "t1")
        self.st.them_nhat_ky("SME0009", "dong_y", {}, "RM", "t1")
        self.assertFalse(self.st.da_dong_y("SME0144"))
        self.assertEqual(self.st.doc_nhat_ky("SME0144"), [])
        self.assertIsNone(self.st.ban_duyet_cuoi("SME0144"))

    def test_consent_needs_both_boxes_and_latest_record_counts(self):
        self.st.ghi_dong_y("SME0009", True, False, "RM", "t1")
        self.assertFalse(self.st.da_dong_y("SME0009"))
        self.st.ghi_dong_y("SME0009", True, True, "RM", "t2")
        self.assertTrue(self.st.da_dong_y("SME0009"))
        self.st.ghi_dong_y("SME0009", False, True, "RM", "t3")
        self.assertFalse(self.st.da_dong_y("SME0009"))

    def test_values_are_parameterised(self):
        """Chuỗi có dấu nháy không làm vỡ SQL và được lưu nguyên văn (SQL luôn dùng tham số)."""
        tricky = "'; DROP TABLE nhat_ky; --"
        row = self.st.them_nhat_ky("SME0009", "dong_y", {"ghi": tricky}, tricky, "t1")
        self.assertEqual(row["chi_tiet"]["ghi"], tricky)
        self.assertEqual(self.st.doc_nhat_ky("SME0009")[0]["rm_id"], tricky)
        self.assertEqual(self.st.ghi_dong_y(tricky, True, True, tricky, "t1")["sme_id"], tricky)
        self.assertEqual(self.st.ban_duyet_cuoi(tricky), None)
        # Không câu SQL nào trong store được ghép chuỗi động (f-string, +, %, .format).
        tree = ast.parse((ROOT / "api" / "store.py").read_text(encoding="utf-8"))
        sql_words = ("SELECT", "INSERT", "UPDATE", "DELETE", "CREATE", "PRAGMA")
        for node in ast.walk(tree):
            if isinstance(node, ast.Call) and getattr(node.func, "attr", "") == "execute":
                sql = node.args[0]
                self.assertIsInstance(sql, (ast.Constant, ast.Name), "execute() chỉ nhận SQL cố định")
            if isinstance(node, (ast.JoinedStr, ast.BinOp)):
                literal = ast.dump(node) if not isinstance(node, ast.JoinedStr) else "".join(
                    getattr(v, "value", "") for v in node.values if isinstance(v, ast.Constant))
                self.assertFalse(any(w in literal.upper() for w in sql_words), ast.dump(node))
        self.assertNotIn("executescript(f", (ROOT / "api" / "store.py").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
