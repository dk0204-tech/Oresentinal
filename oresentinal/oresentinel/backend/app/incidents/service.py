"""Incident lifecycle, review and outcome records.

The permitted transition graph lives here and only here. Routes and the frontend ask
this service what is allowed; they never encode status rules themselves.
"""

from __future__ import annotations

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.alerts.service import acknowledge as acknowledge_alert
from app.alerts.service import create_for_incident
from app.core.errors import Forbidden, InvalidInput, NotFound
from app.core.security import ensure_role, user_from_request  # noqa: F401
from app.models.entities import (
    AuditRecord,
    CalibrationProfile,
    DataOrigin,
    DetectionCandidate,
    Incident,
    IncidentEvent,
    IncidentStatus,
    OutcomeRecord,
    Role,
    User,
    VerificationStatus,
    utcnow,
)
from app.risk.service import POLICY_VERSION

ALLOWED: dict[str, list[str]] = {
    IncidentStatus.DETECTED.value: [
        IncidentStatus.ALERTED.value,
        IncidentStatus.UNDER_REVIEW.value,
        IncidentStatus.CLOSED.value,
    ],
    IncidentStatus.ALERTED.value: [
        IncidentStatus.ACKNOWLEDGED.value,
        IncidentStatus.UNDER_REVIEW.value,
        IncidentStatus.CLOSED.value,
    ],
    IncidentStatus.ACKNOWLEDGED.value: [
        IncidentStatus.UNDER_REVIEW.value,
        IncidentStatus.RESOLVED.value,
        IncidentStatus.CLOSED.value,
    ],
    IncidentStatus.UNDER_REVIEW.value: [
        IncidentStatus.RESOLVED.value,
        IncidentStatus.CLOSED.value,
        IncidentStatus.ACKNOWLEDGED.value,
    ],
    IncidentStatus.RESOLVED.value: [IncidentStatus.CLOSED.value],
    IncidentStatus.CLOSED.value: [],
}

TRANSITION_LABELS = {
    IncidentStatus.ALERTED.value: "Alert raised",
    IncidentStatus.ACKNOWLEDGED.value: "Acknowledged by operator",
    IncidentStatus.UNDER_REVIEW.value: "Review started",
    IncidentStatus.RESOLVED.value: "Resolved",
    IncidentStatus.CLOSED.value: "Closed",
}


def next_codes(db: Session) -> str:
    year = utcnow().year
    count = db.execute(select(func.count(Incident.id))).scalar_one() or 0
    return f"INC-{year}-{count + 1:04d}"


def create_incident(
    db: Session,
    *,
    actor: User,
    equipment_id: int,
    candidate_id: int | None,
    title: str,
    summary: str = "",
    data_origin: DataOrigin | None = None,
) -> Incident:
    ensure_role(actor, Role.ANALYST)
    candidate = db.get(DetectionCandidate, candidate_id) if candidate_id else None
    if candidate_id and candidate is None:
        raise NotFound("Detection candidate", candidate_id)
    assessment = candidate.assessment if candidate else None
    if candidate is None:
        raise InvalidInput("An incident requires a detection candidate with an assessment.")
    if assessment is None:
        raise InvalidInput("Selected candidate has no risk assessment.")
    if candidate.run.equipment_id != equipment_id:
        raise InvalidInput("Candidate belongs to a different equipment profile.")

    origin = data_origin or DataOrigin(candidate.run.data_origin)
    incident = Incident(
        code=next_codes(db),
        equipment_id=equipment_id,
        candidate_id=candidate.id,
        assessment_id=assessment.id,
        status=IncidentStatus.DETECTED.value,
        risk_class=assessment.classification,
        title=title[:160],
        summary=summary,
        opened_by=actor.id,
        data_origin=origin.value,
        verification_status=VerificationStatus.UNVERIFIED.value,
    )
    db.add(incident)
    db.flush()
    db.add(
        IncidentEvent(
            incident_id=incident.id,
            event_type="DETECTED",
            to_status=IncidentStatus.DETECTED.value,
            note=f"Incident opened from detection {candidate.run.public_id}.",
            actor_id=actor.id,
            actor_label=actor.name,
            meta={
                "candidate_id": candidate.id,
                "run_public_id": candidate.run.public_id,
                "policy_version": assessment.policy_version,
                "classification": assessment.classification,
            },
        )
    )
    db.add(
        AuditRecord(
            actor_id=actor.id,
            action="incident.create",
            entity_type="incident",
            entity_id=str(incident.id),
            detail={"code": incident.code, "candidate_id": candidate.id},
        )
    )
    db.commit()
    db.refresh(incident)
    return incident


def allowed_transitions(incident: Incident) -> list[str]:
    return ALLOWED.get(incident.status, [])


def transition(
    db: Session,
    *,
    actor: User,
    incident: Incident,
    to_status: str,
    note: str = "",
    downtime_minutes: float | None = None,
    intervention: str = "",
    raise_alert: bool = True,
) -> Incident:
    ensure_role(actor, Role.ANALYST)
    if to_status not in ALLOWED:
        raise InvalidInput("Unknown incident status.", {"status": to_status})
    if to_status not in allowed_transitions(incident):
        raise InvalidInput(
            f"Cannot move an incident from {incident.status} to {to_status}.",
            {"from": incident.status, "allowed": allowed_transitions(incident)},
        )
    if to_status == IncidentStatus.CLOSED.value and incident.status == IncidentStatus.DETECTED.value and not note:
        raise InvalidInput("Closing an unreviewed detection requires a note explaining why.")

    from_status = incident.status
    now = utcnow()
    incident.status = to_status
    incident.updated_at = now

    if to_status == IncidentStatus.ALERTED.value:
        if raise_alert and not incident.alerts:
            create_for_incident(
                db,
                incident,
                data_origin=DataOrigin(incident.data_origin),
                note="Alert created by lifecycle transition DETECTED → ALERTED.",
            )
    elif to_status == IncidentStatus.ACKNOWLEDGED.value:
        incident.acknowledged_at = now
        for alert in incident.alerts:
            acknowledge_alert(db, alert)
    elif to_status == IncidentStatus.RESOLVED.value:
        incident.resolved_at = now
        if downtime_minutes is not None:
            if downtime_minutes < 0:
                raise InvalidInput("Recorded downtime cannot be negative.")
            db.add(
                OutcomeRecord(
                    incident_id=incident.id,
                    intervention=intervention or "Material removed / crusher returned to service.",
                    outcome_type="RESOLVED",
                    downtime_minutes=float(downtime_minutes),
                    records_by=actor.id,
                    data_origin=DataOrigin.OPERATOR_RECORDED.value,
                    verification_status=VerificationStatus.UNVERIFIED.value,
                    notes=note,
                )
            )
    elif to_status == IncidentStatus.CLOSED.value:
        incident.closed_at = now

    db.add(
        IncidentEvent(
            incident_id=incident.id,
            event_type="STATUS_CHANGE",
            from_status=from_status,
            to_status=to_status,
            note=note or TRANSITION_LABELS.get(to_status, "Status changed."),
            actor_id=actor.id,
            actor_label=actor.name,
            meta={"policy_version": POLICY_VERSION},
        )
    )
    db.add(
        AuditRecord(
            actor_id=actor.id,
            action="incident.transition",
            entity_type="incident",
            entity_id=str(incident.id),
            detail={"from": from_status, "to": to_status},
        )
    )
    db.commit()
    db.refresh(incident)
    return incident


def add_note(db: Session, *, actor: User, incident: Incident, note: str) -> IncidentEvent:
    ensure_role(actor, Role.ANALYST)
    if not note.strip():
        raise InvalidInput("A note cannot be empty.")
    event = IncidentEvent(
        incident_id=incident.id,
        event_type="NOTE",
        note=note.strip()[:2000],
        actor_id=actor.id,
        actor_label=actor.name,
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


def add_outcome(
    db: Session,
    *,
    actor: User,
    incident: Incident,
    intervention: str,
    outcome_type: str,
    downtime_minutes: float | None,
    notes: str,
) -> OutcomeRecord:
    ensure_role(actor, Role.ANALYST)
    if incident.status not in {
        IncidentStatus.ACKNOWLEDGED.value,
        IncidentStatus.UNDER_REVIEW.value,
        IncidentStatus.RESOLVED.value,
        IncidentStatus.CLOSED.value,
    }:
        raise InvalidInput("Record an acknowledgment or review before recording an outcome.")
    if downtime_minutes is not None and downtime_minutes < 0:
        raise InvalidInput("Recorded downtime cannot be negative.")
    record = OutcomeRecord(
        incident_id=incident.id,
        intervention=intervention,
        outcome_type=outcome_type,
        downtime_minutes=downtime_minutes,
        records_by=actor.id,
        data_origin=DataOrigin.OPERATOR_RECORDED.value,
        verification_status=VerificationStatus.UNVERIFIED.value,
        notes=notes,
    )
    db.add(record)
    db.add(
        IncidentEvent(
            incident_id=incident.id,
            event_type="OUTCOME_RECORDED",
            note=intervention or "Outcome recorded.",
            actor_id=actor.id,
            actor_label=actor.name,
            meta={"downtime_minutes": downtime_minutes, "outcome_type": outcome_type},
        )
    )
    db.commit()
    db.refresh(record)
    return record


def evidence_graph(db: Session, incident: Incident) -> dict[str, Any]:
    """Relationships that genuinely exist for this incident. Nothing inferred."""
    candidate = incident.candidate
    nodes: list[dict[str, Any]] = [
        {
            "id": f"incident:{incident.id}",
            "type": "incident",
            "label": incident.code,
            "subtitle": incident.title,
            "status": incident.status,
            "data_origin": incident.data_origin,
        }
    ]
    edges: list[dict[str, Any]] = []

    if candidate is not None:
        run = candidate.run
        nodes.append(
            {
                "id": f"run:{run.id}",
                "type": "detection_run",
                "label": run.public_id,
                "subtitle": f"{run.algorithm} · {run.model_version}",
                "status": run.status,
                "data_origin": run.data_origin,
            }
        )
        edges.append({"from": f"run:{run.id}", "to": f"incident:{incident.id}", "label": "observed in"})
        nodes.append(
            {
                "id": f"candidate:{candidate.id}",
                "type": "candidate",
                "label": f"Candidate #{candidate.index + 1}",
                "subtitle": (
                    f"{candidate.size_mm:.0f} mm" if candidate.size_mm else "pixel measurement only"
                ),
                "status": candidate.measurement_status,
                "data_origin": run.data_origin,
            }
        )
        edges.append(
            {"from": f"candidate:{candidate.id}", "to": f"run:{run.id}", "label": "detected in"}
        )
        if candidate.assessment is not None:
            assessment = candidate.assessment
            nodes.append(
                {
                    "id": f"assessment:{assessment.id}",
                    "type": "assessment",
                    "label": f"Risk {assessment.classification.replace('_', ' ')}",
                    "subtitle": assessment.policy_version,
                    "status": assessment.measurement_status,
                    "data_origin": assessment.data_origin,
                }
            )
            edges.append(
                {
                    "from": f"assessment:{assessment.id}",
                    "to": f"candidate:{candidate.id}",
                    "label": "assessed",
                }
            )
            edges.append(
                {
                    "from": f"assessment:{assessment.id}",
                    "to": f"incident:{incident.id}",
                    "label": "classified as",
                }
            )
        calibration = (
            db.get(CalibrationProfile, candidate.calibration_profile_id)
            if candidate.calibration_profile_id
            else None
        )
        if calibration is not None:
            nodes.append(
                {
                    "id": f"calibration:{calibration.id}",
                    "type": "calibration",
                    "label": calibration.code,
                    "subtitle": calibration.verification_status.replace("_", " ").lower(),
                    "status": calibration.verification_status,
                    "data_origin": calibration.data_origin,
                }
            )
            edges.append(
                {
                    "from": f"calibration:{calibration.id}",
                    "to": f"assessment:{assessment.id}" if candidate.assessment else f"candidate:{candidate.id}",
                    "label": "scaled",
                }
            )

    for alert in incident.alerts:
        nodes.append(
            {
                "id": f"alert:{alert.id}",
                "type": "alert",
                "label": f"Alert {alert.channel}",
                "subtitle": alert.state.replace("_", " ").lower(),
                "status": alert.state,
                "data_origin": alert.data_origin,
            }
        )
        edges.append({"from": f"alert:{alert.id}", "to": f"incident:{incident.id}", "label": "raised for"})

    for outcome in incident.outcomes:
        nodes.append(
            {
                "id": f"outcome:{outcome.id}",
                "type": "outcome",
                "label": outcome.outcome_type.replace("_", " ").title(),
                "subtitle": (
                    f"{outcome.downtime_minutes:g} min downtime"
                    if outcome.downtime_minutes is not None
                    else "no downtime recorded"
                ),
                "status": outcome.verification_status,
                "data_origin": outcome.data_origin,
            }
        )
        edges.append(
            {"from": f"outcome:{outcome.id}", "to": f"incident:{incident.id}", "label": "recorded for"}
        )

    return {"nodes": nodes, "edges": edges}
