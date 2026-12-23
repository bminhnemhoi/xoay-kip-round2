"""Endpoint 1, 3, 4 (contracts/api.md): việc hôm nay, kế hoạch, phép tính. Và phần ``sources.py`` gọi (T008, T023).

API không tự tính số nào: mọi số do ``xoaykip_core.plan.build`` tính, kèm sổ phép tính.

* Kế hoạch dựng lại theo đúng đầu vào: mã hồ sơ, số ngày giấy RM nhập (``giay``), tình huống xấu (``tinh_huong``),
  cách RM chọn (``chon``, bỏ trống là theo đề xuất của máy),
  và các lời hứa **đã được RM xác nhận** trong ``app.db``. Cùng đầu vào thì cùng ``plan_hash``.
* ``mo_phong_gian`` (giãn 0 đến 30 ngày) tính thêm cho màn Kế hoạch, không vào ``plan_hash``.
* Không tên doanh nghiệp, đối tác, mã số thuế nào ra khỏi API (T014): lõi đã thay bằng mã; phép tính và việc hôm nay
  cũng qua ``guard.to_codes``.
* Mọi handler là ``async def`` (kết nối SQLite của lõi chỉ dùng trên luồng đã mở nó, xem ``deps.py``).
"""
from __future__ import annotations

import asyncio
import contextlib
import json
import math
import sqlite3
from pathlib import Path

from fastapi import APIRouter, Query

from xoaykip_core import guard
from xoaykip_core.clock import D0, DEFAULT_CLOCK
from xoaykip_core.customer_summary import build_summary, doi_ma
from xoaykip_core.data import Dataset
from xoaykip_core.plan import Plan, build
from xoaykip_core.recommend import KhongChonDuoc
from xoaykip_core.simulate import extension_curve

from . import deps
from .deps import require_case
from .errors import ApiError
from .store import get_store

router = APIRouter()

PORTFOLIO = Path(__file__).with_name("portfolio.json")
TINH_HUONG = ("tre_1_tuan", "chi_tra_mot_nua", "thuong_tet")
CACHE_SIZE = 128

_plans: dict[tuple, Plan] = {}  # đầu vào → kế hoạch
_by_hash: dict[str, Plan] = {}  # plan_hash → kế hoạch (bản cho khách dùng lại đúng kế hoạch RM đã duyệt)
_curves: dict[str, list] = {}  # plan_hash → mo_phong_gian


# ---------------------------------------------------------------- dựng kế hoạch

def _dataset() -> Dataset:
    """Như ``deps.get_dataset`` nhưng gọi được từ hàm thường (cùng luồng với endpoint)."""
    if deps._ds is None:
        try:
            deps._ds = Dataset()
        except (FileNotFoundError, sqlite3.Error) as e:
            raise ApiError(503, "thieu_dataset", "Chưa thấy dataset. Đặt biến H4B_DATASET rồi chạy lại.") from e
    return deps._ds


def _confirmed_promises(sme_id: str) -> tuple:
    """Lời hứa đã xác nhận trong ``app.db``. Từ chối hay chưa xác nhận thì không vào kế hoạch."""
    out = []
    for r in get_store().doc_loi_hua(sme_id):
        if r["trang_thai"] == "da_xac_nhan" and r["ngay_gian_them"]:
            out.append((r["ma_hoa_don"], int(r["ngay_gian_them"]), float(r["phu_phi_pct"] or 0), r["rm_id"]))
    return tuple(out)


def _scenario(ds, sme_id: str, ten: str | None):
    if ten is None:
        return ds
    if ten not in TINH_HUONG:
        raise ApiError(422, "du_lieu_sai", f"Tình huống phải là một trong: {', '.join(TINH_HUONG)}.",
                       truong=["tinh_huong"])
    try:
        from xoaykip_core import scenarios  # T041 (Hiếu): scenarios.apply(ds, sme_id, ten) -> dataset
    except ImportError as e:
        raise ApiError(503, "chua_co_tinh_huong", "Phần tình huống xấu (T041) chưa được nối vào lõi.") from e
    return scenarios.apply(ds, sme_id, ten)


def _remember(store: dict, key, value) -> None:
    if len(store) >= CACHE_SIZE:
        store.pop(next(iter(store)))
    store[key] = value


def dung_ke_hoach(sme_id: str, giay: dict[str, int], tinh_huong: str | None, chon: str | None = None) -> Plan:
    """Kế hoạch của hồ sơ theo đầu vào hiện tại. Đầu vào sai trả 422 đúng dạng lỗi."""
    try:
        DEFAULT_CLOCK.with_doc_days(giay)
    except ValueError as e:
        raise ApiError(422, "du_lieu_sai", str(e), truong=["giay"]) from e
    promises = _confirmed_promises(sme_id)
    key = (sme_id, tuple(sorted(giay.items())), tinh_huong, promises, chon)
    plan = _plans.get(key)
    if plan is None:
        ds = _scenario(_dataset(), sme_id, tinh_huong)
        try:
            plan = build(ds, sme_id, doc_days=giay, promises=[
                {"ma_hoa_don": b, "ngay_gian_them": d, "phu_phi_pct": pct, "rm_id": rm} for b, d, pct, rm in promises],
                chon=chon)
        except KhongChonDuoc as e:
            raise ApiError(422, "khong_chon_duoc", str(e), truong=["chon"]) from e
        except ValueError as e:
            raise ApiError(422, "du_lieu_sai", f"Lời hứa đã xác nhận không dùng được: {e}", truong=["loi_hua"]) from e
        _remember(_plans, key, plan)
        _remember(_by_hash, plan.plan_hash, plan)
    return plan


def _finite(obj):
    """JSON không có vô cực: số không hữu hạn (ví dụ lãi năm tương đương khi giá trần ≥ 100%) thành ``null``."""
    if isinstance(obj, float) and not math.isfinite(obj):
        return None
    if isinstance(obj, dict):
        return {k: _finite(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_finite(v) for v in obj]
    return obj


def ke_hoach_json(plan: Plan) -> dict:
    """Endpoint 3: kế hoạch (đã có ``plan_hash``) cộng ``mo_phong_gian``."""
    curve = _curves.get(plan.plan_hash)
    if curve is None:
        curve = extension_curve(plan)
        _remember(_curves, plan.plan_hash, curve)
    return _finite({**plan.data, "mo_phong_gian": curve})


def ban_cho_khach(sme_id: str, ke_hoach) -> dict:
    """Endpoint 9 (T023): bản cho khách soạn từ đúng kế hoạch đang xem, đã qua chốt chặn.

    Không kèm ``plan_hash``: ``routes_review`` quét chốt chặn trên mọi chuỗi trả về, mà mã băm có chữ số không truy
    được về sổ. Web đã có ``plan_hash`` từ endpoint 3."""
    data = ke_hoach.data
    plan = _by_hash.get(data.get("plan_hash")) or Plan(sme_id, data.get("cach_dem_ngay", ""), data, ke_hoach.ledger)
    out = build_summary(plan)
    if not out["hop_le"]:
        raise ApiError(422, "cau_chu_khong_an_toan", "Bản cho khách chưa qua được chốt chặn nên không được mở.",
                       vi_pham=out["vi_pham"])
    pt = data["phan_tich"]
    return _finite({
        "sme_id": sme_id, "cam_ket": out["cam_ket"], "hanh_dong": data["khuyen_nghi"]["hanh_dong"],
        "tieu_de": out["tieu_de"], "cac_buoc": out["cac_buoc"], "nhom_viec": out["nhom_viec"], "luu_y": out["luu_y"],
        "dong": out["dong"], "van_ban": out["van_ban"], "ngay": data["ngay_danh_gia"],
        "so_tien_thieu": pt["thieu_thuc_te"], "thieu_tu": pt.get("thieu_tu"), "thieu_den": pt.get("thieu_den"),
        "khoan_tra": pt.get("nguyen_nhan"),
    })  # không có so_du_tuan: ngày đầu tuần không có trong sổ nên chốt chặn của routes_review chặn; web lấy từ endpoint 3


# ---------------------------------------------------------------- việc hôm nay (T039)

def _dong_viec(plan: Plan) -> dict:
    """Một dòng của endpoint 1. Câu có số đi qua ``guard.Writer`` trên sổ của kế hoạch. Không có nhóm nợ CIC."""
    d, say = plan.data, guard.Writer(plan.ledger)
    kn, pt = d["khuyen_nghi"], d["phan_tich"]
    nn = pt.get("nguyen_nhan")
    action = kn["hanh_dong"]
    # Hóa đơn chính đến hạn trước khi tài khoản âm thì số thiếu không phải của riêng hóa đơn đó: nói ngày bắt đầu thiếu.
    start = pt.get("thieu_tu")
    cause = "cho hóa đơn {phan_tich.nguyen_nhan.ma_hoa_don} hạn {phan_tich.nguyen_nhan.han:ngay}" \
        if nn and not (start and nn["han"] < start) else "từ {phan_tich.thieu_tu:ngay}"
    if action == "vay":
        todo = say(f"Gọi khách: thiếu {{thieu_thuc_te:trieu}} {cause}; chuẩn bị hồ sơ vay {kn['phuong_an']}")
        if kn["nop_ho_so_cham_nhat"]:
            why = say("Bắt đầu làm hồ sơ chậm nhất {khuyen_nghi.nop_ho_so_cham_nhat:ngay}" +
                      ("; còn thiếu {ho_so.so_giay_thieu} giấy" if plan.ledger.get("ho_so.so_giay_thieu").value else ""))
        else:
            why = say("Tiền vay cần về trước {phan_tich.nguyen_nhan.han:ngay}") if nn else "Thiếu tiền trong kỳ dự báo"
    elif action == "gian_no" and kn["loai_phuong_an"] == "gian_va_vay":
        todo = say("Gọi nhà cung cấp {phan_tich.nguyen_nhan.nha_cung_cap}: xin giãn ít nhất "
                   "{phuong_an.gian_va_vay.so_ngay_gian} ngày, rồi vay {phuong_an.gian_va_vay.kenh}")
        why = "Chưa khoản vay nào về kịp hạn nếu không giãn"
    elif action == "gian_no":
        todo = say("Gọi nhà cung cấp {phan_tich.nguyen_nhan.nha_cung_cap}: xin dời hóa đơn "
                   "{phan_tich.nguyen_nhan.ma_hoa_don} hạn {phan_tich.nguyen_nhan.han:ngay}")
        why = "Không có kênh vay nào đủ điều kiện và về kịp"
    elif action == "khong_vay":
        todo = say(f"Gọi khách: không nên vay thêm; thiếu {{thieu_thuc_te:trieu}} {cause}, bàn việc thay thế")
        why = "Không nên vay: cổng cảnh báo bật, cần gọi trước khi khách tự vay thêm"
    else:
        todo, why = "Không cần làm gì", "Số dư không xuống dưới mức an toàn trong kỳ dự báo"
    if say.errors:
        raise RuntimeError(f"{plan.sme_id}: {say.errors}")
    return {"sme_id": plan.sme_id, "nganh": d["ho_so"]["nganh"], "han": nn["han"] if nn else pt.get("thieu_tu"), "thieu_tu": pt.get("thieu_tu"), "so_tien_thieu": pt["thieu_thuc_te"],
            "viec_can_lam": doi_ma(todo, d["phuong_an"]), "ly_do_uu_tien": why, "hanh_dong": action, "plan_hash": plan.plan_hash}


def _tinh_trang(plan: Plan) -> dict:
    """Hồ sơ đang ở bước nào, suy từ ``app.db``: ``can_goi``, ``cho_ncc``, ``cho_duyet``, ``da_duyet``, ``on_dinh``.

    Duyệt chỉ còn hiệu lực khi dựng lại đúng đầu vào lúc duyệt mà ``plan_hash`` không đổi."""
    st, sme_id = get_store(), plan.sme_id
    action, consent = plan.data["khuyen_nghi"]["hanh_dong"], st.da_dong_y(sme_id)
    out = {"dong_y": consent, "tinh_trang": "can_goi", "dau_vao": None}
    last = st.ban_duyet_cuoi(sme_id)
    if consent and last and last["quyet_dinh"] == "duyet":
        dv = last["dau_vao"]
        try:
            same = dung_ke_hoach(sme_id, dv.get("giay") or {}, dv.get("tinh_huong"), dv.get("chon")).plan_hash
        except ApiError:
            same = None
        if same == last["plan_hash"]:
            return {**out, "tinh_trang": "da_duyet", "dau_vao": dv}
    if action == "khong_can_lam_gi":
        return {**out, "tinh_trang": "on_dinh"}
    if not consent:
        return out
    asked = [r["hanh_dong"] for r in st.doc_nhat_ky(sme_id) if r["hanh_dong"] in ("da_nhan_ncc", "xac_nhan_loi_hua")]
    if asked and asked[-1] == "da_nhan_ncc":
        return {**out, "tinh_trang": "cho_ncc"}
    return {**out, "tinh_trang": "can_goi" if action == "gian_no" and not asked else "cho_duyet"}


def viec_hom_nay_json() -> dict:
    ds = _dataset()
    ids = [s for s in json.loads(PORTFOLIO.read_text(encoding="utf-8"))["khach"] if s in ds.cases]
    plans = [dung_ke_hoach(s, {}, None) for s in ids]
    rows = [{**guard.to_codes(_dong_viec(p), ds, p.sme_id), **_tinh_trang(p)} for p in plans]
    rows.sort(key=lambda r: (r["han"] is None, r["han"] or "", -r["so_tien_thieu"], r["sme_id"]))
    return {"ngay": D0.isoformat(), "khach": rows}


async def nap_san() -> None:
    """Dựng sẵn kế hoạch của danh mục khi có người vừa mở web, để vào bảng việc là có ngay.

    Lần tính đầu mất khoảng hai giây cho cả danh mục. Làm từng khách một và nhường vòng lặp sau mỗi khách,
    nên yêu cầu khác không phải đợi hết. Kế hoạch đã có thì ``dung_ke_hoach`` trả ngay.
    """
    with contextlib.suppress(ApiError, OSError, ValueError):  # thiếu dataset: endpoint tự báo 503 khi được hỏi
        ds = await deps.get_dataset()
        for s in json.loads(PORTFOLIO.read_text(encoding="utf-8"))["khach"]:
            if s in ds.cases:
                dung_ke_hoach(s, {}, None)
                await asyncio.sleep(0.01)


# ---------------------------------------------------------------- endpoint

def _giay(values: list[str] | None) -> dict[str, int]:
    from .routes_review import _parse_giay  # cùng cách đọc ``giay=bctc:5`` với endpoint 8, 9
    return _parse_giay(values)


@router.get("/viec-hom-nay")
async def viec_hom_nay():
    """Endpoint 1 (T039): 10 khách của danh mục giả lập, xếp theo hạn (sớm trước), mỗi dòng có lý do nên gọi trước."""
    await deps.get_dataset()
    return viec_hom_nay_json()


@router.get("/ho-so/{sme_id}/ke-hoach")
async def ke_hoach(sme_id: str, giay: list[str] | None = Query(default=None),
                   tinh_huong: str | None = Query(default=None), chon: str | None = Query(default=None)):
    """Endpoint 3 (T008): kế hoạch và ``plan_hash``."""
    await require_case(sme_id)
    return ke_hoach_json(dung_ke_hoach(sme_id, _giay(giay), tinh_huong or None, chon or None))


@router.get("/ho-so/{sme_id}/phep-tinh/{ma}")
async def phep_tinh(sme_id: str, ma: str, giay: list[str] | None = Query(default=None),
                    tinh_huong: str | None = Query(default=None), chon: str | None = Query(default=None)):
    """Endpoint 4: công thức, đầu vào và nguồn của một con số, trên cùng kế hoạch với endpoint 3."""
    await require_case(sme_id)
    plan = dung_ke_hoach(sme_id, _giay(giay), tinh_huong or None, chon or None)
    if ma not in plan.ledger.entries:
        raise ApiError(404, "khong_thay_phep_tinh", f"Kế hoạch không có phép tính {ma}.")
    return _finite(guard.to_codes(plan.ledger.to_dict(ma), _dataset(), sme_id))
