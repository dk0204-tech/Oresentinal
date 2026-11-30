from __future__ import annotations

from sqlalchemy import select

from app.core.db import SessionLocal
from app.models.entities import Alert, AlertState, QueuedEvent
from app.queue.service import LOCAL_RECEIVER, drain, enqueue, queue_stats


def test_duplicate_events_are_collapsed(db):
    first = enqueue(db, event_type="alert.dispatch", payload={"alert_id": None}, event_uid="dup-1")
    second = enqueue(db, event_type="alert.dispatch", payload={"alert_id": None}, event_uid="dup-1")
    db.commit()
    assert first.id == second.id
    assert len(list(db.execute(select(QueuedEvent)).scalars())) == 1


def test_failed_delivery_is_retried_then_dead_lettered(db):
    event = enqueue(
        db,
        event_type="alert.dispatch",
        payload={"force_fail": True},
        event_uid="fail-1",
        max_attempts=2,
    )
    db.commit()
    first = drain(db, limit=5)
    assert first.failed == 1
    db.refresh(event)
    assert event.state == "RETRY"
    assert event.attempts == 1
    assert event.last_error
    assert event.synced is False

    # make the retry due immediately, then fail again -> dead letter
    event.next_attempt_at = None
    db.commit()
    second = drain(db, limit=5)
    assert second.failed == 1
    db.refresh(event)
    assert event.state == "DEAD"
    assert event.attempts == 2
    assert event.synced is False


def test_successful_delivery_requires_a_receipt(db):
    event = enqueue(db, event_type="alert.dispatch", payload={"alert_id": None}, event_uid="ok-1")
    db.commit()
    drain(db, limit=5)
    db.refresh(event)
    assert event.state == "SENT"
    assert event.synced is True
    assert event.sync_receipt["receipt_id"].startswith("rcpt_")
    assert event.sent_at is not None


def test_queue_survives_a_new_session_and_drains(db):
    enqueue(db, event_type="alert.dispatch", payload={"alert_id": None}, event_uid="restart-1")
    enqueue(db, event_type="alert.dispatch", payload={"alert_id": None}, event_uid="restart-2")
    db.commit()
    stats = queue_stats(db)
    assert stats["pending"] >= 2

    db.close()
    with SessionLocal() as fresh:
        stats = queue_stats(fresh)
        assert stats["pending"] >= 2
        result = drain(fresh, limit=10)
        assert result.delivered >= 2
        stats = queue_stats(fresh)
        assert stats["pending"] == 0
        assert stats["synced"] >= 2


def test_alert_latency_comes_from_the_receipt(db):
    alert = Alert(
        channel=LOCAL_RECEIVER,
        destination="in-process",
        state=AlertState.QUEUED.value,
        data_origin="SIMULATED",
    )
    db.add(alert)
    db.commit()
    enqueue(db, event_type="alert.dispatch", payload={"alert_id": alert.id}, event_uid=f"alert-{alert.id}")
    db.commit()
    drain(db, limit=5)
    db.refresh(alert)
    assert alert.state == AlertState.DELIVERED.value
    assert alert.receipt_id
    assert alert.delivery_latency_ms is not None and alert.delivery_latency_ms >= 0
