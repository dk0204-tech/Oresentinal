"""Equipment, material sources, calibration profiles and application metadata."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.calibration.service import validate_profile_numbers
from app.core.config import get_settings
from app.core.db import get_db
from app.core.errors import InvalidInput, NotFound
from app.core.security import get_current_user, require_role
from app.models.entities import (
    AuditRecord,
    CalibrationProfile,
    DataOrigin,
    EquipmentProfile,
    MaterialSource,
    Role,
    User,
)
from app.risk.service import validate_thresholds
from app.schemas.requests import CalibrationCreate, EquipmentUpdate
from app.schemas.serializers import calibration_payload, equipment_payload, source_payload

router = APIRouter(tags=["plant"])


@router.get("/meta")
def meta(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict[str, object]:
    settings = get_settings()
    equipment_count = len(list(db.execute(select(EquipmentProfile)).scalars()))
    return {
        "name": settings.app_name,
        "version": settings.app_version,
        "environment": "DEMO_ENVIRONMENT",
        "demo_notice": "Seeded records are synthetic and labelled DEMO. Uploads processed now are MEASURED.",
        "copilot": {
            "configured": settings.copilot_configured,
            "model": settings.copilot_model if settings.copilot_configured else None,
            "mode": "provider" if settings.copilot_configured else "local-summarizer",
        },
        "limits": {
            "max_upload_mb": settings.max_upload_bytes // (1024 * 1024),
            "max_video_frames": settings.max_video_frames,
            "session_ttl_hours": settings.session_ttl_hours,
        },
        "equipment_count": equipment_count,
        "role": user.role,
    }


@router.get("/equipment")
def list_equipment(db: Session = Depends(get_db), _: User = Depends(get_current_user)) -> dict[str, object]:
    rows = list(db.execute(select(EquipmentProfile).order_by(EquipmentProfile.id)).scalars())
    return {"equipment": [equipment_payload(e) for e in rows]}


@router.patch("/equipment/{equipment_id}")
def update_equipment(
    equipment_id: int,
    payload: EquipmentUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_role(Role.ADMINISTRATOR)),
) -> dict[str, object]:
    equipment = db.get(EquipmentProfile, equipment_id)
    if equipment is None:
        raise NotFound("Equipment", equipment_id)
    before = equipment_payload(equipment)
    if payload.name is not None:
        equipment.name = payload.name
    if payload.warning_threshold_mm is not None:
        equipment.warning_threshold_mm = payload.warning_threshold_mm
    if payload.max_threshold_mm is not None:
        equipment.max_threshold_mm = payload.max_threshold_mm
    if payload.notes is not None:
        equipment.notes = payload.notes
    if payload.threshold_source is not None:
        equipment.threshold_source = payload.threshold_source
        equipment.threshold_verified = False
    validate_thresholds(equipment)
    db.add(
        AuditRecord(
            actor_id=actor.id,
            action="equipment.update",
            entity_type="equipment",
            entity_id=str(equipment.id),
            detail={"before": before, "after": equipment_payload(equipment)},
        )
    )
    db.commit()
    db.refresh(equipment)
    return {"equipment": equipment_payload(equipment)}


@router.get("/sources")
def list_sources(db: Session = Depends(get_db), _: User = Depends(get_current_user)) -> dict[str, object]:
    rows = list(db.execute(select(MaterialSource).order_by(MaterialSource.id)).scalars())
    return {"sources": [source_payload(s) for s in rows]}


@router.get("/calibration")
def list_calibration(db: Session = Depends(get_db), _: User = Depends(get_current_user)) -> dict[str, object]:
    rows = list(
        db.execute(select(CalibrationProfile).order_by(CalibrationProfile.id)).scalars()
    )
    return {"profiles": [calibration_payload(c) for c in rows]}


@router.post("/calibration", status_code=201)
def create_calibration(
    payload: CalibrationCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_role(Role.ADMINISTRATOR)),
) -> dict[str, object]:
    if db.execute(select(CalibrationProfile).where(CalibrationProfile.code == payload.code)).scalar_one_or_none():
        raise InvalidInput("A calibration profile with this code already exists.")
    validate_profile_numbers(payload.px_per_mm, payload.uncertainty_pct, payload.image_width, payload.image_height)
    if payload.source_id is not None and db.get(MaterialSource, payload.source_id) is None:
        raise NotFound("Material source", payload.source_id)
    profile = CalibrationProfile(
        code=payload.code,
        name=payload.name,
        source_id=payload.source_id,
        method=payload.method,
        px_per_mm=payload.px_per_mm,
        image_width=payload.image_width,
        image_height=payload.image_height,
        uncertainty_pct=payload.uncertainty_pct,
        reference_evidence=payload.reference_evidence,
        verification_status=payload.verification_status,
        data_origin=DataOrigin.OPERATOR_RECORDED.value,
        applicable_stage=payload.applicable_stage,
        notes=payload.notes,
    )
    db.add(profile)
    db.flush()
    db.add(
        AuditRecord(
            actor_id=actor.id,
            action="calibration.create",
            entity_type="calibration",
            entity_id=str(profile.id),
            detail={"code": profile.code, "px_per_mm": profile.px_per_mm},
        )
    )
    db.commit()
    db.refresh(profile)
    return {"profile": calibration_payload(profile)}
