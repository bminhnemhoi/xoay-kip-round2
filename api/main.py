"""Khung API của Xoay Kịp. Chạy: python -m uvicorn api.main:app --port 8000"""
from __future__ import annotations

import re
from importlib import import_module
from importlib.util import find_spec
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.gzip import GZipMiddleware

from .deps import get_dataset, require_case
from .errors import ApiError
from .routes_tai_khoan import add_login_guard
from .store import get_store

DIST = Path(__file__).resolve().parent.parent / "web" / "dist"
# Mỗi người thêm file của mình với biến ``router``; khung tự nối vào.
ROUTES = ("routes_tai_khoan", "routes_plan", "routes_review", "routes_reader")

# Endpoint 3 đến 10: mọi đường dưới /api/ho-so/{sme_id}/... trừ endpoint 2 (đồng ý).
HO_SO = re.compile(r"^/api/ho-so/(?P<sme_id>[^/]+)(?:/|$)")
DONG_Y = re.compile(r"^/api/ho-so/[^/]+/dong-y/?$")
# Mọi phương thức HTTP trên đường dẫn API không tồn tại đều trả 404 {"ma", "thong_bao"}.
API_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]

# redirect_slashes=False: đường dẫn API sai (kể cả thừa dấu /) đều ra lỗi đúng dạng, không ra 307.
app = FastAPI(title="Xoay Kịp API", docs_url="/api/docs", openapi_url="/api/openapi.json",
              redirect_slashes=False)


def add_consent_guard(target: FastAPI) -> None:
    """Chặn 403 chua_dong_y cho endpoint 3 đến 10, kể cả router nối sau (routes_plan, routes_reader).

    Kiểm theo đường dẫn thay vì theo từng endpoint, nên router nào nối vào dưới
    /api/ho-so/{sme_id}/... cũng tự động bị chặn khi chưa ghi nhận đồng ý đủ hai ô.
    """

    @target.middleware("http")
    async def _chan_chua_dong_y(request: Request, call_next):
        path = request.url.path
        m = HO_SO.match(path)
        if m and not DONG_Y.match(path):
            sme_id = m.group("sme_id")
            try:
                await require_case(sme_id)
            except ApiError as e:
                return JSONResponse(e.body, e.status)
            if not get_store().da_dong_y(sme_id):
                return JSONResponse(
                    {"ma": "chua_dong_y",
                     "thong_bao": "Cần ghi nhận khách đồng ý trước khi xem kế hoạch."}, 403)
        return await call_next(request)


add_consent_guard(app)
add_login_guard(app)  # thêm sau nên chạy trước: chưa đăng nhập thì không biết hồ sơ có tồn tại hay không
app.add_middleware(GZipMiddleware, minimum_size=1024)


@app.exception_handler(ApiError)
async def _api_error(_: Request, e: ApiError):
    return JSONResponse(e.body, e.status)


@app.exception_handler(RequestValidationError)
async def _invalid(_: Request, e: RequestValidationError):
    truong = [".".join(map(str, x["loc"][1:])) or str(x["loc"][0]) for x in e.errors()]
    return JSONResponse({"ma": "du_lieu_sai", "thong_bao": "Dữ liệu gửi lên chưa đúng.", "truong": truong}, 422)


@app.exception_handler(StarletteHTTPException)
async def _http_error(_: Request, e: StarletteHTTPException):
    if e.status_code == 405:
        ma, thong_bao = "sai_phuong_thuc", "Đường dẫn này không nhận phương thức đó."
    elif e.status_code == 404:
        ma, thong_bao = "chua_co", "Không có đường dẫn này."
    else:
        ma, thong_bao = "loi_http", "Yêu cầu chưa đúng."
    return JSONResponse({"ma": ma, "thong_bao": thong_bao}, e.status_code, headers=getattr(e, "headers", None))


@app.exception_handler(Exception)
async def _loi_he_thong(_: Request, __: Exception):
    return JSONResponse({"ma": "loi_he_thong", "thong_bao": "Hệ thống gặp lỗi. Thử lại sau."}, 500)


@app.get("/api/suc-khoe")
async def suc_khoe():
    ds = await get_dataset()
    return {"so_ho_so": len(ds.cases), "da_noi": [r for r in ROUTES if find_spec(f"api.{r}")],
            "co_so_du_lieu": get_store().tinh_trang()}


for _name in ROUTES:
    if find_spec(f"api.{_name}"):
        app.include_router(import_module(f"api.{_name}").router, prefix="/api")


@app.api_route("/api/{path:path}", methods=API_METHODS, include_in_schema=False)
async def _khong_co(path: str):
    raise ApiError(404, "chua_co", "Không có đường dẫn này.")


@app.get("/{path:path}", include_in_schema=False)
async def _web(path: str):
    if path == "api" or path.startswith("api/"):
        raise ApiError(404, "chua_co", "Không có đường dẫn này.")
    f = (DIST / path).resolve()
    if f.is_file() and f.is_relative_to(DIST.resolve()):
        # Tên file trong assets có mã băm: đệm lâu được. index.html luôn hỏi lại để thấy bản mới.
        dem = "public, max-age=31536000, immutable" if path.startswith("assets/") else "no-cache"
        return FileResponse(f, headers={"Cache-Control": dem})
    if path.startswith("assets/"):
        raise ApiError(404, "chua_co", "Không có file này.")
    if not (DIST / "index.html").exists():
        raise ApiError(503, "chua_build_web", "Chưa build web. Chạy: pnpm --dir web install && pnpm --dir web build")
    return FileResponse(DIST / "index.html", headers={"Cache-Control": "no-cache"})
