"""Một chỗ duy nhất gọi hai phần còn chờ Luân: kế hoạch (T008) và bản cho khách (T023).

Hiện cả hai chưa có. Khi chưa có thì trả 503 đúng dạng lỗi, tuyệt đối không cho qua và
không tự bịa nội dung. Khi Luân xong, chỉ nối vào đây, không sửa chỗ khác:

- ``lay_ke_hoach(sme_id, giay, tinh_huong) -> KeHoach``
  nhận mã hồ sơ, ``giay`` là dict ``{ma_giay: so_ngay}`` RM nhập (ví dụ ``{"bctc": 5}``),
  ``tinh_huong`` là tên tình huống (ví dụ ``"tre_1_tuan"``) hoặc ``None``.
  Trả ``KeHoach(data=<dict kế hoạch theo contracts/api.md, có "plan_hash">, ledger=<Ledger>)``.
  Thiếu ``plan_hash`` thì bị coi là chưa sẵn sàng (503), không cho qua.

- ``lay_ban_cho_khach(sme_id, ke_hoach) -> dict``
  nhận mã hồ sơ và ``KeHoach`` vừa dựng; trả nội dung bản cho khách (dict JSON được) đã
  qua ``xoaykip_core.guard``. ``routes_review`` vẫn kiểm lại chốt chặn trên mọi chuỗi trả về.

Trong test thì thay hai hàm này bằng hàm giả (monkeypatch ``api.sources.lay_ke_hoach`` và
``api.sources.lay_ban_cho_khach``).
"""
from __future__ import annotations

from dataclasses import dataclass

from xoaykip_core.ledger import Ledger

from .errors import ApiError


@dataclass(frozen=True)
class KeHoach:
    """Kế hoạch đã tính cho một hồ sơ: dữ liệu JSON kèm sổ phép tính để chốt chặn kiểm số."""

    data: dict
    ledger: Ledger | None = None


def lay_ke_hoach(sme_id: str, giay: dict[str, int], tinh_huong: str | None) -> KeHoach:
    raise ApiError(503, "chua_co_ke_hoach", "Phần kế hoạch chưa được nối vào hệ thống.")


def lay_ban_cho_khach(sme_id: str, ke_hoach: KeHoach) -> dict:
    raise ApiError(503, "chua_co_ban_cho_khach", "Phần bản cho khách chưa được nối vào hệ thống.")


def plan_hash_cua(ke_hoach: KeHoach) -> str:
    """Mã phiên bản kế hoạch. Không có mã thì không đối chiếu được, trả 503 chứ không cho qua."""
    data = ke_hoach.data if isinstance(ke_hoach, KeHoach) else None
    ma = data.get("plan_hash") if isinstance(data, dict) else None
    if not isinstance(ma, str) or not ma.strip():
        raise ApiError(503, "chua_co_ke_hoach", "Kế hoạch chưa có plan_hash nên chưa đối chiếu được.")
    return ma
