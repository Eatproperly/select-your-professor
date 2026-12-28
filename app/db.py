import os
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, create_engine
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

ROOT = Path(__file__).resolve().parents[1]
engine = create_engine(
    os.environ["DATABASE_URL"], pool_pre_ping=True, hide_parameters=True
)
Session = sessionmaker(engine, expire_on_commit=False)


def now():
    return datetime.now(UTC)


def uid():
    return str(uuid4())


def db_session():
    with Session() as db:
        yield db


class Base(DeclarativeBase):
    type_annotation_map = {datetime: DateTime(timezone=True)}


class Account(Base):
    __tablename__ = "accounts"
    number: Mapped[int] = mapped_column(primary_key=True)
    id: Mapped[str] = mapped_column(default=uid, unique=True)
    username: Mapped[str] = mapped_column(unique=True)
    password_hash: Mapped[str]
    admin: Mapped[bool] = mapped_column(default=False)
    membership: Mapped[str] = mapped_column(default="free")
    revision: Mapped[int] = mapped_column(default=1)
    joined: Mapped[datetime] = mapped_column(default=now)
    changed: Mapped[datetime] = mapped_column(default=now)
    theme: Mapped[str] = mapped_column(default="night")
    __table_args__ = (
        CheckConstraint(
            "membership in ('free','pending','member','revoked','rejected')"
        ),
    )

    def profile(self):
        return {
            k: getattr(self, k)
            for k in ("number", "joined", "changed", "membership", "revision")
        }


class Login(Base):
    __tablename__ = "sessions"
    digest: Mapped[str] = mapped_column(primary_key=True)
    account: Mapped[int] = mapped_column(
        ForeignKey("accounts.number", ondelete="CASCADE"), index=True
    )
    expires: Mapped[datetime] = mapped_column(index=True)


class Mentor(Base):
    __tablename__ = "mentors"
    id: Mapped[str] = mapped_column(primary_key=True, default=uid)
    profile: Mapped[dict] = mapped_column(JSONB)
    version: Mapped[int] = mapped_column(default=1)
    archived: Mapped[bool] = mapped_column(default=False)
    updated_at: Mapped[datetime] = mapped_column(default=now)
    position: Mapped[int] = mapped_column(default=-1)


class Question(Base):
    __tablename__ = "questions"
    id: Mapped[str] = mapped_column(primary_key=True, default=uid)
    author: Mapped[int] = mapped_column(ForeignKey("accounts.number"))
    category: Mapped[str]
    question: Mapped[str]
    reply: Mapped[str] = mapped_column(default="")
    created: Mapped[datetime] = mapped_column(default=now)
    changed: Mapped[datetime] = mapped_column(default=now)
    revision: Mapped[int] = mapped_column(default=1)
    summary: Mapped[str] = mapped_column(default="")
    answer: Mapped[str] = mapped_column(default="")
    sharing: Mapped[str] = mapped_column(default="private")
    audience: Mapped[str] = mapped_column(default="members")
    pinned: Mapped[bool] = mapped_column(default=False)
    published_at: Mapped[datetime | None]
    __table_args__ = (
        CheckConstraint("audience in ('members','signed-in')"),
        CheckConstraint(
            "sharing in ('private','pending','declined','published','withdrawn','removed')"
        ),
        CheckConstraint("not pinned or sharing='published'"),
        CheckConstraint(
            "sharing not in ('pending','published') or (summary<>'' and answer<>'' and reply<>'')"
        ),
        Index("questions_author", "author", "changed"),
        Index("questions_public", "sharing", "pinned", "published_at"),
    )
