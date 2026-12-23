"""T032: endpoint 5, 6, 7 (contracts/api.md): đọc tin, RM nhập tay, xác nhận hoặc bỏ lời hứa.

Bộ đọc chỉ đọc, ``intake.read_reply`` kiểm lại, lõi tính lời khuyên. Kết quả chỉ được lưu ở trạng thái chờ:
chỉ lời hứa RM **xác nhận** mới vào kế hoạch (``routes_plan`` đọc lại từ ``app.db``). Tin nhắn gốc không được
lưu; đoạn trích và điều kiện lưu, trả ra đều đã thay tên bằng mã (T014). Chặn chưa đồng ý nằm ở ``main.py``.
"""
from __future__ import annotations

import asyncio
import math
import os
import statistics
from typing import Annotated, Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from xoaykip_ai import followup, reader
from xoaykip_core import guard, intake
from xoaykip_core.data import Dataset
from xoaykip_core.ledger import Ledger
from xoaykip_core.negotiation import Bill, OfferAdvice, advise, find_bill

from .deps import get_dataset, require_case
from .errors import ApiError
from .routes_plan import dung_ke_hoach
from .routes_review import RM, _luc, _parse_giay
from .store import get_store

router = APIRouter()

MAX_MESSAGE = 2000  # tin dài hơn thế không phải một lời trả lời; cũng giới hạn chi phí gọi mô hình
CAUTION = "Lời hứa có điều kiện: kế hoạch dời cả hóa đơn và chưa tính điều kiện; RM kiểm trước khi xác nhận."


class KetQua(BaseModel):
    """Bảy trường của ``intake.read_reply``."""

    model_config = ConfigDict(strict=True, extra="forbid")
    ma_hoa_don: str
    loai_tra_loi: Literal["dong_y", "dong_y_co_dieu_kien", "tu_choi", "hoi_lai"]
    ngay_gian_them: int | None = Field(ge=0, le=365)
    phu_phi_pct: float | None = Field(ge=0, lt=100)
    dieu_kien: list[str]
    trich_nguyen_van: list[str]
    do_chac: Literal["chac", "khong_chac", "can_hoi_lai"]


class DocTinBody(BaseModel):
    model_config = ConfigDict(strict=True)
    tin_nhan: str = Field(min_length=1, max_length=MAX_MESSAGE)
    ma_hoa_don: str = Field(min_length=1)


def _mode() -> str:
    return os.environ.get("XOAYKIP_READER", "luat")


def _bill(ds: Dataset, sme_id: str, bill_id: str) -> Bill:
    bill = find_bill(ds, sme_id, bill_id)
    if bill is None:
        raise ApiError(404, "khong_thay_ho_so", "Hóa đơn này không nằm trong số còn nợ của hồ sơ.")
    return bill


def _advice(a: OfferAdvice) -> dict:
    out = {"hanh_dong": a.action, "ly_do": a.reason, "phu_thu_vnd": a.surcharge_vnd}
    if a.action == "tra_gia" and a.counter_days:
        out["tra_gia"] = {"ngay": a.counter_days, "pct": a.fallback_pct or a.counter_pct or 0}
    c = a.ceiling
    if c is not None:
        out["vuot_tran_vnd"] = max(0, a.surcharge_vnd - c.vnd)
        annual = c.annual_pct  # None: số ngày giãn không vượt số ngày cầu nối (T009)
        annual = round(annual, 2) if annual is not None and math.isfinite(annual) else None
        out["gia_tran_noi_bo"] = {"vnd": c.vnd, "pct": round(c.pct, 3), "lai_nam_tuong_duong_pct": annual}
    return out


def _save(ds: Dataset, sme_id: str, kq: dict, status: str, nguon: str, advice: dict | None,
          question: str | None, errors: list[str], rm: str) -> dict:
    """Lưu một lần đọc hay nhập tay, ghi nhật ký (không chép tin nhắn hay tên), trả kết quả đã thay tên."""
    kq = guard.to_codes(kq, ds, sme_id)
    luc = _luc()
    st = get_store()
    bo_doc = "nhap_tay" if nguon == "nhap_tay" else _mode()
    with st.giao_dich():
        row = st.ghi_loi_hua(sme_id, kq["ma_hoa_don"], kq["ngay_gian_them"], kq["phu_phi_pct"], kq["dieu_kien"],
                             kq["trich_nguyen_van"], kq["do_chac"], nguon, status, None, luc)
        st.them_nhat_ky(sme_id, "doc_tin" if nguon == "ai" else "nhap_tay",
                        {"loi_hua_id": row["id"], "bo_doc": bo_doc, "trang_thai": status}, rm, luc)
    if kq["loai_tra_loi"] == "dong_y_co_dieu_kien" and status == "cho_rm_xac_nhan":
        errors = [*errors, CAUTION]
    return guard.to_codes({"id": row["id"], "sme_id": sme_id, "bo_doc": bo_doc, "trang_thai": status,
                           "ket_qua": kq, "loi_khuyen": advice, "cau_hoi_lai": question, "loi": errors,
                           "nguon": nguon, "luc": luc}, ds, sme_id)


@router.post("/ho-so/{sme_id}/doc-tin")
async def doc_tin(
    sme_id: str,
    body: DocTinBody,
    rm: RM,
    giay: Annotated[list[str] | None, Query()] = None,
    tinh_huong: str | None = None,
) -> dict:
    """Endpoint 5: đọc tin nhà cung cấp."""
    await require_case(sme_id)
    plan = dung_ke_hoach(sme_id, _parse_giay(giay), tinh_huong or None)
    ds = plan.view
    _bill(ds, sme_id, body.ma_hoa_don)
    try:  # gọi mô hình ở luồng khác để một lần chờ mạng không treo cả máy chủ
        payload = await asyncio.to_thread(reader.read, ds, sme_id, body.tin_nhan, body.ma_hoa_don)
    except reader.ReaderUnavailable as e:  # không đưa nội dung lỗi ra ngoài
        raise ApiError(503, "ai_khong_san_sang", "Bộ đọc AI chưa đọc được tin. Nhập tay kết quả.") from e
    result = intake.read_reply(
        ds, sme_id, body.tin_nhan, payload, clock=plan.clock_used
    )
    errors, status = list(result.errors), result.status
    try:
        kq = KetQua.model_validate(payload).model_dump()
    except ValidationError:  # sai dạng hay ngoài khoảng (ví dụ 400 ngày): không lưu gì trong đó, chuyển RM
        status = "chuyen_rm"
        errors.append("kết quả đọc sai dạng hoặc ngoài khoảng cho phép; RM đọc tin gốc")
        kq = {"ma_hoa_don": body.ma_hoa_don, "loai_tra_loi": "hoi_lai", "ngay_gian_them": None, "phu_phi_pct": None,
              "dieu_kien": [], "trich_nguyen_van": [], "do_chac": "can_hoi_lai"}
    question = None
    injected = any(k in intake.fold(body.tin_nhan) for k in intake.INJECTION)
    if status != "cho_rm_xac_nhan" and not injected:
        q = followup.question(ds, sme_id, body.tin_nhan, kq, Ledger(sme_id))
        question = q.text if q is not None and q.ok else None
    advice = _advice(result.advice) if status == "cho_rm_xac_nhan" and result.advice else None
    return _save(ds, sme_id, kq, status, "ai", advice, question, errors, rm)


@router.post("/ho-so/{sme_id}/loi-hua")
async def nhap_tay(
    sme_id: str,
    body: KetQua,
    rm: RM,
    giay: Annotated[list[str] | None, Query()] = None,
    tinh_huong: str | None = None,
) -> dict:
    """Endpoint 6: RM nhập tay, dùng khi AI không đọc được hoặc đã hỏi nhà cung cấp qua điện thoại."""
    await require_case(sme_id)
    plan = dung_ke_hoach(sme_id, _parse_giay(giay), tinh_huong or None)
    ds = plan.view
    bill = _bill(ds, sme_id, body.ma_hoa_don)
    agrees = body.loai_tra_loi.startswith("dong_y")
    if agrees != bool(body.ngay_gian_them):
        raise ApiError(422, "du_lieu_sai", "Đồng ý thì phải có số ngày; từ chối hay hỏi lại thì để trống số ngày.",
                       truong=["ngay_gian_them"])
    status = "cho_rm_xac_nhan" if body.loai_tra_loi != "hoi_lai" and body.do_chac == "chac" else "hoi_lai"
    advice = None
    if agrees and status == "cho_rm_xac_nhan":
        advice = _advice(
            advise(
                ds,
                sme_id,
                body.ngay_gian_them,
                body.phu_phi_pct or 0.0,
                bill=bill,
                clock=plan.clock_used,
            )
        )
    return _save(ds, sme_id, body.model_dump(), status, "nhap_tay", advice, None, [], rm)


def _row(sme_id: str, loi_hua_id: int) -> dict:
    row = next((r for r in get_store().doc_loi_hua(sme_id) if r["id"] == loi_hua_id), None)
    if row is None:
        raise ApiError(404, "khong_thay_ho_so", "Hồ sơ này không có lời hứa đó.")
    return row


def _promise(sme_id: str, row: dict) -> dict:
    if row["ngay_gian_them"]:
        kind = "dong_y_co_dieu_kien" if row["dieu_kien"] else "dong_y"
    else:
        kind = "tu_choi" if row["do_chac"] == "chac" else "hoi_lai"
    kq = {k: row[k] for k in ("ma_hoa_don", "ngay_gian_them", "phu_phi_pct", "dieu_kien", "trich_nguyen_van",
                              "do_chac")}
    return {"id": row["id"], "sme_id": sme_id, "bo_doc": "nhap_tay" if row["nguon"] == "nhap_tay" else _mode(),
            "trang_thai": row["trang_thai"], "ket_qua": {**kq, "loai_tra_loi": kind}, "loi_khuyen": None,
            "cau_hoi_lai": None, "loi": [], "nguon": row["nguon"], "luc": row["luc"]}


def _change(sme_id: str, loi_hua_id: int, status: str, action: str, rm: str) -> dict:
    st = get_store()
    with st.giao_dich():
        row = st.doi_trang_thai_loi_hua(loi_hua_id, sme_id, status, rm)
        st.them_nhat_ky(sme_id, action, {"loi_hua_id": loi_hua_id}, rm, _luc())
    return row


@router.post("/ho-so/{sme_id}/loi-hua/{loi_hua_id}/xac-nhan")
async def xac_nhan(sme_id: str, loi_hua_id: int, rm: RM):
    """Endpoint 7: RM xác nhận. Mỗi hóa đơn chỉ một lời hứa có hiệu lực, lời mới thay lời cũ."""
    await require_case(sme_id)
    ds = await get_dataset()
    row = _row(sme_id, loi_hua_id)
    if row["trang_thai"] == "da_xac_nhan":
        return _promise(sme_id, row)
    if row["trang_thai"] != "cho_rm_xac_nhan":
        raise ApiError(409, "loi_hua_khong_cho", "Chỉ xác nhận được lời hứa đang chờ. Nhập tay kết quả nếu RM đã hỏi rõ.")
    _bill(ds, sme_id, row["ma_hoa_don"])
    with get_store().giao_dich():  # bỏ lời cũ và nhận lời mới cùng lúc: lỗi giữa chừng thì lời cũ vẫn còn
        if row["ngay_gian_them"]:  # kế hoạch cộng dồn mọi lời hứa đã xác nhận: không để một hóa đơn bị dời hai lần
            for old in get_store().doc_loi_hua(sme_id):
                if old["ma_hoa_don"] == row["ma_hoa_don"] and old["trang_thai"] == "da_xac_nhan":
                    _change(sme_id, old["id"], "da_bo", "bo_loi_hua", rm)
        new = _change(sme_id, loi_hua_id, "da_xac_nhan", "xac_nhan_loi_hua", rm)
    return _promise(sme_id, new)


@router.post("/ho-so/{sme_id}/loi-hua/{loi_hua_id}/bo")
async def bo(sme_id: str, loi_hua_id: int, rm: RM):
    """Endpoint 7: RM bỏ lời hứa; lời đã xác nhận cũng bỏ được và kế hoạch trở lại như cũ."""
    await require_case(sme_id)
    row = _row(sme_id, loi_hua_id)
    if row["trang_thai"] != "da_bo":
        row = _change(sme_id, loi_hua_id, "da_bo", "bo_loi_hua", rm)
    return _promise(sme_id, row)


def _loai(row: dict) -> str:
    if not row["ngay_gian_them"]:
        return "tu_choi"
    return "dong_y_co_dieu_kien" if row["dieu_kien"] else "dong_y"


@router.get("/ket-qua-dam-phan")
async def ket_qua_dam_phan() -> dict:
    """F12: sổ kết quả đàm phán. Chỉ đếm những lần RM đã xác nhận trong ``app.db``, không có số mẫu."""
    ds = await get_dataset()
    lan = []
    for r in get_store().loi_hua_da_xac_nhan():
        bill = find_bill(ds, r["sme_id"], r["ma_hoa_don"]) if r["sme_id"] in ds.cases else None
        if bill is None:
            continue
        lan.append({"sme_id": r["sme_id"], "ma_hoa_don": r["ma_hoa_don"], "nganh": ds.case(r["sme_id"])["nganh"],
                    "so_tien": bill.amount, "loai": _loai(r), "ngay_gian_them": r["ngay_gian_them"],
                    "phu_phi_pct": r["phu_phi_pct"],
                    "tra_mot_phan": any("nua" in intake.fold(x) or "mot phan" in intake.fold(x) for x in r["dieu_kien"]),
                    "luc": r["luc"]})
    nganh: dict[str, dict] = {}
    for x in lan:
        n = nganh.setdefault(x["nganh"], {"nganh": x["nganh"], "dong_y": 0, "dong_y_co_dieu_kien": 0, "tu_choi": 0})
        n[x["loai"]] += 1
    nhan = [x for x in lan if x["loai"] != "tu_choi"]
    return {"tong": len(lan), "dem": {k: sum(x["loai"] == k for x in lan) for k in ("dong_y", "dong_y_co_dieu_kien", "tu_choi")},
            "ngay_gian_giua": statistics.median(x["ngay_gian_them"] for x in nhan) if nhan else None,
            "phu_phi_giua": statistics.median(x["phu_phi_pct"] or 0 for x in nhan) if nhan else None,
            "theo_nganh": sorted(nganh.values(), key=lambda n: -(n["dong_y"] + n["dong_y_co_dieu_kien"] + n["tu_choi"])),
            "cac_lan": lan}
