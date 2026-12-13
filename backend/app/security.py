import hashlib
import hmac
import secrets
from datetime import timedelta

from fastapi import Cookie, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import get_db
from .models import LoginSession, User, now


def hash_password(password):
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode(), salt.encode(), 310000
    ).hex()
    return f"pbkdf2_sha256$310000${salt}${digest}"


def verify_password(password, encoded):
    try:
        _, rounds, salt, digest = encoded.split("$")
        actual = hashlib.pbkdf2_hmac(
            "sha256", password.encode(), salt.encode(), int(rounds)
        ).hex()
        return hmac.compare_digest(actual, digest)
    except (ValueError, AttributeError):
        return False


def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def create_session(db, user_id):
    token = secrets.token_urlsafe(32)
    db.add(
        LoginSession(
            user_id=user_id,
            token_hash=token_hash(token),
            expires_at=now() + timedelta(hours=12),
        )
    )
    return token


def optional_user(
    session: str | None = Cookie(default=None), db: Session = Depends(get_db)
):
    if not session:
        return None
    record = db.scalar(
        select(LoginSession).where(
            LoginSession.token_hash == token_hash(session),
            LoginSession.expires_at > now(),
        )
    )
    return db.get(User, record.user_id) if record else None


def current_user(user=Depends(optional_user)):
    if not user:
        raise HTTPException(401, "请先登录")
    return user


def admin_user(user=Depends(current_user)):
    if user.role != "admin":
        raise HTTPException(403, "需要管理员权限")
    return user


def expert_user(user=Depends(current_user)):
    if user.role != "expert":
        raise HTTPException(403, "需要专家权限")
    return user
