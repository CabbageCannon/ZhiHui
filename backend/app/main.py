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

# 创建FastAPI应用实例
app = FastAPI(
    title="知会 · 学术会议管理系统",
    version="1.0.0",
    description="React + FastAPI 数据库系统课程项目",
)


@app.middleware("http")
async def write_origin(request: Request, call_next):
    if request.method not in ["GET", "HEAD", "OPTIONS"]: # 对于不修改资源的方法不进行安全检查
        origin = request.headers.get("origin")
        if origin and origin not in config.ALLOWED_ORIGINS:
            return JSONResponse(status_code=403, content={"detail": "请求来源不被允许"})
    # 将请求交给后续接口
    response = await call_next(request)
    # 让浏览器根据声明来处理文件而不是自行推理
    response.headers["X-Content-Type-Options"] = "nosniff"
    # 防止访问外部网站时携带referer请求头
    response.headers["Referrer-Policy"] = "same-origin"
    return response

# 处理主键重复、邮箱重复、引用不存在的记录、必填字段为空、字段值不满足检查条件的问题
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

# 健康检查接口
@app.get("/api/health")
def health():
    return {"status": "ok", "mail_mode": config.MAIL_MODE}

# 注册路由
for router in [auth.router, public.router, papers.router, reviews.router, admin.router]:
    app.include_router(router, prefix="/api")

DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if DIST.is_dir():
    # 建立前端静态文件的映射关系
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    # 兜底路由
    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str):
        if path == "api" or path.startswith("api/"):
            return JSONResponse(status_code=404, content={"detail": "接口不存在"})
        resolved = (DIST / path).resolve()
        if resolved.is_relative_to(DIST.resolve()) and resolved.is_file():
            return FileResponse(resolved)
        return FileResponse(DIST / "index.html")
