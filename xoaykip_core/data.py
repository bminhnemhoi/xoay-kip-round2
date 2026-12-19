"""Đọc gói dữ liệu Topic 1 của BTC, chỉ đọc.

Dataset là tài liệu nội bộ đội (Booklet Vòng 2, mục 7.2): KHÔNG commit vào repo.
Đặt thư mục giải nén vào ``data/dataset_vong2/`` (đã nằm trong .gitignore) hoặc
trỏ biến môi trường ``H4B_DATASET`` tới đó.
"""
from __future__ import annotations

import os
import sqlite3
from dataclasses import dataclass
from functools import cached_property
from pathlib import Path

DEFAULT_DIR = Path(__file__).resolve().parent.parent / "data" / "dataset_vong2"


def dataset_dir() -> Path:
    path = Path(os.environ.get("H4B_DATASET", DEFAULT_DIR))
    if not (path / "data" / "working_capital.sqlite").exists():
        raise FileNotFoundError(
            f"Không thấy dataset ở {path}. Giải nén gói dataset vào data/dataset_vong2/ "
            "hoặc đặt biến môi trường H4B_DATASET."
        )
    return path


@dataclass
class Week:
    tuan: int
    ngay_bat_dau: str
    ngay_ket_thuc: str
    thu: int
    chi: int
    so_du_cuoi_dataset: int


class Dataset:
    """Một kết nối chỉ đọc tới working_capital.sqlite, có bộ nhớ đệm theo bảng."""

    def __init__(self, path: Path | None = None):
        self.path = path or dataset_dir()
        db = self.path / "data" / "working_capital.sqlite"
        # Chỉ đọc (mode=ro), nên dùng chung được giữa các luồng: TestClient của FastAPI chạy mỗi request ở một luồng.
        self.con = sqlite3.connect(f"file:{db.as_posix()}?mode=ro", uri=True, check_same_thread=False)
        self.con.row_factory = sqlite3.Row

    def _rows(self, sql: str, args: tuple = ()) -> list[dict]:
        return [dict(r) for r in self.con.execute(sql, args)]

    @cached_property
    def cases(self) -> dict[str, dict]:
        return {r["sme_id"]: r for r in self._rows("select * from working_capital_cases")}

    @cached_property
    def products(self) -> dict[str, dict]:
        return {r["ma_san_pham"]: r for r in self._rows("select * from financing_products")}

    @cached_property
    def _weeks(self) -> dict[str, list[Week]]:
        out: dict[str, list[Week]] = {}
        for r in self._rows("select * from weekly_cashflow_forecast"):
            out.setdefault(r["sme_id"], []).append(Week(
                tuan=int(r["tuan"]),
                ngay_bat_dau=r["ngay_bat_dau"],
                ngay_ket_thuc=r["ngay_ket_thuc"],
                thu=to_int(r["thu_ky_vong_vnd"]),
                chi=to_int(r["chi_ky_vong_vnd"]),
                so_du_cuoi_dataset=to_int(r["so_du_cuoi_vnd"]),
            ))
        for weeks in out.values():
            weeks.sort(key=lambda w: w.tuan)
        return out

    def _group(self, sql: str) -> dict[str, list[dict]]:
        out: dict[str, list[dict]] = {}
        for r in self._rows(sql):
            out.setdefault(r["sme_id"], []).append(r)
        return out

    @cached_property
    def _open_payables(self) -> dict[str, list[dict]]:
        return self._group("select * from accounts_payable where cast(con_lai_vnd as integer) > 0")

    @cached_property
    def _open_receivables(self) -> dict[str, list[dict]]:
        return self._group("select * from accounts_receivable where cast(con_lai_vnd as integer) > 0")

    @cached_property
    def _financed_orders(self) -> dict[str, list[dict]]:
        return self._group("select * from sales_orders where la_nguon_tai_tro_don_hang = '1'")

    @cached_property
    def _missing_docs(self) -> dict[str, list[dict]]:
        return self._group("select * from credit_file_items where trang_thai = 'thieu'")

    @cached_property
    def _suppliers(self) -> dict[str, list[dict]]:
        return self._group("select * from suppliers")

    @cached_property
    def _customers(self) -> dict[str, list[dict]]:
        return self._group("select * from customers")

    @cached_property
    def _bank_accounts(self) -> dict[str, list[dict]]:
        return self._group("select * from bank_accounts")

    @cached_property
    def _credit_file(self) -> dict[str, list[dict]]:
        return self._group("select * from credit_file_items")

    @cached_property
    def _recurring(self) -> dict[str, list[dict]]:
        return self._group("select * from recurring_expenses")

    @cached_property
    def _statement_inflow_12m(self) -> dict[str, int]:
        out: dict[str, int] = {}
        for r in self._rows("select sme_id, so_tien_vnd from bank_transactions where huong = 'ghi_co' "
                            "and loai = 'thu_khach_hang'"):
            out[r["sme_id"]] = out.get(r["sme_id"], 0) + to_int(r["so_tien_vnd"])
        return out

    @cached_property
    def _ebitda_12m(self) -> dict[str, int]:
        out: dict[str, int] = {}
        for r in self._rows("select sme_id, ebitda_vnd from monthly_financials"):
            out[r["sme_id"]] = out.get(r["sme_id"], 0) + to_int(r["ebitda_vnd"])
        return out

    @cached_property
    def _interest_12m(self) -> dict[str, int]:
        out: dict[str, int] = {}
        for r in self._rows("select sme_id, so_tien_vnd from bank_transactions where loai = 'chi_lai_vay'"):
            out[r["sme_id"]] = out.get(r["sme_id"], 0) + to_int(r["so_tien_vnd"])
        return out

    def case(self, sme_id: str) -> dict:
        try:
            return self.cases[sme_id]
        except KeyError:
            raise KeyError(f"Không có hồ sơ {sme_id}") from None

    def open_payables(self, sme_id: str) -> list[dict]:
        """Hóa đơn nhà cung cấp còn nợ (chưa đến hạn hoặc quá hạn)."""
        return self._open_payables.get(sme_id, [])

    def open_receivables(self, sme_id: str) -> list[dict]:
        return self._open_receivables.get(sme_id, [])

    def financed_orders(self, sme_id: str) -> list[dict]:
        """Đơn hàng được đánh dấu là nguồn của tài trợ đơn hàng."""
        return self._financed_orders.get(sme_id, [])

    def missing_docs(self, sme_id: str) -> list[dict]:
        """Giấy tờ hồ sơ vay còn thiếu (credit_file_items.trang_thai = 'thieu')."""
        return self._missing_docs.get(sme_id, [])

    def suppliers(self, sme_id: str) -> list[dict]:
        return self._suppliers.get(sme_id, [])

    def customers(self, sme_id: str) -> list[dict]:
        return self._customers.get(sme_id, [])

    def bank_accounts(self, sme_id: str) -> list[dict]:
        return self._bank_accounts.get(sme_id, [])

    def credit_file(self, sme_id: str) -> list[dict]:
        """Toàn bộ checklist giấy tờ của hồ sơ (``co_san`` và ``thieu``), theo thứ tự trong dataset."""
        return self._credit_file.get(sme_id, [])

    def recurring(self, sme_id: str) -> list[dict]:
        """Chi định kỳ (lương, mặt bằng, điện nước, vận hành, lãi vay); đều theo tháng."""
        return self._recurring.get(sme_id, [])

    def statement_inflow_12m(self, sme_id: str) -> int:
        """Tiền khách trả vào tài khoản 12 tháng qua (bank_transactions, ghi có, loai = thu_khach_hang)."""
        return self._statement_inflow_12m.get(sme_id, 0)

    def ebitda_12m(self, sme_id: str) -> int:
        """Tổng EBITDA 12 tháng 12/2025–11/2026 (monthly_financials)."""
        return self._ebitda_12m.get(sme_id, 0)

    def interest_12m(self, sme_id: str) -> int:
        """Tổng lãi vay đã trả 12 tháng 12/2025–11/2026 (bank_transactions, loai = chi_lai_vay)."""
        return self._interest_12m.get(sme_id, 0)

    def weeks(self, sme_id: str) -> list[Week]:
        return self._weeks[sme_id]


def to_int(x) -> int:
    """Số tiền VND trong dataset lưu dạng chuỗi; rỗng nghĩa là 0."""
    if x is None or x == "":
        return 0
    return int(round(float(x)))


def to_float(x) -> float:
    if x is None or x == "":
        return 0.0
    return float(x)
