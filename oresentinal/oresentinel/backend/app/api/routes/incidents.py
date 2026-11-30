from __future__ import annotations

from datetime import date, datetime, time, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import NotFound
from app.core.security import get_current_user, require_role
from app.incidents.service import (
    add_note,
    add_outcome,
    allowed_transitions,
    create_incident,
    evidence_graph,
    transition,
)
from app.models.entities import Incident, Role, User, utcnow
from app.schemas.requests import (
    IncidentCreate,
    NoteRequest,
    OutcomeRequest,
    TransitionRequest,
)
from app.schemas.serializers import incident_detail_payload, incident_summary_payload

router = APIRouter(prefix="/incidents", tags=["incidents"])


def get_incident(db: Session, code: str) -> Incident:
    incident = db.execute(select(Incident).where(Incident.code == code)).scalar_one_or_none()
    if incident is None and code.isdigit():
        incident = db.get(Incident, int(code))
    if incident is None:
        raise NotFound("Incident", code)
    return incident


@router.get("")
def list_incidents(
    q: str | None = None,
    equipment_id: int | None = None,
    risk: str | None = None,
    status: str | None = None,
    origin: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    sort: Literal["opened_desc", "opened_asc", "code_asc", "risk_desc"] = "opened_desc",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    conditions = []
    if q:
        pattern = f"%{q.strip()}%"
        conditions.append(or_(Incident.code.ilike(pattern), Incident.title.ilike(pattern)))
    if equipment_id:
        conditions.append(Incident.equipment_id == equipment_id)
    if risk:
        conditions.append(Incident.risk_class == risk)
    if status:
        conditions.append(Incident.status == status)
    if origin:
        conditions.append(Incident.data_origin == origin)
    if date_from:
        conditions.append(Incident.opened_at >= datetime.combine(date_from, time.min))
    if date_to:
        conditions.append(Incident.opened_at <= datetime.combine(date_to, time.max))

    total = db.execute(select(func.count(Incident.id)).where(*conditions)).scalar_one()
    order = {
        "opened_desc": Incident.opened_at.desc(),
        "opened_asc": Incident.opened_at.asc(),
        "code_asc": Incident.code.asc(),
        "risk_desc": Incident.opened_at.desc(),
    }[sort]
    rows = list(
        db.execute(
            select(Incident)
            .where(*conditions)
            .order_by(order)
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).scalars()
    )
    counts = {
        "total": db.execute(select(func.count(Incident.id))).scalar_one(),
        "open": db.execute(
            select(func.count(Incident.id)).where(
                Incident.status.in_(["DETECTED", "ALERTED", "ACKNOWLEDGED", "UNDER_REVIEW"])
            )
        ).scalar_one(),
        "pending_review": db.execute(
            select(func.count(Incident.id)).where(
                Incident.status.in_(["DETECTED", "ALERTED", "ACKNOWLEDGED"])
            )
        ).scalar_one(),
        "closed": db.execute(
            select(func.count(Incident.id)).where(Incident.status == "CLOSED")
        ).scalar_one(),
    }
    return {
        "incidents": [incident_summary_payload(i) for i in rows],
        "page": page,
        "page_size": page_size,
        "total": total,
        "pages": max(1, (total + page_size - 1) // page_size),
        "counts": counts,
    }


@router.post("", status_code=201)
def create(
    payload: IncidentCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_role(Role.ANALYST)),
) -> dict[str, object]:
    incident = create_incident(
        db,
        actor=actor,
        equipment_id=payload.equipment_id,
        candidate_id=payload.candidate_id,
        title=payload.title,
        summary=payload.summary,
    )
    return {
        "incident": incident_detail_payload(
            incident,
            allowed=allowed_transitions(incident),
            graph=evidence_graph(db, incident),
        )
    }


@router.get("/{code}")
def detail(
    code: str,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    incident = get_incident(db, code)
    return {
        "incident": incident_detail_payload(
            incident,
            allowed=allowed_transitions(incident),
            graph=evidence_graph(db, incident),
        )
    }


@router.post("/{code}/transition")
def change_status(
    code: str,
    payload: TransitionRequest,
    db: Session = Depends(get_db),
    actor: User = Depends(require_role(Role.ANALYST)),
) -> dict[str, object]:
    incident = get_incident(db, code)
    transition(
        db,
        actor=actor,
        incident=incident,
        to_status=payload.to_status,
        note=payload.note,
        downtime_minutes=payload.downtime_minutes,
        intervention=payload.intervention,
        raise_alert=payload.raise_alert,
    )
    return {
        "incident": incident_detail_payload(
            incident,
            allowed=allowed_transitions(incident),
            graph=evidence_graph(db, incident),
        )
    }


@router.post("/{code}/notes")
def note(
    code: str,
    payload: NoteRequest,
    db: Session = Depends(get_db),
    actor: User = Depends(require_role(Role.ANALYST)),
) -> dict[str, object]:
    incident = get_incident(db, code)
    add_note(db, actor=actor, incident=incident, note=payload.note)
    return {
        "incident": incident_detail_payload(
            incident,
            allowed=allowed_transitions(incident),
            graph=evidence_graph(db, incident),
        )
    }


@router.post("/{code}/outcomes")
def outcome(
    code: str,
    payload: OutcomeRequest,
    db: Session = Depends(get_db),
    actor: User = Depends(require_role(Role.ANALYST)),
) -> dict[str, object]:
    incident = get_incident(db, code)
    add_outcome(
        db,
        actor=actor,
        incident=incident,
        intervention=payload.intervention,
        outcome_type=payload.outcome_type,
        downtime_minutes=payload.downtime_minutes,
        notes=payload.notes,
    )
    return {
        "incident": incident_detail_payload(
            incident,
            allowed=allowed_transitions(incident),
            graph=evidence_graph(db, incident),
        )
    }
