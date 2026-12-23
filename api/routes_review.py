"""Endpoint 2, 8, 9, 10 (contracts/api.md): đồng ý, xác nhận hạn trả, duyệt, bản cho khách, nhật ký.

Mọi handler đều ``async def`` (research R5). Chặn chưa đồng ý (403 chua_dong_y) nằm ở
``api/main.py`` nên áp cho mọi router hồ sơ; ở đây chỉ kiểm thêm mã hồ sơ.
"""
from __future__ import annotations

import datetime as dt
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict, Field

from xoaykip_core import guard
from xoaykip_core.ledger import Ledger
from xoaykip_core.negotiation import find_bill

from . import sources
from .deps import get_dataset, require_case
from .errors import ApiError
from .routes_tai_khoan import RM_GIA_LAP, rm_dang_lam  # noqa: F401 (bài kiểm lấy RM_GIA_LAP từ đây)
from .store import get_store

router = APIRouter()

# Mã RM lấy từ phiên đăng nhập. Dùng thử thì ghi ``RM_GIA_LAP``, nhìn nhật ký là biết giả lập.
RM = Annotated[str, Depends(rm_dang_lam)]


def _luc() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


class DongYBody(BaseModel):
    model_config = ConfigDict(strict=True)
    dung_du_lieu: bool
    tra_cuu_cic: bool
    chia_se: bool = False  # F13: cho gửi hồ sơ sang ngân hàng khác. Không bắt buộc, không ảnh hưởng việc mở kế hoạch


class HanBody(BaseModel):
    model_config = ConfigDict(strict=True)
    ma_hoa_don: str = Field(min_length=1)


class DuyetBody(BaseModel):
    model_config = ConfigDict(strict=True)
    plan_hash: str = Field(min_length=1)
    quyet_dinh: Literal["duyet", "tra_lai"]
    ghi_chu: str = ""
    ly_do_chon: str = Field(default="", max_length=300)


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


def _ke_hoach(sme_id: str, giay: dict[str, int], tinh_huong: str | None,
              chon: str | None) -> tuple[sources.KeHoach, str]:
    kh = sources.lay_ke_hoach(sme_id, giay, tinh_huong or None, *([chon] if chon else []))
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
async def ghi_nhan_dong_y(sme_id: str, body: DongYBody, rm: RM):
    """Endpoint 2: ghi nhận khách đồng ý (giả lập). Phải bật cả hai ô mới mở kế hoạch."""
    await require_case(sme_id)
    st, luc = get_store(), _luc()
    mo_ke_hoach = bool(body.dung_du_lieu and body.tra_cuu_cic)
    with st.giao_dich():
        row = st.ghi_dong_y(sme_id, body.dung_du_lieu, body.tra_cuu_cic, rm, luc, body.chia_se)
        st.them_nhat_ky(sme_id, "dong_y", {
            "dung_du_lieu": body.dung_du_lieu,
            "tra_cuu_cic": body.tra_cuu_cic,
            "chia_se": body.chia_se,
            "mo_ke_hoach": mo_ke_hoach,
            "gia_lap": True,
        }, rm, luc)
    return {**row, "mo_ke_hoach": mo_ke_hoach, "gia_lap": True}


@router.get("/ho-so/{sme_id}/xac-nhan")
async def da_xac_nhan(sme_id: str):
    """F13: khách đã cho chia sẻ hồ sơ chưa, và đã xác nhận hạn trả của hóa đơn nào (``{mã: ngày}``)."""
    await require_case(sme_id)
    st = get_store()
    return {"chia_se": bool((st.dong_y_cuoi(sme_id) or {}).get("chia_se")), "han": st.doc_xac_nhan_han(sme_id)}


@router.post("/ho-so/{sme_id}/xac-nhan-han")
async def xac_nhan_han(sme_id: str, body: HanBody, rm: RM):
    """F13: RM ghi nhận khách xác nhận hạn trả. Ngày lấy từ hóa đơn gốc, không nhận ngày do web gửi lên."""
    await require_case(sme_id)
    bill = find_bill(await get_dataset(), sme_id, body.ma_hoa_don)
    if bill is None:
        raise ApiError(404, "khong_thay_ho_so", "Hóa đơn này không nằm trong số còn nợ của hồ sơ.")
    st, luc, han = get_store(), _luc(), bill.due.isoformat()
    with st.giao_dich():
        st.ghi_xac_nhan_han(sme_id, body.ma_hoa_don, han, rm, luc)
        st.them_nhat_ky(sme_id, "xac_nhan_han", {"ma_hoa_don": body.ma_hoa_don, "han": han}, rm, luc)
    return await da_xac_nhan(sme_id)


@router.post("/ho-so/{sme_id}/duyet")
async def duyet(sme_id: str, body: DuyetBody, rm: RM,
                giay: list[str] | None = Query(default=None),
                tinh_huong: str | None = Query(default=None),
                chon: str | None = Query(default=None)):
    """Endpoint 8: RM duyệt hoặc trả lại đúng phiên bản kế hoạch hiện tại.

    Nhận cùng tham số ``giay``, ``tinh_huong``, ``chon`` như endpoint 3 để dựng lại đúng ``plan_hash``
    hiện tại. RM duyệt cách khác đề xuất của máy thì phải có ``ly_do_chon``.
    """
    await require_case(sme_id)
    dau_vao = {"giay": _parse_giay(giay), "tinh_huong": tinh_huong or None, "chon": chon or None}
    kh, hien_tai = _ke_hoach(sme_id, **dau_vao)
    if body.plan_hash != hien_tai:
        raise ApiError(409, "ke_hoach_da_doi",
                       "Kế hoạch đã thay đổi so với bản RM đang xem. Tải lại kế hoạch rồi duyệt lại.")
    khac = bool((kh.data.get("de_xuat") or {}).get("rm_chon_khac"))
    ly_do = body.ly_do_chon.strip() if khac else ""
    if khac and body.quyet_dinh == "duyet" and not ly_do:
        raise ApiError(422, "thieu_ly_do", "Phương án khác đề xuất. Cần ghi lý do trước khi duyệt.",
                       truong=["ly_do_chon"])
    vi_pham = _kiem_chu(body.ghi_chu, kh.ledger, sme_id) + _kiem_chu(ly_do, kh.ledger, sme_id)
    if vi_pham:
        raise ApiError(422, "cau_chu_khong_an_toan",
                       "Ghi chú có câu chưa an toàn, cần sửa lại trước khi lưu.", vi_pham=vi_pham)
    st, luc = get_store(), _luc()
    with st.giao_dich():
        row = st.ghi_ban_duyet(sme_id, hien_tai, body.quyet_dinh, body.ghi_chu, rm, luc,
                               dau_vao, ly_do)
        # Nhật ký không chép nguyên văn ghi chú, chỉ ghi có ghi chú hay không.
        st.them_nhat_ky(sme_id, body.quyet_dinh,
                        {"plan_hash": hien_tai, "co_ghi_chu": bool(body.ghi_chu.strip()),
                         "phuong_an": (kh.data.get("khuyen_nghi") or {}).get("phuong_an"),
                         "khac_de_xuat": khac}, rm, luc)
    return row


@router.post("/ho-so/{sme_id}/da-nhan-ncc")
async def da_nhan_ncc(sme_id: str, rm: RM):
    """RM đánh dấu đã gửi yêu cầu giãn cho nhà cung cấp. Hệ thống không tự gửi tin, chỉ ghi mốc để theo dõi."""
    await require_case(sme_id)
    luc = _luc()
    get_store().them_nhat_ky(sme_id, "da_nhan_ncc", {}, rm, luc)
    return {"sme_id": sme_id, "luc": luc}


@router.get("/ho-so/{sme_id}/ban-cho-khach")
async def ban_cho_khach(sme_id: str, rm: RM,
                        giay: list[str] | None = Query(default=None),
                        tinh_huong: str | None = Query(default=None),
                        chon: str | None = Query(default=None)):
    """Endpoint 9: bản tóm tắt cho khách. Chỉ mở khi đã duyệt đúng kế hoạch hiện tại."""
    await require_case(sme_id)
    st = get_store()
    quyet = st.ban_duyet_cuoi(sme_id)
    if quyet is None:
        raise ApiError(403, "chua_duyet", "Kế hoạch chưa được RM duyệt.")
    if quyet["quyet_dinh"] != "duyet":
        raise ApiError(403, "chua_duyet", "Kế hoạch đã bị trả lại, chưa được duyệt.")
    kh, hien_tai = _ke_hoach(sme_id, _parse_giay(giay), tinh_huong, chon)
    if quyet["plan_hash"] != hien_tai:
        raise ApiError(403, "chua_duyet",
                       "Kế hoạch đã thay đổi sau lần duyệt gần nhất. Cần duyệt lại trước khi mở bản cho khách.")
    noi_dung = sources.lay_ban_cho_khach(sme_id, kh)
    vi_pham = _quet_guard(noi_dung, kh.ledger, sme_id)
    if vi_pham:
        raise ApiError(422, "cau_chu_khong_an_toan",
                       "Bản cho khách chưa qua được chốt chặn nên không được mở.", vi_pham=vi_pham)
    st.them_nhat_ky(sme_id, "mo_ban_cho_khach", {"plan_hash": hien_tai}, rm, _luc())
    return noi_dung


@router.get("/ho-so/{sme_id}/nhat-ky")
async def nhat_ky(sme_id: str):
    """Endpoint 10: danh sách hành động của hồ sơ, theo thứ tự thời gian."""
    await require_case(sme_id)
    return get_store().doc_nhat_ky(sme_id)
