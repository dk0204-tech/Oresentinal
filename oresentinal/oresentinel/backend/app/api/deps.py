from __future__ import annotations

from fastapi import Request

from app.core.security import rate_limit


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def limit_login(request: Request) -> None:
    rate_limit(f"login:{client_ip(request)}", limit=8, window_seconds=300)


def limit_upload(request: Request) -> None:
    rate_limit(f"upload:{client_ip(request)}", limit=30, window_seconds=300)


def limit_copilot(request: Request) -> None:
    rate_limit(f"copilot:{client_ip(request)}", limit=30, window_seconds=300)
