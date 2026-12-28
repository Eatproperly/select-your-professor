from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.auth import COOKIE, ORIGIN, Credentials, attempts, create_account
from app.db import Account, Login, Session, db_session, engine, now
from app.main import app


@pytest.fixture
def db():
    # Isolate all HTTP requests in one outer transaction, including commits.
    with engine.connect() as connection:
        outer = connection.begin()
        with Session(
            bind=connection, join_transaction_mode="create_savepoint"
        ) as session:
            app.dependency_overrides[db_session] = lambda: session
            attempts.clear()
            try:
                yield session
            finally:
                app.dependency_overrides.clear()
                outer.rollback()


def client():
    return TestClient(
        app,
        base_url=ORIGIN,
        headers={"origin": ORIGIN, "X-Requested-With": "mentor-guide"},
    )


def person(db, admin=False):
    c = client()
    data = {"username": uuid4().hex, "password": uuid4().hex}
    if admin:
        create_account(db, Credentials(**data), admin=True)
        db.commit()
        assert c.post("/api/login", json=data).status_code == 200
    else:
        assert c.post("/api/register", json=data).status_code == 201
    return c


def status(c):
    return c.get("/api/session").json()


def change(admin, c, action, revision=None):
    p = status(c)["profile"]
    return admin.put(
        "/api/admin/accounts/" + str(p["number"]),
        json={"revision": revision or p["revision"], "action": action},
    )


def test_identity(db):
    c = client()
    assert (
        c.get(
            "/api/session",
            headers={
                "oai-authenticated-user-id": "xyz",
                "oai-authenticated-user-email": "admin@example.com",
            },
        ).status_code
        == 401
    )
    data = {"username": "U" + uuid4().hex[:20], "password": uuid4().hex}
    for invalid in ({"role": "admin"}, {"password": "short"}, {"username": "***"}):
        assert c.post("/api/register", json=data | invalid).status_code == 400
    r = c.post("/api/register", json=data)
    assert r.status_code == 201 and "HttpOnly" in r.headers["set-cookie"]
    assert c.post("/api/register", json=data).status_code == 409
    assert status(c)["role"] == "viewer"
    old = c.cookies[COOKIE]
    user = db.get(Account, status(c)["profile"]["number"])
    assert (
        user.password_hash.startswith("$argon2id$")
        and data["password"] not in user.password_hash
    )
    assert c.post("/api/logout", json={}).status_code == 200
    assert (
        c.get("/api/session", headers={"Cookie": f"{COOKIE}={old}"}).status_code == 401
    )
    assert (
        c.post("/api/login", json=data | {"password": uuid4().hex}).status_code == 401
    )
    assert c.post("/api/login", json=data).status_code == 200
    assert c.cookies[COOKIE] != old
    token = db.scalar(select(Login).filter_by(account=user.number))
    token.expires = now()
    db.commit()
    assert c.get("/api/session").status_code == 401


@pytest.mark.parametrize(
    "headers,code",
    [
        ({"origin": "https://not-local.invalid"}, 403),
        ({"x-requested-with": "bad"}, 403),
        ({"content-type": "text/plain"}, 415),
    ],
)
def test_request_guards(db, headers, code):
    assert client().post("/api/register", json={}, headers=headers).status_code == code


def test_roles_and_themes(db):
    admin, c = person(db, True), person(db)
    assert status(c)["theme"] == "night"
    assert c.put("/api/theme", json={"theme": "sky"}).status_code == 200
    assert status(c)["theme"] == "sky" and status(admin)["theme"] == "night"
    assert c.get("/api/admin/accounts").status_code == 403
    assert change(c, c, "invite").status_code == 403
    assert c.post("/api/membership", json={}).status_code == 200
    assert c.post("/api/membership", json={}).status_code == 409
    assert change(admin, c, "reject").status_code == 200
    assert c.post("/api/membership", json={}).status_code == 200
    assert change(admin, c, "approve", 2).status_code == 409
    assert change(admin, c, "approve").status_code == 200
    assert status(c)["role"] == "member"
    assert change(admin, c, "revoke").status_code == 200
    assert status(c)["role"] == "viewer"
    assert change(admin, c, "invite").status_code == 200
    assert status(c)["role"] == "member"
    assert change(admin, admin, "invite").status_code == 409
    admin.headers["X-Preview-Role"] = "viewer"
    assert status(admin)["role"] == "viewer"
    assert admin.get("/api/admin/mentors").status_code == 403
    assert admin.post("/api/membership", json={}).status_code == 403


def test_mentor_projection_and_version(db):
    admin, c = person(db, True), person(db)
    data = {
        "name": "测试导师",
        "topics": ["测试", "测试"],
        "deskRequired": "需要，一周五天",
        "extraSubsidy": "测试补贴",
        "graduation": "不显示",
    }
    assert c.post("/api/mentors", json=data).status_code == 403
    m = admin.post("/api/mentors", json=data).json()["mentor"]
    assert "graduation" not in m and m["topics"] == ["测试"]
    path = "/api/mentors/" + m["id"]
    details = path + "/details"
    listing = c.get("/api/mentors")
    assert "no-store" in listing.headers["cache-control"]
    assert all(
        k not in listing.text
        for k in ("deskRequired", "extraSubsidy", "mentoring", "测试补贴", "一周五天")
    )
    assert c.get(details).status_code == 403
    change(admin, c, "invite")
    assert c.get(details).json()["details"]["deskRequired"] == data["deskRequired"]
    assert c.put(path, json=m).status_code == 403
    patch = {"name": "测试导师", "version": 1}
    assert admin.put(path, json=patch).json()["mentor"]["extraSubsidy"] == "测试补贴"
    assert admin.put(path, json=patch).status_code == 409
    assert (
        admin.put(path, json=patch | {"version": 2, "archived": True}).status_code
        == 200
    )
    assert (
        c.get(details).status_code == 404 and m["id"] not in c.get("/api/mentors").text
    )
    assert (
        admin.put(path, json=patch | {"version": 3, "archived": False}).status_code
        == 200
    )
    change(admin, c, "revoke")
    assert c.get(details).status_code == 403


def test_board_consent(db):
    admin, author, reader = person(db, True), person(db), person(db)
    msg = {"category": "其他", "question": "不应公开的私信"}
    mine = "/api/board/mine"
    assert reader.post(mine, json=msg).status_code == 403
    assert reader.get("/api/board/inbox").status_code == 403
    change(admin, author, "invite")
    qid = author.post(mine, json=msg).json()["id"]
    assert (
        qid not in reader.get(mine).text and qid in admin.get("/api/board/inbox").text
    )

    def act(c, action, revision, code=200, **fields):
        res = c.post(
            "/api/board/" + qid, json=dict(action=action, revision=revision, **fields)
        )
        assert res.status_code == code, res.text

    def faq(c):
        return c.get("/api/board/faq").json()["items"]

    public = {"summary": "匿名问题", "answer": "匿名回答"}
    act(admin, "reply", 1, reply="私下回复", category="培养方式")
    act(admin, "propose", 2, 400, summary="13800000000", answer="禁止")
    act(admin, "propose", 2, **public)
    assert public["summary"] not in str(faq(reader))
    act(reader, "agree", 3, 404, audience="signed-in")
    act(author, "agree", 2, 409)
    act(author, "agree", 3)
    assert public["summary"] not in str(faq(reader)) and public["summary"] in str(
        faq(author)
    )
    act(author, "expand", 4, audience="signed-in")
    act(admin, "pin", 5, pinned=True)
    assert (public | {"pinned": True}) in faq(reader)
    assert "私信" not in str(faq(reader)) and "私下回复" not in str(faq(reader))
    act(admin, "propose", 6, **public)
    assert public["summary"] not in str(faq(reader))
    act(author, "agree", 7, audience="signed-in")
    change(admin, author, "revoke")
    assert qid in author.get(mine).text
    act(author, "withdraw", 8)
    assert public["summary"] not in str(faq(reader))
    act(admin, "propose", 9, 409, **public)
