import json

import pytest
from sqlalchemy import func, select

from app.db import Mentor, Session, engine
from app.manage import seed


@pytest.fixture
def empty():
    # Restrict these tests to an empty, disposable database.
    with engine.connect() as conn:
        transaction = conn.begin()
        try:
            with Session(bind=conn, join_transaction_mode="create_savepoint") as db:
                if db.scalar(select(Mentor.id).limit(1)):
                    pytest.skip("导入测试需要空测试库")
                yield db
        finally:
            transaction.rollback()


def test_seed_only_once(empty):
    assert seed(empty) == 59
    mentor = empty.scalar(select(Mentor))
    mentor.profile = {**mentor.profile, "meetings": "保留手工信息"}
    assert seed(empty) == 0
    empty.flush()
    empty.expire_all()
    assert mentor.profile["meetings"] == "保留手工信息"
    assert empty.scalar(select(func.count()).select_from(Mentor)) == 59


def test_import_retains_edits(empty, tmp_path):
    path = tmp_path / "snapshot.json"
    record = {
        "id": "B",
        "profile": json.dumps(
            {"name": "测试", "deskRequired": "每周五天", "graduation": "旧字段"}
        ),
        "archived": 1,
        "version": 7,
        "updated_at": "2026-12-21T12:34:56Z",
    }
    path.write_text(json.dumps([record]), encoding="utf8")
    assert seed(empty, path) == 1
    item = empty.get(Mentor, "B")
    assert (
        item.version == 7
        and item.archived
        and item.profile["deskRequired"] == "每周五天"
    )
    with pytest.raises(ValueError):
        seed(empty, path)


def test_duplicate_rejected(empty, tmp_path):
    path = tmp_path / "snapshot.json"
    path.write_text('[{"id":"A"},{"id":"A"}]', encoding="utf8")
    with pytest.raises(ValueError):
        seed(empty, path)
    assert empty.scalar(select(Mentor.id).limit(1)) is None
