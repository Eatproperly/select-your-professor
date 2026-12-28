"""Create a local PostgreSQL archive. No credentials or binary SQL via the shell."""

import os
import subprocess
from datetime import datetime, timezone
from pathlib import Path


def main():
    root = Path(__file__).resolve().parent
    private = root / "private"
    private.mkdir(mode=0o700, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    target = private / f"guide-{stamp}.dump"
    temp = target.with_suffix(".part")
    db = ["docker", "compose", "exec", "-T", "db"]
    with os.fdopen(
        os.open(temp, os.O_EXCL | os.O_CREAT | os.O_WRONLY, 0o600), "wb"
    ) as stream:
        subprocess.run(
            db + ["pg_dump", "-U", "guide", "-Fc", "--no-owner", "guide"],
            cwd=root,
            stdout=stream,
            check=True,
        )
    with temp.open("rb") as stream:
        subprocess.run(
            db + ["pg_restore", "--list"],
            cwd=root,
            stdin=stream,
            stdout=subprocess.DEVNULL,
            check=True,
        )
    temp.rename(target)
    print(target)


if __name__ == "__main__":
    main()
