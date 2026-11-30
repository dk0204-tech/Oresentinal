from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.alerts.service import acknowledge, alert_summary
from app.core.db import get_db
from app.core.errors import InvalidInput, NotFound
from app.core.security import get_current_user, require_role
from app.models.entities import Alert, Role, User, utcnow
from app.queue.service import drain, receive

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("")
def list_alerts(
    state: str | None = None,
    days: int = 90,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    since = utcnow() - timedelta(days=max(1, min(days, 365)))
    stmt = select(Alert).where(Alert.created_at >= since)
    if state:
        stmt = stmt.where(Alert.state == state)
    rows = list(db.execute(stmt.order_by(Alert.created_at.desc()).limit(200)).scalars())
    return {
        "alerts": [
            {
                **alert_summary(a),
                "incident_code": a.incident.code if a.incident else None,
                "equipment": a.incident.equipment.code if a.incident and a.incident.equipment else None,
            }
            for a in rows
        ],
        "note": "Delivery states reflect the local test receiver only. No external transport is configured.",
    }


@router.post("/{alert_id}/acknowledge")
def acknowledge_alert(
    alert_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_role(Role.ANALYST)),
) -> dict[str, object]:
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise NotFound("Alert", alert_id)
    if alert.state not in {"DELIVERED", "ACKNOWLEDGED"}:
        raise InvalidInput(
            "Only a delivered alert can be acknowledged.",
            {"state": alert.state, "hint": "Dispatch the queue first."},
        )
    acknowledge(db, alert)
    db.commit()
    return {"alert": alert_summary(alert)}


@router.post("/dispatch")
def dispatch(
    db: Session = Depends(get_db),
    _: User = Depends(require_role(Role.ANALYST)),
) -> dict[str, object]:
    result = drain(db, limit=50)
    return {"result": result.as_dict()}


@router.post("/dev-receiver")
def dev_receiver(payload: dict, _: User = Depends(require_role(Role.ANALYST))) -> dict[str, object]:
    """Manual local test receiver. Records a receipt; never reaches a plant system."""
    receipt = receive(payload)
    return {
        "receipt": receipt,
        "notice": "Local test receiver receipt. This is not an industrial control integration.",
    }
