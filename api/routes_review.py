"""Endpoint 2, 8, 9, 10 (contracts/api.md): đồng ý, duyệt, bản cho khách, nhật ký.

Mọi handler đều ``async def`` (research R5). Chặn chưa đồng ý (403 chua_dong_y) nằm ở
``api/main.py`` nên áp cho mọi router hồ sơ; ở đây chỉ kiểm thêm mã hồ sơ.
"""
from __future__ import annotations

import datetime as dt
from typing import Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel, ConfigDict, Field

from xoaykip_core import guard
from xoaykip_core.ledger import Ledger

from . import sources
from .deps import require_case
from .errors import ApiError
from .store import get_store

router = APIRouter()

# Chưa có đăng nhập thật: một RM giả lập duy nhất, ghi rõ là giả lập (mã RM giả lập).
RM_GIA_LAP = "RM-GIA-LAP"


def _luc() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


class DongYBody(BaseModel):
    model_config = ConfigDict(strict=True)
    dung_du_lieu: bool
    tra_cuu_cic: bool


class DuyetBody(BaseModel):
    model_config = ConfigDict(strict=True)
    plan_hash: str = Field(min_length=1)
    quyet_dinh: Literal["duyet", "tra_lai"]
    ghi_chu: str = ""


def _parse_giay(values: list[str] | None) -> dict[str, int]:
    """``giay=bctc:5`` (lặp lại hoặc cách nhau bằng dấu phẩy) -> {"bctc": 5}."""
    out: dict[str, int] = {}
    for raw in values or []:
        for item in raw.split(","):
            item = item.strip()
            if not item:
                continue
            ma, sep, so = item.partition(":")
            ma, so = ma.strip(), so.strip()
            if not sep or not ma or not so.isdigit():
                raise ApiError(422, "du_lieu_sai", "Tham số giay phải có dạng ma_giay:so_ngay, ví dụ bctc:5.",
                               truong=["giay"])
            out[ma] = int(so)
    return out


def _ke_hoach(sme_id: str, giay: dict[str, int], tinh_huong: str | None) -> tuple[sources.KeHoach, str]:
    kh = sources.lay_ke_hoach(sme_id, giay, tinh_huong or None)
    return kh, sources.plan_hash_cua(kh)


def _kiem_chu(text: str, ledger: Ledger | None, sme_id: str) -> list[str]:
    """Chạy chốt chặn ``guard`` trên văn bản tự do: cụm cấm và số phải có nguồn trong sổ."""
    if not text.strip():
        return []
    return guard.check_text(text, ledger or Ledger(sme_id)).violations


def _quet_guard(obj, ledger: Ledger | None, sme_id: str) -> list[str]:
    """Kiểm mọi chuỗi trong nội dung trả về khách; không chuỗi nào được lọt chốt chặn."""
    if isinstance(obj, str):
        return _kiem_chu(obj, ledger, sme_id)
    if isinstance(obj, dict):
        return [v for x in obj.values() for v in _quet_guard(x, ledger, sme_id)]
    if isinstance(obj, (list, tuple)):
        return [v for x in obj for v in _quet_guard(x, ledger, sme_id)]
    return []


@router.post("/ho-so/{sme_id}/dong-y")
async def ghi_nhan_dong_y(sme_id: str, body: DongYBody):
    """Endpoint 2: ghi nhận khách đồng ý (giả lập). Phải bật cả hai ô mới mở kế hoạch."""
    await require_case(sme_id)
    st, luc = get_store(), _luc()
    mo_ke_hoach = bool(body.dung_du_lieu and body.tra_cuu_cic)
    with st.giao_dich():
        row = st.ghi_dong_y(sme_id, body.dung_du_lieu, body.tra_cuu_cic, RM_GIA_LAP, luc)
        st.them_nhat_ky(sme_id, "dong_y", {
            "dung_du_lieu": body.dung_du_lieu,
            "tra_cuu_cic": body.tra_cuu_cic,
            "mo_ke_hoach": mo_ke_hoach,
            "gia_lap": True,
        }, RM_GIA_LAP, luc)
    return {**row, "mo_ke_hoach": mo_ke_hoach, "gia_lap": True}


@router.post("/ho-so/{sme_id}/duyet")
async def duyet(sme_id: str, body: DuyetBody,
                giay: list[str] | None = Query(default=None),
                tinh_huong: str | None = Query(default=None)):
    """Endpoint 8: RM duyệt hoặc trả lại đúng phiên bản kế hoạch hiện tại.

    Hợp đồng chưa nói cách truyền số ngày giấy và tình huống đang xem, nên nhận cùng tham số
    ``giay``, ``tinh_huong`` như endpoint 3 để dựng lại đúng ``plan_hash`` hiện tại.
    """
    await require_case(sme_id)
    kh, hien_tai = _ke_hoach(sme_id, _parse_giay(giay), tinh_huong)
    if body.plan_hash != hien_tai:
        raise ApiError(409, "ke_hoach_da_doi",
                       "Kế hoạch đã thay đổi so với bản RM đang xem. Tải lại kế hoạch rồi duyệt lại.")
    vi_pham = _kiem_chu(body.ghi_chu, kh.ledger, sme_id)
    if vi_pham:
        raise ApiError(422, "cau_chu_khong_an_toan",
                       "Ghi chú có câu chưa an toàn, cần sửa lại trước khi lưu.", vi_pham=vi_pham)
    st, luc = get_store(), _luc()
    with st.giao_dich():
        row = st.ghi_ban_duyet(sme_id, hien_tai, body.quyet_dinh, body.ghi_chu, RM_GIA_LAP, luc)
        # Nhật ký không chép nguyên văn ghi chú, chỉ ghi có ghi chú hay không.
        st.them_nhat_ky(sme_id, body.quyet_dinh,
                        {"plan_hash": hien_tai, "co_ghi_chu": bool(body.ghi_chu.strip())}, RM_GIA_LAP, luc)
    return row


@router.get("/ho-so/{sme_id}/ban-cho-khach")
async def ban_cho_khach(sme_id: str,
                        giay: list[str] | None = Query(default=None),
                        tinh_huong: str | None = Query(default=None)):
    """Endpoint 9: bản tóm tắt cho khách. Chỉ mở khi đã duyệt đúng kế hoạch hiện tại."""
    await require_case(sme_id)
    st = get_store()
    quyet = st.ban_duyet_cuoi(sme_id)
    if quyet is None:
        raise ApiError(403, "chua_duyet", "Kế hoạch chưa được RM duyệt.")
    if quyet["quyet_dinh"] != "duyet":
        raise ApiError(403, "chua_duyet", "Kế hoạch đã bị trả lại, chưa được duyệt.")
    kh, hien_tai = _ke_hoach(sme_id, _parse_giay(giay), tinh_huong)
    if quyet["plan_hash"] != hien_tai:
        raise ApiError(403, "chua_duyet",
                       "Kế hoạch đã thay đổi sau lần duyệt gần nhất. Cần duyệt lại trước khi mở bản cho khách.")
    noi_dung = sources.lay_ban_cho_khach(sme_id, kh)
    vi_pham = _quet_guard(noi_dung, kh.ledger, sme_id)
    if vi_pham:
        raise ApiError(422, "cau_chu_khong_an_toan",
                       "Bản cho khách chưa qua được chốt chặn nên không được mở.", vi_pham=vi_pham)
    st.them_nhat_ky(sme_id, "mo_ban_cho_khach", {"plan_hash": hien_tai}, RM_GIA_LAP, _luc())
    return noi_dung


@router.get("/ho-so/{sme_id}/nhat-ky")
async def nhat_ky(sme_id: str):
    """Endpoint 10: danh sách hành động của hồ sơ, theo thứ tự thời gian."""
    await require_case(sme_id)
    return get_store().doc_nhat_ky(sme_id)
