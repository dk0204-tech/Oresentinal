from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import get_db
from app.core.security import get_current_user, require_role
from app.health.service import collect
from app.models.entities import Role, User
from app.queue.service import drain

router = APIRouter(prefix="/system-health", tags=["system-health"])


@router.get("")
def system_health(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    return collect(db)


@router.get("/live")
def live() -> dict[str, object]:
    settings = get_settings()
    return {"status": "ok", "service": "oresentinel-api", "version": settings.app_version}


@router.post("/queue/drain")
def drain_queue(
    db: Session = Depends(get_db),
    _: User = Depends(require_role(Role.ANALYST)),
) -> dict[str, object]:
    result = drain(db, limit=get_settings().queue_batch_size)
    return {"result": result.as_dict(), "health": collect(db)["queue"]}
