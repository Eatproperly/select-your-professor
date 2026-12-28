from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator
from sqlalchemy import select

from .auth import DB, Admin, User
from .db import Mentor, now

router = APIRouter(prefix="/api")
PRIVATE = (
    "bio",
    "mentoring",
    "deskRequired",
    "extraSubsidy",
    "meetings",
    "internships",
)
PUBLIC = ("name", "title", "school", "major", "degree", "training", "topics", "contact")
Topic = Annotated[str, StringConstraints(max_length=60)]


class Profile(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, strict=True)
    name: str = Field(min_length=1, max_length=40)
    title: str = Field(default="", max_length=40)
    school: str = Field(default="", max_length=80)
    major: str = Field(default="", max_length=100)
    degree: Literal["", "专业学位", "学术学位", "专业学位和学术学位"] = ""
    training: str = Field(default="", max_length=30)
    topics: list[Topic] = Field(default_factory=list, max_length=12)
    contact: str = Field(default="", max_length=250)
    mentoring: str = Field(default="", max_length=500)
    deskRequired: str = Field(default="", max_length=500)
    extraSubsidy: str = Field(default="", max_length=500)
    meetings: str = Field(default="", max_length=250)
    internships: str = Field(default="", max_length=500)
    bio: str = Field(default="", max_length=1800)

    @field_validator("topics")
    @classmethod
    def clean(cls, values):
        return list(dict.fromkeys(t for t in values if t))

    @field_validator("degree", mode="before")
    @classmethod
    def degree_alias(cls, v):
        return "专业学位和学术学位" if v == "专业学位与学术学位" else v


class Edit(Profile):
    archived: bool = False
    version: int | None = Field(default=None, ge=1)


def full(m):
    return {
        **Profile.model_validate(m.profile).model_dump(),
        "id": m.id,
        "updatedAt": m.updated_at,
        "archived": m.archived,
        "version": m.version,
    }


def basic(m):
    return {
        "id": m.id,
        **{k: m.profile[k] for k in PUBLIC},
        "hasDetails": any(m.profile.get(k) for k in PRIVATE),
    }


def ordered():
    return select(Mentor).order_by(Mentor.position, Mentor.updated_at.desc(), Mentor.id)


@router.get("/mentors")
def directory(identity: User, db: DB):
    return {
        "mentors": [basic(m) for m in db.scalars(ordered().where(~Mentor.archived))]
    }


@router.get("/admin/mentors")
def manage(identity: Admin, db: DB):
    return {"mentors": [full(m) for m in db.scalars(ordered())]}


@router.get("/mentors/{mid}/details")
def details(mid: str, identity: User, db: DB):
    if identity.role == "viewer":
        raise HTTPException(403, "需要会员权限。")
    m = db.get(Mentor, mid)
    if not m or m.archived:
        raise HTTPException(404, "该资料已下架或不存在。")
    return {
        "details": {k: m.profile.get(k, "") for k in PRIVATE},
        "updatedAt": m.updated_at,
    }


@router.post("/mentors", status_code=201)
def create(data: Edit, identity: Admin, db: DB):
    m = Mentor(
        profile=data.model_dump(exclude={"version", "archived"}), archived=data.archived
    )
    db.add(m)
    db.commit()
    return {"mentor": full(m)}


@router.put("/mentors/{mid}")
def update(mid: str, data: Edit, identity: Admin, db: DB):
    m = db.get(Mentor, mid, with_for_update=True)
    if not m or data.version != m.version:
        raise HTTPException(409, "资料已更新，请重新加载后编辑。")
    m.profile = {
        **m.profile,
        **data.model_dump(exclude_unset=True, exclude={"version", "archived"}),
    }
    if "archived" in data.model_fields_set:
        m.archived = data.archived
    m.version += 1
    m.updated_at = now()
    db.commit()
    return {"mentor": full(m)}
