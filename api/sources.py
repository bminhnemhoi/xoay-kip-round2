"""Một chỗ duy nhất gọi hai phần của Luân: kế hoạch (T008) và bản cho khách (T023), nối ở ``routes_plan``.

Thiếu ``plan_hash`` thì vẫn trả 503 đúng dạng lỗi, không cho qua, không tự bịa nội dung:

- ``lay_ke_hoach(sme_id, giay, tinh_huong, chon=None) -> KeHoach``
  nhận mã hồ sơ, ``giay`` là dict ``{ma_giay: so_ngay}`` RM nhập (ví dụ ``{"bctc": 5}``),
  ``tinh_huong`` là tên tình huống (ví dụ ``"tre_1_tuan"``) hoặc ``None``,
  ``chon`` là mã cách RM chọn thay cho đề xuất của máy, hoặc ``None``.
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


def lay_ke_hoach(sme_id: str, giay: dict[str, int], tinh_huong: str | None, chon: str | None = None) -> KeHoach:
    """T008 (Luân): kế hoạch của lõi, gồm lời hứa đã xác nhận trong ``app.db`` và ``mo_phong_gian``."""
    from .routes_plan import dung_ke_hoach, ke_hoach_json

    plan = dung_ke_hoach(sme_id, giay, tinh_huong, chon)
    return KeHoach(data=ke_hoach_json(plan), ledger=plan.ledger)


def lay_ban_cho_khach(sme_id: str, ke_hoach: KeHoach) -> dict:
    """T023 (Luân): bản cho khách từ ``xoaykip_core.customer_summary``; không qua chốt chặn thì 422."""
    from .routes_plan import ban_cho_khach

    return ban_cho_khach(sme_id, ke_hoach)


def plan_hash_cua(ke_hoach: KeHoach) -> str:
    """Mã phiên bản kế hoạch. Không có mã thì không đối chiếu được, trả 503 chứ không cho qua."""
    data = ke_hoach.data if isinstance(ke_hoach, KeHoach) else None
    ma = data.get("plan_hash") if isinstance(data, dict) else None
    if not isinstance(ma, str) or not ma.strip():
        raise ApiError(503, "chua_co_ke_hoach", "Kế hoạch chưa có plan_hash nên chưa đối chiếu được.")
    return ma
