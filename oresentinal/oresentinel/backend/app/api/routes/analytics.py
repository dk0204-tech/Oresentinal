from __future__ import annotations

import csv
import io

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.analytics import cpis as cpis_service
from app.analytics import service as analytics
from app.analytics.metrics import Filters
from app.core.db import get_db
from app.core.security import get_current_user, require_role
from app.evaluation.service import dataset_payload, evaluate_dataset, get_dataset
from app.models.entities import (
    CalibrationProfile,
    EvaluationResult,
    Role,
    User,
)
from app.schemas.requests import EvaluationRunRequest, ScenarioRequest

router = APIRouter(prefix="/analytics", tags=["analytics"])


def _filters(equipment_id: int | None, days: int, include_demo: bool) -> Filters:
    return Filters(equipment_id=equipment_id, days=days, include_demo=include_demo)


@router.get("/overview")
def overview(
    equipment_id: int | None = None,
    days: int = Query(default=30, ge=1, le=365),
    include_demo: bool = True,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    return analytics.overview(db, _filters(equipment_id, days, include_demo))


@router.get("/equipment")
def equipment_comparison(
    days: int = Query(default=30, ge=1, le=365),
    include_demo: bool = True,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    return {
        "equipment": analytics.equipment_comparison(db, _filters(None, days, include_demo)),
        "window_days": days,
    }


@router.get("/alerts")
def alert_timeline(
    equipment_id: int | None = None,
    days: int = Query(default=30, ge=1, le=365),
    include_demo: bool = True,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    return analytics.alert_timeline(db, _filters(equipment_id, days, include_demo))


@router.get("/downtime")
def downtime(
    equipment_id: int | None = None,
    days: int = Query(default=90, ge=1, le=730),
    include_demo: bool = True,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    return analytics.downtime_summary(db, _filters(equipment_id, days, include_demo))


@router.get("/downtime-comparison")
def downtime_comparison(
    equipment_id: int | None = None,
    period_days: int = Query(default=30, ge=7, le=180),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    return analytics.downtime_comparison(db, equipment_id, period_days)


@router.get("/performance")
def performance(
    include_demo: bool = True,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    return analytics.performance(db, include_demo)


@router.get("/cpis")
def cpis(
    environment: str = Query(default="DEMO", pattern="^(DEMO|MEASURED)$"),
    days: int = Query(default=90, ge=1, le=365),
    equipment_id: int | None = None,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    return cpis_service.compute(db, _filters(equipment_id, days, True), environment)


@router.get("/provenance")
def provenance(
    days: int = Query(default=90, ge=1, le=365),
    equipment_id: int | None = None,
    include_demo: bool = True,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    return analytics.provenance(db, _filters(equipment_id, days, include_demo))


@router.post("/scenario")
def scenario(
    payload: ScenarioRequest,
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    return analytics.scenario(payload.model_dump())


@router.get("/datasets")
def datasets(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    from app.models.entities import EvaluationDataset

    rows = list(db.execute(select(EvaluationDataset)).scalars())
    return {"datasets": [dataset_payload(db, d) for d in rows]}


@router.get("/evaluations")
def evaluations(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    rows = list(
        db.execute(select(EvaluationResult).order_by(EvaluationResult.created_at.desc()).limit(24)).scalars()
    )
    return {
        "evaluations": [
            {
                "id": r.id,
                "dataset_id": r.dataset_id,
                "model_version": r.model_version,
                "matching_iou": r.matching_iou,
                "true_positives": r.true_positives,
                "false_positives": r.false_positives,
                "false_negatives": r.false_negatives,
                "precision": r.precision,
                "recall": r.recall,
                "f1": r.f1,
                "sample_count": r.sample_count,
                "measurement_error_mm": r.measurement_error_mm,
                "measurement_error_n": r.measurement_error_n,
                "criteria": r.criteria,
                "notes": r.notes,
                "data_origin": r.data_origin,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }


@router.post("/evaluate", status_code=201)
def evaluate(
    payload: EvaluationRunRequest,
    db: Session = Depends(get_db),
    actor: User = Depends(require_role(Role.ANALYST)),
) -> dict[str, object]:
    dataset = get_dataset(db, payload.dataset_id)
    calibration = (
        db.get(CalibrationProfile, payload.calibration_profile_id)
        if payload.calibration_profile_id
        else None
    )
    result = evaluate_dataset(
        db, dataset=dataset, actor=actor, iou_threshold=payload.iou_threshold, calibration=calibration
    )
    return {"evaluation": {
        "id": result.id,
        "precision": result.precision,
        "recall": result.recall,
        "f1": result.f1,
        "true_positives": result.true_positives,
        "false_positives": result.false_positives,
        "false_negatives": result.false_negatives,
        "sample_count": result.sample_count,
        "measurement_error_mm": result.measurement_error_mm,
        "criteria": result.criteria,
        "notes": result.notes,
        "data_origin": result.data_origin,
        "created_at": result.created_at.isoformat(),
    }}


@router.get("/export")
def export_analytics(
    equipment_id: int | None = None,
    days: int = Query(default=30, ge=1, le=365),
    include_demo: bool = True,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> Response:
    data = analytics.overview(db, _filters(equipment_id, days, include_demo))
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["metric", "value", "unit", "available", "sample_size", "source", "verification", "limitations"])
    for item in data["metrics"].values():
        writer.writerow(
            [
                item["key"],
                "" if item["value"] is None else item["value"],
                item["unit"] or "",
                item["available"],
                item["sample_size"],
                item["source"],
                item["verification"],
                item["limitations"],
            ]
        )
    writer.writerow([])
    writer.writerow(["date", "detections", "candidates", "high_risk"])
    for row in data["detection_activity"]:
        writer.writerow([row["date"], row["detections"], row["candidates"], row["high_risk"]])
    return Response(
        content=buffer.getvalue(),
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="oresentinel-analytics-{days}d.csv"'
        },
    )
