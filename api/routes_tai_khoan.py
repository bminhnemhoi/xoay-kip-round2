"""Tài khoản RM và phiên đăng nhập (contracts/api.md, mục Tài khoản).

Mật khẩu chỉ lưu bản băm scrypt. Trình duyệt giữ một mã phiên ngẫu nhiên trong cookie HttpOnly,
máy chủ chỉ lưu mã đã băm, nên lộ file ``app.db`` cũng không dùng lại được phiên.

``XOAYKIP_DANG_NHAP=tat``: bỏ cửa đăng nhập, mọi việc ghi tên RM giả lập (bài kiểm, quay video).
``XOAYKIP_MA_MOI=...``: phải có mã này mới tạo được tài khoản, và tắt lối dùng thử. Dùng khi đặt web lên mạng.
"""
from __future__ import annotations

import hashlib
import hmac
import os
import re
import secrets
import sqlite3
import time
import unicodedata
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, FastAPI, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from .errors import ApiError
from .routes_plan import nap_san
from .store import get_store

RM_GIA_LAP = "RM-GIA-LAP"
COOKIE = "xk_phien"
MOT_CA, MOT_THANG = 12 * 3600, 30 * 24 * 3600
SAI_TOI_DA, CHO_GIAY = 5, 60
EMAIL = re.compile(r"[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+")
# Chỉ các đường này mở được khi chưa đăng nhập. Đường API mới mặc định bị chặn.
MO = re.compile(r"/api/(?:suc-khoe|docs|openapi\.json|tai-khoan/(?:toi|dang-ky|dang-nhap|dung-thu|dang-xuat))/?")

router = APIRouter(prefix="/tai-khoan")
_sai: dict[tuple[str, str], list[float]] = {}


def bat_dang_nhap() -> bool:
    return os.environ.get("XOAYKIP_DANG_NHAP", "").strip().lower() not in ("tat", "0", "off")


def _ma_moi() -> str:
    return os.environ.get("XOAYKIP_MA_MOI", "").strip()


def bam_mat_khau(mat_khau: str, muoi: bytes | None = None) -> str:
    muoi = muoi or secrets.token_bytes(16)
    chu = unicodedata.normalize("NFC", mat_khau).encode()
    return f"{muoi.hex()}${hashlib.scrypt(chu, salt=muoi, n=2**14, r=8, p=1).hex()}"


def dung_mat_khau(mat_khau: str, bam: str) -> bool:
    return hmac.compare_digest(bam_mat_khau(mat_khau, bytes.fromhex(bam.split("$")[0])), bam)


_BAM_GIA = bam_mat_khau("khong-co-tai-khoan-nay")  # email lạ vẫn mất cùng thời gian như email thật


def _bam_ma(ma: str) -> str:
    return hashlib.sha256(ma.encode()).hexdigest()


def phien_cua(request: Request) -> dict | None:
    """Phiên của lời gọi này: ``{ten, email, rm_id, dung_thu}``, hoặc None khi chưa vào."""
    if not bat_dang_nhap():
        return {"ten": "", "email": None, "rm_id": RM_GIA_LAP, "dung_thu": True}
    ma = request.cookies.get(COOKIE)
    p = get_store().doc_phien(_bam_ma(ma), int(time.time())) if ma else None
    return None if p and p["dung_thu"] and _ma_moi() else p


def add_login_guard(target: FastAPI) -> None:
    @target.middleware("http")
    async def _chan_chua_dang_nhap(request: Request, call_next):
        path = request.url.path
        if not path.startswith("/api/"):
            return await call_next(request)
        request.state.phien = phien_cua(request)
        if request.state.phien is None and not MO.fullmatch(path):
            return JSONResponse({"ma": "chua_dang_nhap", "thong_bao": "Đăng nhập để tiếp tục."}, 401)
        return await call_next(request)


async def rm_dang_lam(request: Request) -> str:
    """Mã RM ghi vào nhật ký và bản duyệt."""
    p = getattr(request.state, "phien", None)
    return p["rm_id"] if p else RM_GIA_LAP


class VaoBody(BaseModel):
    email: str = Field(max_length=200)
    mat_khau: str = Field(max_length=200)
    giu: bool = False


class DangKyBody(VaoBody):
    ten: str = Field(max_length=200)
    ma_moi: str = Field(default="", max_length=200)


class DoiTenBody(BaseModel):
    ten: str = Field(max_length=200)


class DoiMatKhauBody(BaseModel):
    mat_khau_cu: str = Field(max_length=200)
    mat_khau_moi: str = Field(max_length=200)


def _sai_o(truong: str, thong_bao: str) -> ApiError:
    return ApiError(422, "du_lieu_sai", thong_bao, truong=[truong])


def _ten(ten: str) -> str:
    ten = " ".join("".join(c for c in unicodedata.normalize("NFC", ten) if c.isprintable()).split())
    if not 2 <= len(ten) <= 40:
        raise _sai_o("ten", "Tên từ 2 đến 40 ký tự.")
    return ten


def _mat_khau_moi(mat_khau: str, truong: str = "mat_khau") -> str:
    if not 8 <= len(mat_khau) <= 128:
        raise _sai_o(truong, "Mật khẩu từ 8 đến 128 ký tự.")
    return mat_khau


def _https(request: Request) -> bool:
    return (request.headers.get("x-forwarded-proto") or request.url.scheme).split(",")[0].strip() == "https"


def _mo_phien(request: Request, response: Response, tai_khoan: dict | None, giu: bool) -> dict:
    st, ma, bay_gio = get_store(), secrets.token_urlsafe(32), int(time.time())
    han = MOT_THANG if giu else MOT_CA
    if cu := request.cookies.get(COOKIE):
        st.xoa_phien(_bam_ma(cu))
    st.tao_phien(_bam_ma(ma), tai_khoan["id"] if tai_khoan else None, bay_gio, bay_gio + han)
    # Không "giữ đăng nhập" thì cookie mất khi đóng trình duyệt; máy chủ vẫn chặn sau một ca.
    response.set_cookie(COOKIE, ma, max_age=han if giu else None, path="/api", httponly=True, samesite="lax",
                        secure=_https(request))
    return _hien(st.doc_phien(_bam_ma(ma), bay_gio))


def _hien(p: dict | None) -> dict:
    ma_moi = bool(_ma_moi())
    return {"tai_khoan": p and {k: p[k] for k in ("ten", "email", "rm_id", "dung_thu")},
            "can_ma_moi": ma_moi, "cho_dung_thu": not ma_moi}


def _ca_nhan(request: Request) -> dict:
    p = request.state.phien
    if p["dung_thu"]:
        raise ApiError(403, "dang_dung_thu", "Bản dùng thử không có tài khoản. Tạo tài khoản để đổi thông tin.")
    return p


@router.get("/toi")
def toi(request: Request, sau: BackgroundTasks):
    """Ai đang dùng. Chưa vào thì ``tai_khoan`` là null, vẫn trả 200. Trả lời xong thì dựng sẵn danh sách việc."""
    sau.add_task(nap_san)
    return _hien(request.state.phien)


@router.post("/dang-ky", status_code=201)
def dang_ky(body: DangKyBody, request: Request, response: Response):
    ten, email = _ten(body.ten), body.email.strip().lower()
    if len(email) > 120 or not EMAIL.fullmatch(email):
        raise _sai_o("email", "Email chưa đúng dạng, ví dụ ten@nganhang.vn.")
    _mat_khau_moi(body.mat_khau)
    if (can := _ma_moi()) and not hmac.compare_digest(body.ma_moi.strip().encode(), can.encode()):
        raise ApiError(403, "sai_ma_moi", "Mã mời chưa đúng.", truong=["ma_moi"])
    try:
        tk = get_store().tao_tai_khoan(email, ten, bam_mat_khau(body.mat_khau), _luc())
    except sqlite3.IntegrityError as e:
        raise ApiError(409, "email_da_co", "Email này đã có tài khoản.", truong=["email"]) from e
    return _mo_phien(request, response, tk, body.giu)


@router.post("/dang-nhap")
def dang_nhap(body: VaoBody, request: Request, response: Response):
    email, bay_gio = body.email.strip().lower(), time.monotonic()
    khoa = (request.client.host if request.client else "", email)
    lan = [t for t in _sai.get(khoa, ()) if bay_gio - t < CHO_GIAY]
    if len(lan) >= SAI_TOI_DA:
        raise ApiError(429, "sai_nhieu_lan", f"Sai {SAI_TOI_DA} lần. Đợi {CHO_GIAY} giây rồi thử lại.")
    tk = get_store().tai_khoan_theo_email(email)
    if not dung_mat_khau(body.mat_khau, tk["bam"] if tk else _BAM_GIA) or tk is None:
        if len(_sai) > 5000:  # giữ bộ nhớ có hạn
            _sai.clear()
        _sai[khoa] = [*lan, bay_gio]
        raise ApiError(401, "sai_dang_nhap", "Email hoặc mật khẩu chưa đúng.")
    _sai.pop(khoa, None)
    return _mo_phien(request, response, tk, body.giu)


@router.post("/dung-thu")
def dung_thu(request: Request, response: Response):
    if _ma_moi():
        raise ApiError(403, "tat_dung_thu", "Máy chủ này không mở dùng thử.")
    return _mo_phien(request, response, None, False)


@router.post("/dang-xuat")
def dang_xuat(request: Request, response: Response):
    if ma := request.cookies.get(COOKIE):
        get_store().xoa_phien(_bam_ma(ma))
    response.delete_cookie(COOKIE, path="/api")
    return _hien(None)


@router.post("/doi-ten")
def doi_ten(body: DoiTenBody, request: Request):
    p = _ca_nhan(request)
    get_store().doi_tai_khoan(p["tai_khoan_id"], ten=_ten(body.ten))
    return _hien(phien_cua(request))


@router.post("/doi-mat-khau")
def doi_mat_khau(body: DoiMatKhauBody, request: Request):
    """Đổi xong thì mọi máy khác đang giữ phiên của tài khoản này phải đăng nhập lại."""
    p, st = _ca_nhan(request), get_store()
    if not dung_mat_khau(body.mat_khau_cu, st.tai_khoan_theo_email(p["email"])["bam"]):
        raise _sai_o("mat_khau_cu", "Mật khẩu hiện tại chưa đúng.")
    bam = bam_mat_khau(_mat_khau_moi(body.mat_khau_moi, "mat_khau_moi"))
    with st.giao_dich():
        st.doi_tai_khoan(p["tai_khoan_id"], bam=bam)
        st.xoa_phien_khac(p["tai_khoan_id"], _bam_ma(request.cookies[COOKIE]))
    return _hien(p)


def _luc() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")
