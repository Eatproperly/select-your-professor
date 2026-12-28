import re
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select

from .auth import DB, Admin, User
from .db import Question, now

router = APIRouter(prefix="/api/board")
Category = Literal[
    "导师选择", "培养方式", "工位与补贴", "实习安排", "联系导师", "平台使用", "其他"
]
CATEGORIES = list(Category.__args__)


class Message(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    category: Category
    question: str = Field(min_length=1, max_length=1200)


class Change(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid", strict=True)
    action: Literal[
        "agree", "expand", "decline", "withdraw", "propose", "remove", "pin", "reply"
    ]
    revision: int = Field(ge=1)
    category: Category | None = None
    reply: str = Field(default="", max_length=2400)
    summary: str = Field(default="", max_length=180)
    answer: str = Field(default="", max_length=2400)
    pinned: bool | None = None
    audience: Literal["members", "signed-in"] = "members"


def correspondence(q):
    return {
        k: getattr(q, k)
        for k in (
            "id",
            "category",
            "question",
            "reply",
            "created",
            "changed",
            "revision",
            "summary",
            "answer",
            "sharing",
            "pinned",
            "audience",
        )
    }


@router.get("/faq")
def faq(identity: User, db: DB):
    stmt = select(Question.summary, Question.answer, Question.pinned).where(
        Question.sharing == "published"
    )
    if identity.role == "viewer":
        stmt = stmt.where(Question.audience == "signed-in")
    rows = db.execute(
        stmt.order_by(Question.pinned.desc(), Question.published_at.desc(), Question.id)
    ).mappings()
    return {"items": [dict(r) for r in rows], "categories": CATEGORIES}


@router.get("/mine")
def mine(identity: User, db: DB):
    stmt = (
        select(Question)
        .filter_by(author=identity.user.number)
        .order_by(Question.changed.desc())
    )
    return {
        "items": [correspondence(q) for q in db.scalars(stmt)],
        "categories": CATEGORIES,
    }


@router.get("/inbox")
def inbox(identity: Admin, db: DB):
    stmt = select(Question).order_by(
        (Question.reply == "").desc(), Question.changed.desc()
    )
    return {
        "items": [correspondence(q) for q in db.scalars(stmt)],
        "categories": CATEGORIES,
    }


@router.post("/mine", status_code=201)
def ask(data: Message, identity: User, db: DB):
    if identity.role != "member":
        raise HTTPException(403, "只有会员可以提问。")
    q = Question(author=identity.user.number, **data.model_dump())
    db.add(q)
    db.commit()
    return {"id": q.id}


@router.post("/{qid}")
def change(qid: str, data: Change, identity: User, db: DB):
    action = data.action
    personal = action in {"agree", "expand", "decline", "withdraw"}
    if not personal and identity.role != "admin":
        raise HTTPException(403, "需要管理员权限。")
    stmt = select(Question).filter_by(id=qid)
    if personal:
        stmt = stmt.filter_by(author=identity.user.number)
    q = db.scalar(stmt.with_for_update())
    if not q:
        raise HTTPException(404, "找不到该问题。")
    conflict = HTTPException(409, "问题状态已更新，请刷新后重新核对。")
    if q.revision != data.revision:
        raise conflict
    if action == "reply":
        if not data.reply or not data.category:
            raise HTTPException(400, "请填写分类和回复。")
        q.reply, q.category = data.reply, data.category
    elif action == "propose":
        if not q.reply or q.sharing in {"declined", "withdrawn"}:
            raise conflict
        if (
            not data.summary
            or not data.answer
            or re.search(
                r"@|(?:\d[ -]?){7,}|XG\d{5,}", data.summary + " " + data.answer, re.I
            )
        ):
            raise HTTPException(400, "请填写匿名问答并移除联系方式和个人编号。")
        q.summary, q.answer = data.summary, data.answer
        q.sharing, q.audience, q.published_at, q.pinned = (
            "pending",
            "members",
            None,
            False,
        )
    elif action in {"agree", "expand"}:
        if identity.role != "member":
            raise HTTPException(403, "仅限会员确认公开。")
        if action == "agree":
            if q.sharing != "pending":
                raise conflict
            q.sharing, q.published_at = "published", now()
        elif (
            q.sharing != "published"
            or q.audience != "members"
            or data.audience != "signed-in"
        ):
            raise conflict
        q.audience = data.audience
    elif action == "pin":
        if q.sharing != "published" or data.pinned is None:
            raise conflict
        q.pinned = data.pinned
    else:
        states = {
            "withdraw": ({"published"}, "withdrawn"),
            "decline": ({"pending"}, "declined"),
            "remove": ({"pending", "published"}, "removed"),
        }
        allowed, new_state = states[action]
        if q.sharing not in allowed:
            raise conflict
        q.sharing = new_state
        q.pinned, q.published_at = False, None
        q.summary = q.answer = ""
    q.changed = now()
    q.revision += 1
    db.commit()
    return {"id": qid}
