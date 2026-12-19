"""Khung API của Xoay Kịp. Chạy: python -m uvicorn api.main:app --port 8000"""
from __future__ import annotations

from importlib import import_module
from importlib.util import find_spec
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from .deps import get_dataset
from .errors import ApiError

DIST = Path(__file__).resolve().parent.parent / "web" / "dist"
# Mỗi người thêm file của mình với biến ``router``; khung tự nối vào.
ROUTES = ("routes_plan", "routes_review", "routes_reader")
# Mọi phương thức HTTP trên đường dẫn API không tồn tại đều trả 404 {"ma", "thong_bao"}.
API_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]

# redirect_slashes=False: đường dẫn API sai (kể cả thừa dấu /) đều ra lỗi đúng dạng, không ra 307.
app = FastAPI(title="Xoay Kịp API", docs_url="/api/docs", openapi_url="/api/openapi.json",
              redirect_slashes=False)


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
    return {"so_ho_so": len(ds.cases), "da_noi": [r for r in ROUTES if find_spec(f"api.{r}")]}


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
        return FileResponse(f)
    if not (DIST / "index.html").exists():
        raise ApiError(503, "chua_build_web", "Chưa build web. Chạy: pnpm --dir web install && pnpm --dir web build")
    return FileResponse(DIST / "index.html")
