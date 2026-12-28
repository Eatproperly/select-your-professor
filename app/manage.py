"""Local-only operator commands. No public API accepts administrator credentials or roles."""

import argparse
import json
import re
from datetime import datetime
from getpass import getpass
from pathlib import Path

from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import select

from .auth import Credentials, create_account
from .db import ROOT, Mentor, Session, now
from .mentors import Profile


def seed(db, snapshot=None):
    source = json.loads((ROOT / "roster.json").read_text(encoding="utf-8"))
    positions = {m["name"]: i for i, m in enumerate(source)}
    if db.scalar(select(Mentor.id).limit(1)):
        if snapshot:
            raise ValueError("仅可导入空导师表。")
        return 0
    if snapshot:
        rows = json.loads(Path(snapshot).read_text(encoding="utf-8"))
    else:
        rows = [
            {
                "id": m["id"],
                "profile": dict(
                    **m,
                    school="计科院",
                    major="计算机技术、软件工程",
                    degree="专业学位和学术学位",
                ),
                "version": 1,
                "archived": 0,
                "updated_at": now().isoformat(),
            }
            for m in source
        ]
    if not rows or len({m["id"] for m in rows}) != len(rows):
        raise ValueError("空快照或编号重复。")
    for r in rows:
        if (
            not re.fullmatch(r"(?:[A-F]|[0-9a-f-]{36})", r["id"])
            or r["archived"] not in (0, 1)
            or type(r["version"]) is not int
            or r["version"] < 1
        ):
            raise ValueError("无效导师记录。")
        fields = (
            json.loads(r["profile"]) if isinstance(r["profile"], str) else r["profile"]
        )
        profile = Profile.model_validate(fields).model_dump()
        stamp = datetime.fromisoformat(r["updated_at"])
        if not stamp.tzinfo:
            raise ValueError("缺少时间区。")
        db.add(
            Mentor(
                id=r["id"],
                profile={**fields, **profile} if snapshot else profile,
                version=r["version"],
                archived=bool(r["archived"]),
                updated_at=stamp,
                position=positions.get(profile["name"], -1),
            )
        )
    db.flush()
    return len(rows)


def main():
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="cmd", required=True)
    commands.add_parser("seed")
    commands.add_parser("import-mentors").add_argument("snapshot")
    commands.add_parser("create-admin").add_argument("username")
    args = parser.parse_args()
    try:
        with Session.begin() as db:
            if args.cmd == "create-admin":
                password = getpass("管理员密码（10–128 位）: ")
                if password != getpass("确认密码: "):
                    raise SystemExit("密码不一致。")
                create_account(
                    db,
                    Credentials(username=args.username, password=password),
                    admin=True,
                )
                print("管理员已创建。")
            else:
                print("新增导师", seed(db, getattr(args, "snapshot", None)))
    except HTTPException as exc:
        raise SystemExit(exc.detail)
    except (ValidationError, KeyError, ValueError, TypeError):
        raise SystemExit("请检查账号格式或导师快照内容及目标表是否为空。")


if __name__ == "__main__":
    main()
