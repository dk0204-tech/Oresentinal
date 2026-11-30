"""Real health checks plus recorded history.

No synthetic telemetry: each runtime status below comes from an executed check. Services
that are not configured report NOT CONFIGURED, never HEALTHY. Historical charts use
recorded observations only.
"""

from __future__ import annotations

import time
from datetime import timedelta
from typing import Any

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.entities import HealthObservation, Incident, QueuedEvent, utcnow
from app.queue.service import queue_stats


def _record(db: Session, service: str, status: str, latency: float | None, detail: str, version: str = "", source: str = "runtime") -> None:
    db.add(
        HealthObservation(
            service=service,
            status=status,
            latency_ms=latency,
            detail=detail,
            version=version,
            source=source,
        )
    )


def collect(db: Session) -> dict[str, Any]:
    settings = get_settings()
    started = time.perf_counter()
    services: list[dict[str, Any]] = []

    db_started = time.perf_counter()
    try:
        db.execute(text("SELECT 1")).scalar_one()
        db_latency = round((time.perf_counter() - db_started) * 1000, 2)
        db_status = "HEALTHY"
        db_detail = "SQLite responding (WAL)."
        _record(db, "database", db_status, db_latency, db_detail, "sqlite")
    except Exception as exc:  # noqa: BLE001
        db_latency = None
        db_status = "OFFLINE"
        db_detail = f"Database check failed: {exc}"
        _record(db, "database", db_status, None, db_detail, "sqlite")

    engine_latency: float | None = None
    engine_status = "HEALTHY"
    engine_detail = "OpenCV baseline loaded; candidate pipeline available."
    try:
        import cv2  # noqa: F401
        import numpy as np

        from app.detection.engine import detect

        probe_started = time.perf_counter()
        probe = np.full((96, 96, 3), 90, dtype=np.uint8)
        ok, buffer = cv2.imencode(".png", probe)
        if not ok:
            raise RuntimeError("could not encode probe")
        outcome = detect(buffer.tobytes(), require_adequate_quality=False)
        engine_latency = round((time.perf_counter() - probe_started) * 1000, 2)
        engine_detail = (
            f"Probe run returned {outcome.status} with {len(outcome.candidates)} candidate(s)."
        )
    except Exception as exc:  # noqa: BLE001
        engine_status = "DEGRADED"
        engine_detail = f"Detection engine probe failed: {exc}"
    _record(db, "detection_worker", engine_status, engine_latency, engine_detail, "baseline-1.0.0")

    stats = queue_stats(db)
    queue_status = "HEALTHY"
    if stats["dead"] > 0:
        queue_status = "DEGRADED"
    if stats["pending"] > 50:
        queue_status = "DEGRADED"
    queue_detail = (
        f"{stats['pending']} pending, {stats['retry']} retry, {stats['dead']} dead letter, "
        f"{stats['synced']} synchronised."
    )
    _record(db, "event_queue", queue_status, None, queue_detail, "queue-1.0.0")

    provider_status = "HEALTHY" if settings.copilot_configured else "NOT_CONFIGURED"
    provider_detail = (
        "OpenAI-compatible provider configured."
        if settings.copilot_configured
        else "No LLM provider configured. Deterministic local summaries are available."
    )
    _record(db, "copilot_provider", provider_status, None, provider_detail, settings.copilot_model)

    last_incident = db.execute(select(Incident).order_by(Incident.opened_at.desc())).scalars().first()
    sync_status = "SIMULATED"
    sync_detail = (
        "Local test receiver only. No external synchronisation destination is configured."
    )
    _record(db, "sync_destination", sync_status, None, sync_detail, "local-test-receiver")

    db.commit()

    api_latency = round((time.perf_counter() - started) * 1000, 2)

    services = [
        {
            "id": "frontend",
            "name": "Workspace frontend",
            "kind": "client",
            "status": "HEALTHY",
            "detail": "This interface is serving the request; the browser reports its own build version.",
            "latency_ms": None,
            "last_check": utcnow().isoformat(),
            "source": "self-report",
            "version": settings.app_version,
            "configured": True,
        },
        {
            "id": "api",
            "name": "Backend API",
            "kind": "service",
            "status": "HEALTHY",
            "detail": f"FastAPI responding in {api_latency} ms.",
            "latency_ms": api_latency,
            "last_check": utcnow().isoformat(),
            "source": "runtime",
            "version": settings.app_version,
            "configured": True,
        },
        {
            "id": "database",
            "name": "Database",
            "kind": "storage",
            "status": db_status,
            "detail": db_detail,
            "latency_ms": db_latency,
            "last_check": utcnow().isoformat(),
            "source": "runtime",
            "version": "SQLite / SQLAlchemy 2",
            "configured": True,
        },
        {
            "id": "detection_worker",
            "name": "Detection worker",
            "kind": "service",
            "status": engine_status,
            "detail": engine_detail,
            "latency_ms": engine_latency,
            "last_check": utcnow().isoformat(),
            "source": "runtime",
            "version": "baseline-1.0.0",
            "configured": True,
        },
        {
            "id": "event_queue",
            "name": "Local event queue",
            "kind": "queue",
            "status": queue_status,
            "detail": queue_detail,
            "latency_ms": None,
            "last_check": utcnow().isoformat(),
            "source": "runtime",
            "version": "queue-1.0.0",
            "configured": True,
            "depth": stats["pending"] + stats["retry"],
        },
        {
            "id": "data_sources",
            "name": "Material sources",
            "kind": "source",
            "status": "SIMULATED",
            "detail": "No plant camera connected. Uploads and imported files only.",
            "latency_ms": None,
            "last_check": None,
            "source": "configuration",
            "version": "",
            "configured": False,
        },
        {
            "id": "sync_destination",
            "name": "Synchronisation destination",
            "kind": "integration",
            "status": sync_status,
            "detail": sync_detail,
            "latency_ms": None,
            "last_check": utcnow().isoformat(),
            "source": "runtime",
            "version": "local-test-receiver",
            "configured": False,
        },
        {
            "id": "copilot_provider",
            "name": "AI provider",
            "kind": "integration",
            "status": provider_status,
            "detail": provider_detail,
            "latency_ms": None,
            "last_check": utcnow().isoformat(),
            "source": "configuration",
            "version": settings.copilot_model if settings.copilot_configured else "",
            "configured": settings.copilot_configured,
        },
    ]

    return {
        "checked_at": utcnow().isoformat(),
        "overall": _overall(services),
        "services": services,
        "queue": stats,
        "last_incident_at": last_incident.opened_at.isoformat() if last_incident else None,
        "history": history(db, hours=72),
        "environment": {
            "database_url_kind": "sqlite",
            "auto_create_schema": settings.auto_create_schema,
            "copilot_configured": settings.copilot_configured,
        },
    }


def _overall(services: list[dict[str, Any]]) -> str:
    statuses = [s["status"] for s in services if s["configured"]]
    if any(s == "OFFLINE" for s in statuses):
        return "DEGRADED"
    if any(s == "DEGRADED" for s in statuses):
        return "DEGRADED"
    return "HEALTHY"


def history(db: Session, hours: int = 72) -> list[dict[str, Any]]:
    since = utcnow() - timedelta(hours=max(1, min(hours, 24 * 30)))
    rows = list(
        db.execute(
            select(HealthObservation)
            .where(HealthObservation.checked_at >= since)
            .order_by(HealthObservation.checked_at)
        ).scalars().all()
    )
    buckets: dict[str, dict[str, dict[str, Any]]] = {}
    for row in rows:
        hour = row.checked_at.replace(minute=0, second=0, microsecond=0).isoformat()
        bucket = buckets.setdefault(hour, {})
        entry = bucket.setdefault(
            row.service,
            {"service": row.service, "checks": 0, "healthy": 0, "degraded": 0, "offline": 0, "latency_total": 0.0, "latency_n": 0},
        )
        entry["checks"] += 1
        if row.status == "HEALTHY":
            entry["healthy"] += 1
        elif row.status == "DEGRADED":
            entry["degraded"] += 1
        elif row.status == "OFFLINE":
            entry["offline"] += 1
        if row.latency_ms is not None:
            entry["latency_total"] += row.latency_ms
            entry["latency_n"] += 1

    series = []
    for hour in sorted(buckets):
        for service, entry in buckets[hour].items():
            series.append(
                {
                    "hour": hour,
                    "service": service,
                    "checks": entry["checks"],
                    "healthy": entry["healthy"],
                    "degraded": entry["degraded"],
                    "offline": entry["offline"],
                    "success_percent": round(100.0 * entry["healthy"] / entry["checks"], 1),
                    "mean_latency_ms": round(entry["latency_total"] / entry["latency_n"], 2)
                    if entry["latency_n"]
                    else None,
                }
            )
    return series


def latest_health(db: Session) -> dict[str, Any]:
    return collect(db)
