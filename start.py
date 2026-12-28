"""本地启动助手，使用 Python 标准库与 Docker Compose v2。"""

import argparse
import os
import secrets
import shutil
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parent


def compose(*args):
    subprocess.run(["docker", "compose", *args], cwd=root, check=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--admin", help="新建管理员，密码在终端里单独输入")
    parser.add_argument(
        "--empty", action="store_true", help="留空导师表，便于单独导入快照"
    )
    args = parser.parse_args()
    if not shutil.which("docker"):
        raise SystemExit(
            "请安装并启动包含 Compose v2 的 Docker Desktop 或 Docker Engine。"
        )
    env = root / ".env"
    if not env.exists():
        with os.fdopen(
            os.open(env, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w"
        ) as f:
            f.write("DB_PASSWORD=" + secrets.token_hex(32) + "\n")
    compose("up", "-d", "--build", "--wait")
    if not args.empty:
        compose("exec", "-T", "web", "python", "-m", "app.manage", "seed")
    if args.admin:
        compose("exec", "web", "python", "-m", "app.manage", "create-admin", args.admin)
    print("本地验收地址 http://127.0.0.1:8000")


if __name__ == "__main__":
    main()
