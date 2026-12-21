"""Kho trạng thái của Xoay Kịp: ``xoay-kip/var/app.db`` (data-model.md).

Bốn bảng ``dong_y``, ``loi_hua``, ``ban_duyet``, ``nhat_ky``. Chỉ trạng thái do người dùng tạo
mới nằm ở đây; dữ liệu tài chính vẫn đọc từ dataset, không sao chép sang. ``nhat_ky`` chỉ
được thêm: hai trigger chặn UPDATE và DELETE. Mọi câu SQL đều dùng tham số.

Đổi đường dẫn khi chạy thử hoặc khi kiểm: ``Store(Path(...))`` hoặc biến môi trường
``XOAYKIP_APP_DB``.
"""
from __future__ import annotations

import contextlib
import json
import os
import sqlite3
import threading
from pathlib import Path

DEFAULT_PATH = Path(__file__).resolve().parent.parent / "var" / "app.db"
ENV_PATH = "XOAYKIP_APP_DB"

TRANG_THAI_LOI_HUA = ("cho_rm_xac_nhan", "da_xac_nhan", "da_bo", "hoi_lai", "chuyen_rm")

SCHEMA = """
CREATE TABLE IF NOT EXISTS dong_y (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    sme_id       TEXT    NOT NULL,
    dung_du_lieu INTEGER NOT NULL CHECK (dung_du_lieu IN (0, 1)),
    tra_cuu_cic  INTEGER NOT NULL CHECK (tra_cuu_cic IN (0, 1)),
    rm_id        TEXT    NOT NULL,
    luc          TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_dong_y_sme ON dong_y (sme_id, id);

CREATE TABLE IF NOT EXISTS loi_hua (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    sme_id           TEXT    NOT NULL,
    ma_hoa_don       TEXT    NOT NULL,
    ngay_gian_them   INTEGER,
    phu_phi_pct      REAL,
    dieu_kien        TEXT    NOT NULL DEFAULT '[]',
    trich_nguyen_van TEXT    NOT NULL DEFAULT '[]',
    do_chac          TEXT    NOT NULL CHECK (do_chac IN ('chac', 'khong_chac', 'can_hoi_lai')),
    nguon            TEXT    NOT NULL CHECK (nguon IN ('ai', 'nhap_tay')),
    trang_thai       TEXT    NOT NULL CHECK (trang_thai IN
                             ('cho_rm_xac_nhan', 'da_xac_nhan', 'da_bo', 'hoi_lai', 'chuyen_rm')),
    rm_id            TEXT,
    luc              TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_loi_hua_sme ON loi_hua (sme_id, id);

CREATE TABLE IF NOT EXISTS ban_duyet (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    sme_id     TEXT    NOT NULL,
    plan_hash  TEXT    NOT NULL,
    quyet_dinh TEXT    NOT NULL CHECK (quyet_dinh IN ('duyet', 'tra_lai')),
    ghi_chu    TEXT    NOT NULL DEFAULT '',
    rm_id      TEXT    NOT NULL,
    luc        TEXT    NOT NULL,
    dau_vao    TEXT    NOT NULL DEFAULT '{}',
    ly_do_chon TEXT    NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_ban_duyet_sme ON ban_duyet (sme_id, id);

CREATE TABLE IF NOT EXISTS nhat_ky (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    sme_id    TEXT    NOT NULL,
    hanh_dong TEXT    NOT NULL,
    chi_tiet  TEXT    NOT NULL DEFAULT '{}',
    rm_id     TEXT    NOT NULL,
    luc       TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_nhat_ky_sme ON nhat_ky (sme_id, id);

CREATE TRIGGER IF NOT EXISTS nhat_ky_khong_thay_the BEFORE INSERT ON nhat_ky
FOR EACH ROW
WHEN NEW.id IS NOT NULL AND EXISTS (SELECT 1 FROM nhat_ky WHERE id = NEW.id)
BEGIN
    SELECT RAISE(ABORT, 'nhật ký chỉ được thêm, không được sửa hay thay thế');
END;

CREATE TRIGGER IF NOT EXISTS nhat_ky_khong_sua BEFORE UPDATE ON nhat_ky
FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'nhật ký chỉ được thêm, không được sửa');
END;

CREATE TRIGGER IF NOT EXISTS nhat_ky_khong_xoa BEFORE DELETE ON nhat_ky
FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'nhật ký chỉ được thêm, không được xóa');
END;
"""

# Phiên bản cấu trúc, lưu trong ``PRAGMA user_version``. Đổi bảng thì tăng cả hai dòng này và thêm bước vào ``NANG_CAP``.
PHIEN_BAN = 2
DAT_PHIEN_BAN = "PRAGMA user_version = 2"
NANG_CAP: dict[int, str] = {  # {phiên bản đích: câu SQL đưa từ bản liền trước lên}, mỗi bước là một giao dịch
    2: """BEGIN;
ALTER TABLE ban_duyet ADD COLUMN dau_vao TEXT NOT NULL DEFAULT '{}';
ALTER TABLE ban_duyet ADD COLUMN ly_do_chon TEXT NOT NULL DEFAULT '';
PRAGMA user_version = 2;
COMMIT;""",
}

BANG = ("dong_y", "loi_hua", "ban_duyet", "nhat_ky")

_store: "Store | None" = None


def db_path() -> Path:
    """Đường dẫn file app.db: biến môi trường ``XOAYKIP_APP_DB`` nếu có, không thì ``var/app.db``."""
    return Path(os.environ.get(ENV_PATH) or DEFAULT_PATH)


def get_store() -> "Store":
    """Store dùng chung của ứng dụng; mở ``app.db`` ở lần gọi đầu."""
    global _store
    if _store is None:
        _store = Store()
    return _store


def reset_store() -> None:
    """Quên store đang giữ để lần gọi sau mở lại theo đường dẫn hiện tại (dùng khi kiểm thử)."""
    global _store
    _store = None


class Store:
    """Truy cập ``app.db``. Mỗi lần đọc/ghi mở một kết nối ngắn rồi đóng, nên dùng được từ mọi luồng."""

    def __init__(self, path: str | os.PathLike | None = None):
        self.path = Path(path) if path is not None else db_path()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._luong = threading.local()
        with self._con() as con:
            self._dung_cau_truc(con)

    @staticmethod
    def _dung_cau_truc(con: sqlite3.Connection) -> None:
        co = con.execute("PRAGMA user_version").fetchone()[0]
        if co > PHIEN_BAN:  # file do bản mới hơn tạo: không đoán, không ghi đè
            raise RuntimeError(f"app.db ở phiên bản {co}, mới hơn bản đang chạy ({PHIEN_BAN}).")
        for v in range(co + 1, PHIEN_BAN + 1) if co else ():
            con.executescript(NANG_CAP[v])
        con.executescript(SCHEMA)
        con.execute(DAT_PHIEN_BAN)

    def tinh_trang(self) -> dict:
        """Cho ``/api/suc-khoe``: mở được file, đúng phiên bản, không hỏng."""
        with self._con() as con:
            return {"phien_ban": con.execute("PRAGMA user_version").fetchone()[0],
                    "nguyen_ven": con.execute("PRAGMA quick_check").fetchone()[0] == "ok"}

    @contextlib.contextmanager
    def giao_dich(self):
        """Gộp nhiều lần ghi thành một: hoặc lưu hết, hoặc không lưu gì.

        Dùng khi một việc của RM ghi nhiều dòng (đổi lời hứa kèm nhật ký), để dữ liệu và nhật ký không lệch nhau."""
        if getattr(self._luong, "con", None) is not None:  # đang ở trong một giao dịch: nhập chung
            yield self
            return
        with self._con() as con:
            con.execute("BEGIN IMMEDIATE")
            self._luong.con = con
            try:
                yield self
            finally:
                self._luong.con = None

    @contextlib.contextmanager
    def _con(self):
        chung = getattr(getattr(self, "_luong", None), "con", None)
        if chung is not None:  # trong ``giao_dich``: lưu hay bỏ do giao dịch quyết định
            yield chung
            return
        con = sqlite3.connect(self.path, timeout=5)
        con.row_factory = sqlite3.Row
        try:
            yield con
            con.commit()
        except Exception:
            con.rollback()
            raise
        finally:
            con.close()

    def _find(self, sql: str, args: tuple) -> list[dict]:
        with self._con() as con:
            return [dict(r) for r in con.execute(sql, args)]

    # --- đồng ý ---

    def ghi_dong_y(self, sme_id: str, dung_du_lieu: bool, tra_cuu_cic: bool, rm_id: str, luc: str) -> dict:
        with self._con() as con:
            cur = con.execute(
                "INSERT INTO dong_y (sme_id, dung_du_lieu, tra_cuu_cic, rm_id, luc) VALUES (?, ?, ?, ?, ?)",
                (sme_id, int(bool(dung_du_lieu)), int(bool(tra_cuu_cic)), rm_id, luc),
            )
            row_id = cur.lastrowid
        return self._dong_y(row_id)

    def _dong_y(self, row_id: int) -> dict:
        row = self._find("SELECT * FROM dong_y WHERE id = ?", (row_id,))[0]
        row["dung_du_lieu"] = bool(row["dung_du_lieu"])
        row["tra_cuu_cic"] = bool(row["tra_cuu_cic"])
        return row

    def dong_y_cuoi(self, sme_id: str) -> dict | None:
        rows = self._find("SELECT * FROM dong_y WHERE sme_id = ? ORDER BY id DESC LIMIT 1", (sme_id,))
        if not rows:
            return None
        row = rows[0]
        row["dung_du_lieu"] = bool(row["dung_du_lieu"])
        row["tra_cuu_cic"] = bool(row["tra_cuu_cic"])
        return row

    def da_dong_y(self, sme_id: str) -> bool:
        """Chỉ lần ghi nhận mới nhất được tính; phải bật cả hai ô mới mở kế hoạch."""
        row = self.dong_y_cuoi(sme_id)
        return bool(row and row["dung_du_lieu"] and row["tra_cuu_cic"])

    # --- duyệt ---

    def ghi_ban_duyet(self, sme_id: str, plan_hash: str, quyet_dinh: str, ghi_chu: str,
                      rm_id: str, luc: str, dau_vao: dict | None = None, ly_do_chon: str = "") -> dict:
        """``dau_vao``: ``{giay, tinh_huong, chon}`` lúc duyệt, để dựng lại đúng kế hoạch đã duyệt."""
        with self._con() as con:
            cur = con.execute(
                "INSERT INTO ban_duyet (sme_id, plan_hash, quyet_dinh, ghi_chu, rm_id, luc, dau_vao, ly_do_chon) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (sme_id, plan_hash, quyet_dinh, ghi_chu, rm_id, luc,
                 json.dumps(dau_vao or {}, ensure_ascii=False, sort_keys=True), ly_do_chon),
            )
            row_id = cur.lastrowid
        return _ban_duyet_dict(self._find("SELECT * FROM ban_duyet WHERE id = ?", (row_id,))[0])

    def ban_duyet_cuoi(self, sme_id: str) -> dict | None:
        rows = self._find("SELECT * FROM ban_duyet WHERE sme_id = ? ORDER BY id DESC LIMIT 1", (sme_id,))
        return _ban_duyet_dict(rows[0]) if rows else None

    # --- lời hứa ---

    def ghi_loi_hua(self, sme_id: str, ma_hoa_don: str, ngay_gian_them: int | None, phu_phi_pct: float | None,
                    dieu_kien: list, trich_nguyen_van: list, do_chac: str, nguon: str, trang_thai: str,
                    rm_id: str | None, luc: str) -> dict:
        with self._con() as con:
            cur = con.execute(
                "INSERT INTO loi_hua (sme_id, ma_hoa_don, ngay_gian_them, phu_phi_pct, dieu_kien, "
                "trich_nguyen_van, do_chac, nguon, trang_thai, rm_id, luc) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (sme_id, ma_hoa_don, ngay_gian_them, phu_phi_pct,
                 json.dumps(dieu_kien, ensure_ascii=False), json.dumps(trich_nguyen_van, ensure_ascii=False),
                 do_chac, nguon, trang_thai, rm_id, luc),
            )
            row_id = cur.lastrowid
        return self._loi_hua(row_id)

    def _loi_hua(self, row_id: int) -> dict:
        row = self._find("SELECT * FROM loi_hua WHERE id = ?", (row_id,))[0]
        return _loi_hua_dict(row)

    def doc_loi_hua(self, sme_id: str) -> list[dict]:
        return [_loi_hua_dict(r) for r in self._find("SELECT * FROM loi_hua WHERE sme_id = ? ORDER BY id", (sme_id,))]

    def doi_trang_thai_loi_hua(self, loi_hua_id: int, sme_id: str, trang_thai: str, rm_id: str | None = None) -> dict | None:
        with self._con() as con:
            cur = con.execute(
                "UPDATE loi_hua SET trang_thai = ?, rm_id = COALESCE(?, rm_id) WHERE id = ? AND sme_id = ?",
                (trang_thai, rm_id, loi_hua_id, sme_id),
            )
            if cur.rowcount == 0:
                return None
        return self._loi_hua(loi_hua_id)

    # --- nhật ký: chỉ thêm, không sửa, không xóa ---

    def them_nhat_ky(self, sme_id: str, hanh_dong: str, chi_tiet: dict, rm_id: str, luc: str) -> dict:
        """``chi_tiet`` chỉ chứa dữ liệu ngắn, không định danh: không chép ghi chú, tin nhắn hay tên."""
        with self._con() as con:
            cur = con.execute(
                "INSERT INTO nhat_ky (sme_id, hanh_dong, chi_tiet, rm_id, luc) VALUES (?, ?, ?, ?, ?)",
                (sme_id, hanh_dong, json.dumps(chi_tiet, ensure_ascii=False, sort_keys=True), rm_id, luc),
            )
            row_id = cur.lastrowid
        return self._nhat_ky(row_id)

    def _nhat_ky(self, row_id: int) -> dict:
        row = self._find("SELECT * FROM nhat_ky WHERE id = ?", (row_id,))[0]
        row["chi_tiet"] = json.loads(row["chi_tiet"])
        return row

    def doc_nhat_ky(self, sme_id: str) -> list[dict]:
        rows = self._find("SELECT * FROM nhat_ky WHERE sme_id = ? ORDER BY id", (sme_id,))
        for row in rows:
            row["chi_tiet"] = json.loads(row["chi_tiet"])
        return rows


def _ban_duyet_dict(row: dict) -> dict:
    row["dau_vao"] = json.loads(row["dau_vao"])
    return row


def _loi_hua_dict(row: dict) -> dict:
    row["dieu_kien"] = json.loads(row["dieu_kien"])
    row["trich_nguyen_van"] = json.loads(row["trich_nguyen_van"])
    return row
