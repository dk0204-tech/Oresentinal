"""Workspace utilities: settings, notifications, audit, protected media, demo reset."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import get_db
from app.core.errors import InvalidInput
from app.core.security import get_current_user, require_role
from app.media.service import resolve_media
from app.models.entities import (
    Alert,
    AuditRecord,
    HealthObservation,
    Incident,
    QueuedEvent,
    Role,
    SettingRecord,
    User,
    utcnow,
)
from app.schemas.requests import DemoResetRequest, SettingsUpdate

router = APIRouter(tags=["workspace"])

DEFAULT_SETTINGS: dict[str, Any] = {
    "detection": {
        "default_algorithm": "classical_contour_v1",
        "show_overlays_by_default": True,
        "overlay_opacity": 0.55,
        "require_calibration_for_incident": True,
    },
    "analytics": {
        "default_days": 30,
        "default_environment": "ALL",
        "alert_target_seconds": 120,
    },
    "interface": {
        "sidebar_expanded": True,
        "graphics_quality": "BALANCED",
        "reduce_motion": False,
    },
    "demo_mode": True,
}


def _load_settings(db: Session) -> dict[str, Any]:
    merged = {key: dict(value) if isinstance(value, dict) else value for key, value in DEFAULT_SETTINGS.items()}
    rows = list(db.execute(select(SettingRecord)).scalars())
    for row in rows:
        if isinstance(row.value, dict) and isinstance(merged.get(row.key), dict):
            merged[row.key].update(row.value)
        else:
            merged[row.key] = row.value
    return merged


@router.get("/settings")
def read_settings(
    db: Session = Depends(get_db), _: User = Depends(get_current_user)
) -> dict[str, object]:
    settings = get_settings()
    return {
        "settings": _load_settings(db),
        "integrations": {
            "copilot": {
                "configured": settings.copilot_configured,
                "model": settings.copilot_model,
                "base_url_kind": "openai-compatible",
                "note": "Credentials are read from the backend environment and never sent to the browser.",
            },
            "local_test_receiver": {
                "configured": True,
                "note": "In-process receiver for alert receipts. Not a SCADA or plant integration.",
            },
            "plant_cameras": {
                "configured": False,
                "note": "Not implemented. Analysis is limited to uploaded files.",
            },
        },
        "limits": {
            "max_upload_mb": settings.max_upload_bytes // (1024 * 1024),
            "max_image_pixels": settings.max_image_pixels,
            "max_video_frames": settings.max_video_frames,
        },
    }


@router.patch("/settings")
def update_settings(
    payload: SettingsUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_role(Role.ADMINISTRATOR)),
) -> dict[str, object]:
    updates = payload.model_dump(exclude_none=True)
    if not updates:
        raise InvalidInput("No settings supplied.")
    before = _load_settings(db)
    for key, value in updates.items():
        if key not in DEFAULT_SETTINGS:
            raise InvalidInput(f"Unknown settings section '{key}'.")
        row = db.get(SettingRecord, key)
        if row is None:
            row = SettingRecord(key=key, value=value, updated_by=actor.id)
            db.add(row)
        else:
            row.value = value
            row.updated_by = actor.id
            row.updated_at = utcnow()
    db.add(
        AuditRecord(
            actor_id=actor.id,
            action="settings.update",
            entity_type="settings",
            entity_id=",".join(updates),
            detail={"before": before, "after": updates},
        )
    )
    db.commit()
    return {"settings": _load_settings(db)}


@router.get("/audit")
def audit_log(
    limit: int = 50,
    db: Session = Depends(get_db),
    _: User = Depends(require_role(Role.ADMINISTRATOR)),
) -> dict[str, object]:
    rows = list(
        db.execute(select(AuditRecord).order_by(AuditRecord.created_at.desc()).limit(min(limit, 200))).scalars()
    )
    return {
        "records": [
            {
                "id": r.id,
                "actor_id": r.actor_id,
                "action": r.action,
                "entity_type": r.entity_type,
                "entity_id": r.entity_id,
                "detail": r.detail,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }


@router.get("/notifications")
def notifications(
    db: Session = Depends(get_db), _: User = Depends(get_current_user)
) -> dict[str, object]:
    items: list[dict[str, Any]] = []
    pending = list(
        db.execute(
            select(Incident)
            .where(Incident.status.in_(["DETECTED", "ALERTED", "ACKNOWLEDGED"]))
            .order_by(Incident.opened_at.desc())
            .limit(5)
        ).scalars()
    )
    for incident in pending:
        items.append(
            {
                "id": f"incident-{incident.id}",
                "kind": "review",
                "severity": "warning" if incident.risk_class == "HIGH" else "info",
                "title": f"{incident.code} needs review",
                "detail": incident.title,
                "href": f"/incidents/{incident.code}",
                "at": incident.opened_at.isoformat(),
            }
        )
    unverified = list(
        db.execute(
            select(Alert).where(Alert.state.in_(["QUEUED", "FAILED", "DELIVERY_UNVERIFIED"])).limit(5)
        ).scalars()
    )
    for alert in unverified:
        items.append(
            {
                "id": f"alert-{alert.id}",
                "kind": "alert",
                "severity": "critical" if alert.state == "FAILED" else "warning",
                "title": f"Alert {alert.state.replace('_', ' ').lower()}",
                "detail": alert.incident.code if alert.incident else "Alert record",
                "href": "/system-health",
                "at": alert.created_at.isoformat(),
            }
        )
    dead = list(db.execute(select(QueuedEvent).where(QueuedEvent.state == "DEAD")).scalars())
    if dead:
        items.append(
            {
                "id": "queue-dead",
                "kind": "queue",
                "severity": "critical",
                "title": f"{len(dead)} event(s) in dead letter",
                "detail": "Local event queue",
                "href": "/system-health",
                "at": dead[0].created_at.isoformat(),
            }
        )
    degraded = list(
        db.execute(
            select(HealthObservation)
            .where(HealthObservation.status.in_(["DEGRADED", "OFFLINE"]))
            .order_by(HealthObservation.checked_at.desc())
            .limit(3)
        ).scalars()
    )
    for observation in degraded:
        items.append(
            {
                "id": f"health-{observation.id}",
                "kind": "health",
                "severity": "warning",
                "title": f"{observation.service} {observation.status.lower()}",
                "detail": observation.detail,
                "href": "/system-health",
                "at": observation.checked_at.isoformat(),
            }
        )
    items.sort(key=lambda item: item["at"], reverse=True)
    return {"notifications": items[:8], "count": len(items)}


@router.post("/demo/reset")
def reset_demo(
    payload: DemoResetRequest,
    db: Session = Depends(get_db),
    actor: User = Depends(require_role(Role.ADMINISTRATOR)),
) -> dict[str, object]:
    from app.seed import reset_demo_data

    result = reset_demo_data(db)
    db.add(
        AuditRecord(
            actor_id=actor.id,
            action="demo.reset",
            entity_type="demo",
            entity_id="all",
            detail=result,
        )
    )
    db.commit()
    return {"result": result, "notice": "Only records marked DEMO were replaced."}


@router.get("/media/{path:path}")
def media(path: str, _: User = Depends(get_current_user)) -> FileResponse:
    resolved = resolve_media(path)
    suffix = resolved.suffix.lower()
    media_type = {
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".webp": "image/webp",
        ".mp4": "video/mp4",
        ".mov": "video/quicktime",
        ".webm": "video/webm",
    }.get(suffix)
    if media_type is None:
        raise InvalidInput("Unsupported media type.")
    return FileResponse(
        resolved,
        media_type=media_type,
        headers={"Cache-Control": "private, max-age=3600"},
    )
