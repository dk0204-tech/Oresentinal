"""Durable local event queue.

State lives in SQLite, so pending work survives a restart. Delivery is attempted
against the in-process local test receiver, which writes a receipt with a real
timestamp. An event is only `synced` when that receipt exists; nothing is marked
delivered because it left the queue.
"""

from __future__ import annotations

import secrets
from dataclasses import dataclass
from datetime import timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.entities import Alert, AlertState, QueuedEvent, VerificationStatus, utcnow

LOCAL_RECEIVER = "local-test-receiver"
RECEIPTS: list[dict[str, Any]] = []


@dataclass
class DrainResult:
    attempted: int
    delivered: int
    failed: int
    pending: int

    def as_dict(self) -> dict[str, int]:
        return {
            "attempted": self.attempted,
            "delivered": self.delivered,
            "failed": self.failed,
            "pending": self.pending,
        }


def enqueue(
    db: Session,
    *,
    event_type: str,
    payload: dict[str, Any],
    destination: str = LOCAL_RECEIVER,
    event_uid: str | None = None,
    max_attempts: int = 4,
) -> QueuedEvent:
    uid = event_uid or f"evt_{secrets.token_hex(8)}"
    existing = db.execute(select(QueuedEvent).where(QueuedEvent.event_uid == uid)).scalar_one_or_none()
    if existing is not None:
        return existing
    event = QueuedEvent(
        event_uid=uid,
        event_type=event_type,
        payload=payload,
        destination=destination,
        state="PENDING",
        max_attempts=max_attempts,
        next_attempt_at=utcnow(),
    )
    db.add(event)
    db.flush()
    return event


def receive(payload: dict[str, Any], *, channel: str = LOCAL_RECEIVER) -> dict[str, Any]:
    """Local test receiver. Records the receipt it actually produced."""
    receipt = {
        "receipt_id": f"rcpt_{secrets.token_hex(6)}",
        "received_at": utcnow().isoformat(),
        "channel": channel,
        "event": payload.get("event_type", "unknown"),
        "acknowledged": True,
    }
    RECEIPTS.append(receipt)
    return receipt


def _deliver(db: Session, event: QueuedEvent) -> None:
    if event.payload.get("force_fail"):
        raise RuntimeError("Local receiver unavailable (simulated transport failure).")
    receipt = receive({**event.payload, "event_type": event.event_type})
    event.state = "SENT"
    event.synced = True
    event.sync_receipt = receipt
    event.sent_at = utcnow()
    event.last_error = None

    alert_id = event.payload.get("alert_id")
    if alert_id:
        alert = db.get(Alert, int(alert_id))
        if alert is not None:
            now = utcnow()
            alert.state = AlertState.DELIVERED.value
            alert.sent_at = now
            alert.receipt_id = receipt["receipt_id"]
            alert.evidence = {
                "receiver": LOCAL_RECEIVER,
                "receipt": receipt,
                "note": "Delivered to the in-process local test receiver. No external transport was used.",
            }
            alert.verification_status = VerificationStatus.VERIFIED.value
            reference = alert.queued_at or alert.created_at
            alert.delivery_latency_ms = round(max(0.0, (now - reference).total_seconds() * 1000), 2)


def drain(db: Session, limit: int = 20) -> DrainResult:
    now = utcnow()
    rows = (
        db.execute(
            select(QueuedEvent)
            .where(
                QueuedEvent.state.in_(["PENDING", "RETRY"]),
                QueuedEvent.synced.is_(False),
            )
            .order_by(QueuedEvent.created_at)
            .limit(limit)
        )
        .scalars()
        .all()
    )
    attempted = delivered = failed = 0
    for event in rows:
        if event.next_attempt_at is not None and event.next_attempt_at > now:
            continue
        attempted += 1
        event.attempts += 1
        try:
            _deliver(db, event)
            delivered += 1
        except Exception as exc:  # noqa: BLE001 - recorded, not swallowed
            failed += 1
            event.last_error = str(exc)
            if event.attempts >= event.max_attempts:
                event.state = "DEAD"
                event.next_attempt_at = None
            else:
                event.state = "RETRY"
                event.next_attempt_at = utcnow() + timedelta(seconds=min(300, 15 * (2 ** event.attempts)))
                alert_id = event.payload.get("alert_id")
                if alert_id:
                    alert = db.get(Alert, int(alert_id))
                    if alert is not None and alert.state != AlertState.DELIVERED.value:
                        alert.state = AlertState.FAILED.value
                        alert.failure_reason = str(exc)
    db.commit()

    pending = (
        db.execute(
            select(QueuedEvent).where(QueuedEvent.state.in_(["PENDING", "RETRY"]))
        )
        .scalars()
        .all()
    )
    return DrainResult(attempted=attempted, delivered=delivered, failed=failed, pending=len(pending))


def queue_stats(db: Session) -> dict[str, int]:
    rows = db.execute(select(QueuedEvent)).scalars().all()
    stats = {"pending": 0, "retry": 0, "sent": 0, "dead": 0, "synced": 0, "total": len(rows)}
    for row in rows:
        key = row.state.lower()
        if key in stats:
            stats[key] += 1
        if row.synced:
            stats["synced"] += 1
    return stats
