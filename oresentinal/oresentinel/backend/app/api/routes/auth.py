from __future__ import annotations

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import limit_login
from app.core.config import get_settings
from app.core.db import get_db
from app.core.errors import AppError
from app.core.security import (
    get_current_user,
    issue_session,
    revoke_session,
    user_from_request,
    verify_password,
)
from app.models.entities import ROLE_RANK, AuditRecord, Role, User, utcnow
from app.schemas.requests import LoginRequest

router = APIRouter(prefix="/auth", tags=["auth"])


def _user_payload(user: User) -> dict[str, object]:
    return {
        "id": user.id,
        "email": user.email,
        "name": user.name,
        "role": user.role,
        "permissions": {
            "can_analyze": ROLE_RANK[Role(user.role)] >= ROLE_RANK[Role.ANALYST],
            "can_configure": ROLE_RANK[Role(user.role)] >= ROLE_RANK[Role.ADMINISTRATOR],
        },
    }


@router.post("/login")
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> dict[str, object]:
    limit_login(request)
    user = db.execute(select(User).where(User.email == payload.email.lower())).scalar_one_or_none()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise AppError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.")
    if not user.is_active:
        raise AppError(403, "ACCOUNT_DISABLED", "This account is disabled.")
    token = issue_session(db, user)
    user.last_login_at = utcnow()
    db.add(
        AuditRecord(
            actor_id=user.id,
            action="auth.login",
            entity_type="user",
            entity_id=str(user.id),
            detail={"role": user.role},
        )
    )
    db.commit()
    settings = get_settings()
    response.set_cookie(
        "os_session",
        token,
        httponly=True,
        samesite="lax" if settings.cookie_samesite not in {"lax", "strict", "none"} else settings.cookie_samesite,
        secure=settings.secure_cookies,
        max_age=settings.session_ttl_hours * 3600,
        path="/",
    )
    return {"user": _user_payload(user)}


@router.post("/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)) -> dict[str, bool]:
    token = request.cookies.get("os_session")
    if token:
        revoke_session(db, token)
    response.delete_cookie("os_session", path="/")
    return {"ok": True}


@router.get("/me")
def me(request: Request, db: Session = Depends(get_db)) -> dict[str, object]:
    user = user_from_request(db, request)
    if user is None:
        raise AppError(401, "UNAUTHENTICATED", "Sign in to continue.")
    return {"user": _user_payload(user)}


@router.get("/users")
def users(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict[str, object]:
    if ROLE_RANK[Role(user.role)] < ROLE_RANK[Role.ADMINISTRATOR]:
        raise AppError(403, "FORBIDDEN", "Administrator access required.")
    rows = list(db.execute(select(User).order_by(User.id)).scalars())
    return {
        "users": [
            {
                "id": u.id,
                "email": u.email,
                "name": u.name,
                "role": u.role,
                "is_active": u.is_active,
                "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
            }
            for u in rows
        ]
    }
