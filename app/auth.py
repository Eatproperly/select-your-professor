import os
import secrets
from collections import defaultdict, deque
from datetime import timedelta
from hashlib import sha256
from threading import Lock
from time import monotonic
from typing import Annotated, Literal
from urllib.parse import urlsplit

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, SecretStr, field_validator
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .db import Account, Login, db_session, now

ORIGIN = os.getenv("APP_ORIGIN", "http://127.0.0.1:8000").rstrip("/")
url = urlsplit(ORIGIN)
if url.scheme != "https" and not (
    url.scheme == "http" and url.hostname in {"localhost", "127.0.0.1"}
):
    raise RuntimeError("公网域名必须使用 HTTPS")
SECURE = url.scheme == "https"
COOKIE = "__Host-guide" if SECURE else "guide_local"
TTL = 7 * 86400
THEMES = {"sky": "晴空蓝", "night": "夜景青金", "autumn": "秋日暖红"}
router = APIRouter(prefix="/api")
DB = Annotated[Session, Depends(db_session)]
hasher = PasswordHasher()
dummy_hash = hasher.hash(secrets.token_hex(24))
attempts = defaultdict(deque)
lock = Lock()


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: str = Field(pattern=r"^[a-zA-Z0-9_]{3,32}$")
    password: SecretStr = Field(min_length=10, max_length=128)

    @field_validator("username")
    @classmethod
    def lowercase(cls, value):
        return value.lower()

    @field_validator("password")
    @classmethod
    def valid_password(cls, value):
        if not value.get_secret_value().strip():
            raise ValueError("密码不能为空")
        return value


def throttle(request):
    # 单进程内测限制，按来源地址统计，拒绝连续大量密码验证。
    key = request.client.host if request.client else "unknown"
    t = monotonic()
    with lock:
        if len(attempts) > 1000:
            for addr in list(attempts):
                if attempts[addr][-1] <= t - 60:
                    del attempts[addr]
        times = attempts[key]
        while times and times[0] <= t - 60:
            times.popleft()
        if len(times) >= 20:
            raise HTTPException(429, "操作过于频繁，请稍后重试。")
        times.append(t)


def digest(token):
    return sha256(token.encode()).hexdigest()


def create_account(db, credentials, admin=False):
    user = Account(
        username=credentials.username,
        password_hash=hasher.hash(credentials.password.get_secret_value()),
        admin=admin,
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "用户名已被使用，请换一个。")
    return user


def start_session(db, user, request, response):
    token = secrets.token_urlsafe(32)
    old = digest(request.cookies.get(COOKIE, ""))
    db.execute(delete(Login).where((Login.digest == old) | (Login.expires <= now())))
    db.add(
        Login(
            digest=digest(token),
            account=user.number,
            expires=now() + timedelta(seconds=TTL),
        )
    )
    db.commit()
    response.set_cookie(
        COOKIE,
        token,
        max_age=TTL,
        httponly=True,
        secure=SECURE,
        samesite="lax",
        path="/",
    )
    return {"ok": True}


@router.post("/register", status_code=201)
def register(data: Credentials, request: Request, response: Response, db: DB):
    throttle(request)
    return start_session(db, create_account(db, data), request, response)


@router.post("/login")
def login(data: Credentials, request: Request, response: Response, db: DB):
    throttle(request)
    user = db.scalar(select(Account).filter_by(username=data.username))
    try:
        hasher.verify(
            user.password_hash if user else dummy_hash, data.password.get_secret_value()
        )
    except VerifyMismatchError:
        raise HTTPException(401, "用户名或密码不正确。")
    if not user:
        raise HTTPException(401, "用户名或密码不正确。")
    return start_session(db, user, request, response)


@router.post("/logout")
def logout(request: Request, response: Response, db: DB):
    db.execute(
        delete(Login).where(Login.digest == digest(request.cookies.get(COOKIE, "")))
    )
    db.commit()
    response.delete_cookie(
        COOKIE, path="/", secure=SECURE, httponly=True, samesite="lax"
    )
    return {"ok": True}


class Identity:
    def __init__(self, request: Request, db: DB):
        token = request.cookies.get(COOKIE)
        user = (
            db.scalar(
                select(Account)
                .join(Login)
                .where(Login.digest == digest(token), Login.expires > now())
            )
            if token
            else None
        )
        if not user:
            raise HTTPException(401, "请先登录。")
        self.user = user
        self.preview = user.admin and request.headers.get("X-Preview-Role") == "viewer"
        self.role = (
            ("viewer" if self.preview else "admin")
            if user.admin
            else ("member" if user.membership == "member" else "viewer")
        )


User = Annotated[Identity, Depends(Identity)]


def require_admin(identity: User):
    if identity.role != "admin":
        raise HTTPException(403, "需要管理员权限。")
    return identity


Admin = Annotated[Identity, Depends(require_admin)]


@router.get("/session")
def session(identity: User):
    u = identity.user
    return {
        "id": u.id,
        "username": u.username,
        "role": identity.role,
        "preview": identity.preview,
        "profile": u.profile(),
        "themes": THEMES,
        "theme": u.theme,
    }


class Theme(BaseModel):
    theme: Literal["night", "sky", "autumn"]


@router.put("/theme")
def theme(data: Theme, identity: User, db: DB):
    identity.user.theme = data.theme
    db.commit()
    return data


@router.post("/membership")
def apply(identity: User, db: DB):
    if identity.role != "viewer" or identity.preview:
        raise HTTPException(403, "当前身份不能申请会员。")
    account = db.get(
        Account, identity.user.number, with_for_update=True, populate_existing=True
    )
    if account.membership not in {"free", "revoked", "rejected"}:
        raise HTTPException(409, "申请状态已更新，请刷新。")
    account.membership = "pending"
    account.changed = now()
    account.revision += 1
    db.commit()
    return {"membership": "pending"}


@router.get("/admin/accounts")
def accounts(identity: Admin, db: DB):
    users = db.scalars(
        select(Account)
        .where(~Account.admin)
        .order_by((Account.membership == "pending").desc(), Account.changed.desc())
    )
    return {"accounts": [u.profile() for u in users]}


class Review(BaseModel):
    action: Literal["approve", "reject", "revoke", "invite"]
    revision: int = Field(strict=True, ge=1)


@router.put("/admin/accounts/{number}")
def review(number: int, data: Review, identity: Admin, db: DB):
    changes = {
        "approve": ({"pending"}, "member"),
        "reject": ({"pending"}, "rejected"),
        "revoke": ({"member"}, "revoked"),
        "invite": ({"free", "revoked", "rejected"}, "member"),
    }
    before, after = changes[data.action]
    u = db.get(Account, number, with_for_update=True) if 0 < number < 2**31 else None
    if not u or u.admin or u.revision != data.revision or u.membership not in before:
        raise HTTPException(409, "用户状态已更新，请重新核对。")
    u.membership = after
    u.changed = now()
    u.revision += 1
    db.commit()
    return u.profile()
