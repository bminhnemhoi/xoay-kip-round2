"""Khung API của Xoay Kịp. Chạy: python -m uvicorn api.main:app --port 8000"""
from __future__ import annotations

from importlib import import_module
from importlib.util import find_spec
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse

from .deps import get_dataset
from .errors import ApiError

DIST = Path(__file__).resolve().parent.parent / "web" / "dist"
# Mỗi người thêm file của mình với biến ``router``; khung tự nối vào.
ROUTES = ("routes_plan", "routes_review", "routes_reader")

app = FastAPI(title="Xoay Kịp API", docs_url="/api/docs", openapi_url="/api/openapi.json")


@app.exception_handler(ApiError)
async def _api_error(_: Request, e: ApiError):
    return JSONResponse(e.body, e.status)


@app.exception_handler(RequestValidationError)
async def _invalid(_: Request, e: RequestValidationError):
    truong = [".".join(map(str, x["loc"][1:])) for x in e.errors()]
    return JSONResponse({"ma": "du_lieu_sai", "thong_bao": "Dữ liệu gửi lên chưa đúng.", "truong": truong}, 422)


@app.get("/api/suc-khoe")
async def suc_khoe():
    ds = await get_dataset()
    return {"so_ho_so": len(ds.cases), "da_noi": [r for r in ROUTES if find_spec(f"api.{r}")]}


for _name in ROUTES:
    if find_spec(f"api.{_name}"):
        app.include_router(import_module(f"api.{_name}").router, prefix="/api")


@app.get("/api/{path:path}", include_in_schema=False)
async def _khong_co(path: str):
    raise ApiError(404, "chua_co", "Phần này chưa được nối vào hệ thống.")


@app.get("/{path:path}", include_in_schema=False)
async def _web(path: str):
    f = (DIST / path).resolve()
    if f.is_file() and f.is_relative_to(DIST.resolve()):
        return FileResponse(f)
    if not (DIST / "index.html").exists():
        raise ApiError(503, "chua_build_web", "Chưa build web. Chạy: pnpm --dir web install && pnpm --dir web build")
    return FileResponse(DIST / "index.html")
