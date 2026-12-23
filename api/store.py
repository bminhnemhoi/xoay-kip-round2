"""Kho trạng thái của Xoay Kịp: ``xoay-kip/var/app.db`` (data-model.md).

Năm bảng nghiệp vụ ``dong_y``, ``xac_nhan_han``, ``loi_hua``, ``ban_duyet``, ``nhat_ky`` và hai bảng đăng
nhập ``tai_khoan``, ``phien``. Chỉ trạng thái do người dùng tạo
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
    luc          TEXT    NOT NULL,
    chia_se      INTEGER NOT NULL DEFAULT 0 CHECK (chia_se IN (0, 1))
);
CREATE INDEX IF NOT EXISTS idx_dong_y_sme ON dong_y (sme_id, id);

CREATE TABLE IF NOT EXISTS xac_nhan_han (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    sme_id     TEXT    NOT NULL,
    ma_hoa_don TEXT    NOT NULL,
    han        TEXT    NOT NULL,
    rm_id      TEXT    NOT NULL,
    luc        TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_xac_nhan_han_sme ON xac_nhan_han (sme_id, id);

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

CREATE TABLE IF NOT EXISTS tai_khoan (
    id    INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    ten   TEXT NOT NULL,
    bam   TEXT NOT NULL,
    luc   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS phien (
    bam_ma       TEXT    PRIMARY KEY,
    tai_khoan_id INTEGER REFERENCES tai_khoan (id),
    het_han      INTEGER NOT NULL
);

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
PHIEN_BAN = 4
DAT_PHIEN_BAN = "PRAGMA user_version = 4"
NANG_CAP: dict[int, str] = {  # {phiên bản đích: câu SQL đưa từ bản liền trước lên}, mỗi bước là một giao dịch
    2: """BEGIN;
ALTER TABLE ban_duyet ADD COLUMN dau_vao TEXT NOT NULL DEFAULT '{}';
ALTER TABLE ban_duyet ADD COLUMN ly_do_chon TEXT NOT NULL DEFAULT '';
PRAGMA user_version = 2;
COMMIT;""",
    3: "PRAGMA user_version = 3;",  # chỉ thêm bảng tai_khoan, phien; SCHEMA tự tạo
    4: "PRAGMA user_version = 4;",  # bảng xac_nhan_han do SCHEMA tự tạo, cột dong_y.chia_se thêm ở _dung_cau_truc
}

BANG = ("dong_y", "xac_nhan_han", "loi_hua", "ban_duyet", "nhat_ky", "tai_khoan", "phien")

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
        if "chia_se" not in {r[1] for r in con.execute("PRAGMA table_info(dong_y)")}:  # file từ bản 3 trở về trước
            con.execute("ALTER TABLE dong_y ADD COLUMN chia_se INTEGER NOT NULL DEFAULT 0 CHECK (chia_se IN (0, 1))")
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

    # --- tài khoản và phiên đăng nhập ---

    def tao_tai_khoan(self, email: str, ten: str, bam: str, luc: str) -> dict:
        """Email trùng thì ném ``sqlite3.IntegrityError``."""
        with self._con() as con:
            con.execute("INSERT INTO tai_khoan (email, ten, bam, luc) VALUES (?, ?, ?, ?)", (email, ten, bam, luc))
        return self.tai_khoan_theo_email(email)

    def tai_khoan_theo_email(self, email: str) -> dict | None:
        rows = self._find("SELECT * FROM tai_khoan WHERE email = ?", (email,))
        return rows[0] if rows else None

    def doi_tai_khoan(self, tai_khoan_id: int, ten: str | None = None, bam: str | None = None) -> None:
        with self._con() as con:
            con.execute("UPDATE tai_khoan SET ten = COALESCE(?, ten), bam = COALESCE(?, bam) WHERE id = ?",
                        (ten, bam, tai_khoan_id))

    def tao_phien(self, bam_ma: str, tai_khoan_id: int | None, bay_gio: int, het_han: int) -> None:
        """``tai_khoan_id`` là None khi dùng thử. Nhân lúc này dọn các phiên đã hết hạn."""
        with self._con() as con:
            con.execute("DELETE FROM phien WHERE het_han <= ?", (bay_gio,))
            con.execute("INSERT INTO phien (bam_ma, tai_khoan_id, het_han) VALUES (?, ?, ?)",
                        (bam_ma, tai_khoan_id, het_han))

    def doc_phien(self, bam_ma: str, bay_gio: int) -> dict | None:
        rows = self._find("SELECT p.tai_khoan_id, t.ten, t.email FROM phien p LEFT JOIN tai_khoan t "
                          "ON t.id = p.tai_khoan_id WHERE p.bam_ma = ? AND p.het_han > ?", (bam_ma, bay_gio))
        if not rows:
            return None
        r, thu = rows[0], rows[0]["tai_khoan_id"] is None
        return {**r, "ten": r["ten"] or "", "dung_thu": thu, "rm_id": "RM-GIA-LAP" if thu else ma_rm(r["tai_khoan_id"])}

    def xoa_phien(self, bam_ma: str) -> None:
        with self._con() as con:
            con.execute("DELETE FROM phien WHERE bam_ma = ?", (bam_ma,))

    def xoa_phien_khac(self, tai_khoan_id: int, bam_ma: str) -> None:
        with self._con() as con:
            con.execute("DELETE FROM phien WHERE tai_khoan_id = ? AND bam_ma <> ?", (tai_khoan_id, bam_ma))

    # --- đồng ý ---

    def ghi_dong_y(self, sme_id: str, dung_du_lieu: bool, tra_cuu_cic: bool, rm_id: str, luc: str,
                   chia_se: bool = False) -> dict:
        with self._con() as con:
            cur = con.execute(
                "INSERT INTO dong_y (sme_id, dung_du_lieu, tra_cuu_cic, rm_id, luc, chia_se) VALUES (?, ?, ?, ?, ?, ?)",
                (sme_id, int(bool(dung_du_lieu)), int(bool(tra_cuu_cic)), rm_id, luc, int(bool(chia_se))),
            )
            row_id = cur.lastrowid
        return self._dong_y(row_id)

    def _dong_y(self, row_id: int) -> dict:
        return _dong_y_dict(self._find("SELECT * FROM dong_y WHERE id = ?", (row_id,))[0])

    def dong_y_cuoi(self, sme_id: str) -> dict | None:
        rows = self._find("SELECT * FROM dong_y WHERE sme_id = ? ORDER BY id DESC LIMIT 1", (sme_id,))
        return _dong_y_dict(rows[0]) if rows else None

    def da_dong_y(self, sme_id: str) -> bool:
        """Chỉ lần ghi nhận mới nhất được tính; phải bật cả hai ô mới mở kế hoạch."""
        row = self.dong_y_cuoi(sme_id)
        return bool(row and row["dung_du_lieu"] and row["tra_cuu_cic"])

    def ghi_xac_nhan_han(self, sme_id: str, ma_hoa_don: str, han: str, rm_id: str, luc: str) -> None:
        """Khách xác nhận hạn trả của một hóa đơn (F13). Lưu kèm ngày, để hạn đổi thì lần xác nhận cũ hết hiệu lực."""
        with self._con() as con:
            con.execute("INSERT INTO xac_nhan_han (sme_id, ma_hoa_don, han, rm_id, luc) VALUES (?, ?, ?, ?, ?)",
                        (sme_id, ma_hoa_don, han, rm_id, luc))

    def doc_xac_nhan_han(self, sme_id: str) -> dict[str, str]:
        """``{mã hóa đơn: ngày hạn khách xác nhận lần cuối}``."""
        return {r["ma_hoa_don"]: r["han"] for r in
                self._find("SELECT ma_hoa_don, han FROM xac_nhan_han WHERE sme_id = ? ORDER BY id", (sme_id,))}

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

    def loi_hua_da_xac_nhan(self) -> list[dict]:
        """Mọi kết quả đàm phán RM đã xác nhận, của mọi hồ sơ (F12)."""
        return [_loi_hua_dict(r) for r in
                self._find("SELECT * FROM loi_hua WHERE trang_thai = 'da_xac_nhan' ORDER BY id DESC", ())]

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


def ma_rm(tai_khoan_id: int) -> str:
    return f"RM-{tai_khoan_id:04d}"


def _dong_y_dict(row: dict) -> dict:
    for k in ("dung_du_lieu", "tra_cuu_cic", "chia_se"):
        row[k] = bool(row[k])
    return row


def _ban_duyet_dict(row: dict) -> dict:
    row["dau_vao"] = json.loads(row["dau_vao"])
    return row


def _loi_hua_dict(row: dict) -> dict:
    row["dieu_kien"] = json.loads(row["dieu_kien"])
    row["trich_nguyen_van"] = json.loads(row["trich_nguyen_van"])
    return row
