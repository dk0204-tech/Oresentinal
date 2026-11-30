from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import NotFound
from app.core.security import get_current_user
from app.models.entities import (
    CalibrationProfile,
    DetectionCandidate,
    EquipmentProfile,
    RiskAssessment,
    User,
    utcnow,
)
from app.risk.service import assess as assess_risk
from app.risk.service import validate_thresholds
from app.schemas.requests import SimulationRequest
from app.schemas.serializers import assessment_payload, candidate_payload, equipment_payload

router = APIRouter(prefix="/risk", tags=["risk"])


@router.get("/assessments")
def list_assessments(
    equipment_id: int | None = None,
    classification: str | None = None,
    days: int = Query(default=30, ge=1, le=365),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    since = utcnow() - timedelta(days=days)
    conditions = [RiskAssessment.created_at >= since]
    if equipment_id:
        conditions.append(RiskAssessment.equipment_id == equipment_id)
    if classification:
        conditions.append(RiskAssessment.classification == classification)
    rows = list(
        db.execute(
            select(RiskAssessment)
            .where(*conditions)
            .order_by(RiskAssessment.created_at.desc())
            .limit(limit)
        ).scalars()
    )
    payload = []
    for assessment in rows:
        candidate = assessment.candidate
        payload.append(
            {
                "assessment": assessment_payload(assessment),
                "equipment": equipment_payload(assessment.equipment),
                "candidate": {
                    "id": candidate.id,
                    "index": candidate.index,
                    "bbox": candidate.bbox,
                    "size_mm": candidate.size_mm,
                    "measurement_status": candidate.measurement_status,
                    "run_public_id": candidate.run.public_id,
                    "image_thumb": f"/api/v1/media/{candidate.run.thumbnail_path}"
                    if candidate.run.thumbnail_path
                    else None,
                    "created_at": candidate.run.created_at.isoformat(),
                    "data_origin": candidate.run.data_origin,
                }
                if candidate
                else None,
            }
        )
    return {"assessments": payload, "count": len(payload)}


@router.get("/candidates/{candidate_id}")
def candidate_detail(
    candidate_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    candidate = db.get(DetectionCandidate, candidate_id)
    if candidate is None:
        raise NotFound("Detection candidate", candidate_id)
    return {
        "candidate": candidate_payload(candidate),
        "equipment": equipment_payload(candidate.run.equipment),
        "run_public_id": candidate.run.public_id,
        "calibration_state": candidate.run.calibration_state,
    }


@router.post("/simulate")
def simulate(
    payload: SimulationRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    """Isolated hypothetical assessment. Nothing is written."""
    equipment = db.get(EquipmentProfile, payload.equipment_id)
    if equipment is None:
        raise NotFound("Equipment", payload.equipment_id)
    validate_thresholds(equipment)
    calibration = db.execute(select(CalibrationProfile).limit(1)).scalars().first()
    result = assess_risk(
        equipment=equipment,
        size_mm=payload.size_mm,
        size_px=None,
        uncertainty_mm=payload.uncertainty_mm,
        measurement_status="SIMULATED",
        calibration=calibration,
    )
    return {
        "assessment": result.as_dict(),
        "equipment": equipment_payload(equipment),
        "hypothetical": True,
        "notice": (
            "This is an isolated hypothetical assessment using the same risk service as "
            "operational records. It creates no incident, alert or detection."
        ),
    }
