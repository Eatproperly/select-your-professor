from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from starlette.exceptions import HTTPException

from . import auth, board, mentors
from .db import ROOT

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


def error(code, message):
    return JSONResponse(
        {"message": message},
        status_code=code,
        headers={"Cache-Control": "private, no-store"},
    )


@app.exception_handler(HTTPException)
async def failed(request, exc):
    return error(exc.status_code, exc.detail)


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return error(
        400,
        "请检查用户名和密码格式。"
        if request.url.path in {"/api/register", "/api/login"}
        else "请检查填写的内容、格式与长度。",
    )


def has_invalid_text(data):
    if isinstance(data, str):
        return "\0" in data or any(0xD800 <= ord(c) <= 0xDFFF for c in data)
    if isinstance(data, dict):
        return any(has_invalid_text(k) or has_invalid_text(v) for k, v in data.items())
    if isinstance(data, list):
        return any(map(has_invalid_text, data))
    return False


@app.middleware("http")
async def guard(request: Request, call_next):
    if request.method not in {"GET", "HEAD"}:
        headers = request.headers
        if (
            headers.get("origin") != auth.ORIGIN
            or headers.get("x-requested-with") != "mentor-guide"
        ):
            return error(403, "请从本站提交。")
        if (
            headers.get("content-type", "").split(";")[0].strip().lower()
            != "application/json"
        ):
            return error(415, "请提交 JSON。")
        size = headers.get("content-length", "")
        if not size.isdecimal() or int(size) > 48000:
            return error(413, "请精简内容。")
        try:
            if has_invalid_text(await request.json()):
                return error(400, "包含无效字符。")
        except (ValueError, RecursionError):
            return error(400, "提交格式无效。")
    response = await call_next(request)
    response.headers["Cache-Control"] = (
        "private, no-store" if request.url.path.startswith("/api/") else "no-cache"
    )
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "same-origin"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    )
    return response


@app.get("/api/health")
def health(db: auth.DB):
    db.execute(text("SELECT 1 FROM accounts LIMIT 1"))
    return {"ok": True}


for module in (auth, mentors, board):
    app.include_router(module.router)
app.mount("/", StaticFiles(directory=ROOT / "public", html=True))
