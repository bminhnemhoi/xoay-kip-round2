"""Dataset dùng chung cho mọi endpoint.

Kết nối SQLite của lõi chỉ dùng được trên luồng đã mở nó. Vì vậy mọi endpoint gọi lõi
phải là ``async def`` (chạy trên một luồng), không dùng ``def`` thường.
"""
from __future__ import annotations

import sqlite3

from xoaykip_core.data import Dataset

from .errors import ApiError

_ds: Dataset | None = None


def reset_dataset() -> None:
    """Bỏ dataset đang giữ để lần gọi sau mở lại (dùng khi kiểm thử)."""
    global _ds
    _ds = None


async def get_dataset() -> Dataset:
    global _ds
    if _ds is None:
        try:
            _ds = Dataset()
        except (FileNotFoundError, sqlite3.Error) as e:
            raise ApiError(503, "thieu_dataset", "Chưa thấy dataset. Đặt biến H4B_DATASET rồi chạy lại.") from e
    return _ds


async def require_case(sme_id: str) -> str:
    if sme_id not in (await get_dataset()).cases:
        raise ApiError(404, "khong_thay_ho_so", f"Không có hồ sơ {sme_id}. Kiểm tra lại mã.")
    return sme_id
