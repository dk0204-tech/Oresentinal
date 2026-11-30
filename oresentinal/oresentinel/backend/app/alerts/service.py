"""Alert records.

An alert row is a record of intent and transport attempt, not proof of receipt. Only a
receiver receipt promotes an alert to DELIVERED. The prototype transport is an
in-process local test receiver; it is not an industrial control or SCADA interface and
is labelled as such everywhere it appears.
"""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.entities import Alert, AlertState, DataOrigin, Incident, QueuedEvent, VerificationStatus, utcnow
from app.queue.service import LOCAL_RECEIVER, enqueue

CHANNEL_LABEL = "Local test receiver"


def create_for_incident(
    db: Session,
    incident: Incident,
    *,
    data_origin: DataOrigin = DataOrigin.SIMULATED,
    note: str = "",
) -> tuple[Alert, QueuedEvent]:
    alert = Alert(
        incident_id=incident.id,
        candidate_id=incident.candidate_id,
        channel=LOCAL_RECEIVER,
        destination="In-process local test receiver (no external transport)",
        state=AlertState.CREATED.value,
        data_origin=data_origin.value,
        verification_status=VerificationStatus.UNVERIFIED.value,
        evidence={"note": note or "Alert created by the incident lifecycle."},
    )
    db.add(alert)
    db.flush()

    event = enqueue(
        db,
        event_type="alert.dispatch",
        payload={
            "alert_id": alert.id,
            "incident_code": incident.code,
            "equipment": incident.equipment.code if incident.equipment else "",
            "risk_class": incident.risk_class,
            "created_at": utcnow().isoformat(),
        },
        destination=LOCAL_RECEIVER,
        event_uid=f"alert-{alert.id}",
        max_attempts=get_settings().queue_max_attempts,
    )
    alert.state = AlertState.QUEUED.value
    alert.queued_at = utcnow()
    db.flush()
    return alert, event


def acknowledge(db: Session, alert: Alert) -> Alert:
    if alert.state == AlertState.DELIVERED.value:
        alert.state = AlertState.ACKNOWLEDGED.value
        alert.acknowledged_at = utcnow()
        db.flush()
    return alert


def alert_summary(alert: Alert) -> dict[str, object]:
    return {
        "id": alert.id,
        "channel": alert.channel,
        "destination": alert.destination,
        "state": alert.state,
        "created_at": alert.created_at.isoformat(),
        "queued_at": alert.queued_at.isoformat() if alert.queued_at else None,
        "sent_at": alert.sent_at.isoformat() if alert.sent_at else None,
        "acknowledged_at": alert.acknowledged_at.isoformat() if alert.acknowledged_at else None,
        "delivery_latency_ms": alert.delivery_latency_ms,
        "receipt_id": alert.receipt_id,
        "failure_reason": alert.failure_reason,
        "evidence": alert.evidence,
        "data_origin": alert.data_origin,
        "verification_status": alert.verification_status,
    }
