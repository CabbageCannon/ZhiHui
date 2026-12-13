from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm.exc import StaleDataError
from starlette.staticfiles import StaticFiles

from . import config, models
from .db import Base, engine
from .routers import admin, auth, papers, public, reviews

Base.metadata.create_all(engine)
app = FastAPI(
    title="知会 · 学术会议管理系统",
    version="1.0.0",
    description="React + FastAPI 数据库系统课程项目",
)


@app.middleware("http")
async def write_origin(request: Request, call_next):
    if request.method not in ["GET", "HEAD", "OPTIONS"]:
        origin = request.headers.get("origin")
        if origin and origin not in config.ALLOWED_ORIGINS:
            return JSONResponse(status_code=403, content={"detail": "请求来源不被允许"})
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "same-origin"
    return response


@app.exception_handler(IntegrityError)
async def duplicate_error(request, exc):
    return JSONResponse(
        status_code=409, content={"detail": "数据重复或仍被其他记录引用，请刷新后重试"}
    )


@app.exception_handler(StaleDataError)
async def stale_error(request, exc):
    return JSONResponse(
        status_code=409, content={"detail": "数据已被其他操作更新，请刷新后重试"}
    )


@app.get("/api/health")
def health():
    return {"status": "ok", "mail_mode": config.MAIL_MODE}


for router in [auth.router, public.router, papers.router, reviews.router, admin.router]:
    app.include_router(router, prefix="/api")

DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if DIST.is_dir():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str):
        if path == "api" or path.startswith("api/"):
            return JSONResponse(status_code=404, content={"detail": "接口不存在"})
        resolved = (DIST / path).resolve()
        if resolved.is_relative_to(DIST.resolve()) and resolved.is_file():
            return FileResponse(resolved)
        return FileResponse(DIST / "index.html")
