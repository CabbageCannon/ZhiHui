from fastapi import APIRouter, Cookie, Depends, File, Response, UploadFile
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .. import config
from ..db import get_db
from ..models import Assignment, LoginSession, User
from ..schemas import Login, Password, Profile, Register
from ..security import (
    create_session,
    current_user,
    hash_password,
    optional_user,
    token_hash,
    verify_password,
)
from ..services import (
    deliver_mail,
    fail,
    new_user,
    save_upload,
    update_profile,
    user_data,
)

router = APIRouter(prefix="/auth", tags=["账户与资料"])


@router.post("/register", status_code=201)
def register(payload: Register, db: Session = Depends(get_db)):
    new_user(db, payload.email)
    db.commit()
    deliver_mail(db)
    return {
        "message": "账户已创建，初始密码已交由邮件系统处理。"
        + (
            "本地演示模式：请由管理员在演示发件箱查看。"
            if config.MAIL_MODE == "local"
            else "如未收到，请联系管理员检查发件状态。"
        )
    }


@router.post("/login")
def login(payload: Login, response: Response, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == str(payload.email).lower()))
    if not user or not verify_password(payload.password, user.password_hash):
        fail("邮箱或密码错误", 401)
    token = create_session(db, user.id)
    db.commit()
    response.set_cookie(
        "session",
        token,
        httponly=True,
        samesite="lax",
        secure=config.COOKIE_SECURE,
        max_age=43200,
        path="/",
    )
    return user_data(user)


@router.post("/logout")
def logout(
    response: Response,
    session: str | None = Cookie(default=None),
    db: Session = Depends(get_db),
):
    if session:
        db.execute(
            delete(LoginSession).where(LoginSession.token_hash == token_hash(session))
        )
        db.commit()
    response.delete_cookie("session", path="/")
    return {"message": "已退出登录"}


@router.get("/session")
def session_status(user=Depends(optional_user)):
    return user_data(user) if user else None


@router.get("/me")
def me(user=Depends(current_user)):
    return user_data(user)


@router.put("/profile")
def profile(
    payload: Profile, user=Depends(current_user), db: Session = Depends(get_db)
):
    if (
        user.is_reviewer
        and not payload.is_reviewer
        and db.scalar(select(Assignment.id).where(Assignment.expert_id == user.id))
    ):
        fail("已有评审任务的专家不能退出评审专家库", 409)
    update_profile(user, payload)
    db.commit()
    return user_data(user)


@router.post("/password")
def change_password(
    payload: Password,
    user=Depends(current_user),
    session: str | None = Cookie(default=None),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.old_password, user.password_hash):
        fail("原密码不正确")
    user.password_hash = hash_password(payload.new_password)
    db.execute(
        delete(LoginSession).where(
            LoginSession.user_id == user.id,
            LoginSession.token_hash != token_hash(session or ""),
        )
    )
    db.commit()
    return {"message": "密码已更新，其他会话已失效"}


@router.post("/photo")
async def photo(
    file: UploadFile = File(...),
    user=Depends(current_user),
    db: Session = Depends(get_db),
):
    item = await save_upload(db, file, user.id, "photo")
    old = user.photo_file_id
    user.photo_file_id = item.id
    db.commit()
    if old:
        from ..models import StoredFile

        previous = db.get(StoredFile, old)
        if previous:
            (config.UPLOAD_DIR / previous.storage_name).unlink(missing_ok=True)
            db.delete(previous)
            db.commit()
    return user_data(user)
