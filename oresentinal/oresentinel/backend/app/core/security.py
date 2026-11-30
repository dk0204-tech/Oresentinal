from __future__ import annotations

import hashlib
import secrets
import time
from collections import defaultdict, deque
from datetime import UTC, datetime, timedelta

import bcrypt
from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import get_db
from app.core.errors import Forbidden
from app.models.entities import ROLE_RANK, Role, SessionToken, User


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=12)).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def issue_session(db: Session, user: User) -> str:
    settings = get_settings()
    token = secrets.token_urlsafe(32)
    db.add(
        SessionToken(
            user_id=user.id,
            token_hash=_token_hash(token),
            expires_at=datetime.now(UTC) + timedelta(hours=settings.session_ttl_hours),
        )
    )
    db.commit()
    return token


def revoke_session(db: Session, token: str) -> None:
    row = db.execute(select(SessionToken).where(SessionToken.token_hash == _token_hash(token))).scalar_one_or_none()
    if row:
        row.revoked_at = datetime.now(UTC)
        db.commit()


def user_from_request(db: Session, request: Request) -> User | None:
    token = request.cookies.get("os_session")
    header = request.headers.get("authorization", "")
    if not token and header.lower().startswith("bearer "):
        token = header[7:].strip()
    if not token:
        return None
    row = db.execute(
        select(SessionToken).where(SessionToken.token_hash == _token_hash(token))
    ).scalar_one_or_none()
    if row is None or row.revoked_at is not None:
        return None
    expires = row.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=UTC)
    if expires < datetime.now(UTC):
        return None
    user = db.get(User, row.user_id)
    return user if user and user.is_active else None


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    user = user_from_request(db, request)
    if user is None:
        from app.core.errors import AppError

        raise AppError(401, "UNAUTHENTICATED", "Sign in to continue.")
    return user


def require_role(minimum: Role):
    def _dep(user: User = Depends(get_current_user)) -> User:
        if ROLE_RANK[user.role] < ROLE_RANK[minimum]:
            raise Forbidden()
        return user

    return _dep


def ensure_role(user: User, minimum: Role) -> None:
    if ROLE_RANK[user.role] < ROLE_RANK[minimum]:
        raise Forbidden()


# --- lightweight in-memory rate limiting (single-process prototype) ----------
_ATTEMPTS: dict[str, deque[float]] = defaultdict(deque)


def rate_limit(key: str, limit: int, window_seconds: int) -> None:
    now = time.monotonic()
    bucket = _ATTEMPTS[key]
    while bucket and now - bucket[0] > window_seconds:
        bucket.popleft()
    if len(bucket) >= limit:
        from app.core.errors import AppError

        raise AppError(429, "RATE_LIMITED", "Too many attempts. Try again shortly.")
    bucket.append(now)


def reset_rate_limits() -> None:
    _ATTEMPTS.clear()
