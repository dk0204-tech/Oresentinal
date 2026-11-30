from __future__ import annotations

import csv
import io
import json
from datetime import datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile
from fastapi.responses import Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import limit_upload
from app.core.config import get_settings
from app.core.db import get_db
from app.core.errors import InvalidInput, NotFound
from app.core.security import get_current_user, require_role
from app.detection.service import create_run, create_video_run, get_run
from app.models.entities import (
    AuditRecord,
    DataOrigin,
    DetectionRun,
    EquipmentProfile,
    Role,
    User,
    utcnow,
)
from app.schemas.serializers import run_payload

router = APIRouter(prefix="/detection", tags=["detection"])


async def _read_upload(upload: UploadFile) -> bytes:
    settings = get_settings()
    data = await upload.read()
    if len(data) > settings.max_upload_bytes:
        raise InvalidInput(
            f"File is larger than the {settings.max_upload_bytes // (1024 * 1024)} MB limit."
        )
    return data


@router.post("/analyze", status_code=201)
async def analyze_image(
    request: Request,
    equipment_id: Annotated[int, Form()],
    image: Annotated[UploadFile, File()],
    calibration_profile_id: Annotated[int | None, Form()] = None,
    source_id: Annotated[int | None, Form()] = None,
    algorithm: Annotated[str, Form()] = "classical_contour_v1",
    notes: Annotated[str, Form()] = "",
    db: Session = Depends(get_db),
    actor: User = Depends(require_role(Role.ANALYST)),
) -> dict[str, object]:
    limit_upload(request)
    data = await _read_upload(image)
    extra_notes = [notes.strip()] if notes.strip() else []
    run = create_run(
        db,
        actor=actor,
        equipment_id=equipment_id,
        data=data,
        filename=image.filename or "upload",
        source_id=source_id,
        calibration_profile_id=calibration_profile_id,
        algorithm=algorithm,
        notes=extra_notes,
    )
    db.add(
        AuditRecord(
            actor_id=actor.id,
            action="detection.analyze",
            entity_type="detection_run",
            entity_id=run.public_id,
            detail={"status": run.status, "candidates": run.candidate_count},
        )
    )
    db.commit()
    return {"run": run_payload(run)}


@router.post("/video", status_code=201)
async def analyze_video(
    request: Request,
    equipment_id: Annotated[int, Form()],
    video: Annotated[UploadFile, File()],
    calibration_profile_id: Annotated[int | None, Form()] = None,
    source_id: Annotated[int | None, Form()] = None,
    db: Session = Depends(get_db),
    actor: User = Depends(require_role(Role.ANALYST)),
) -> dict[str, object]:
    limit_upload(request)
    data = await _read_upload(video)
    run = create_video_run(
        db,
        actor=actor,
        equipment_id=equipment_id,
        data=data,
        filename=video.filename or "upload.mp4",
        source_id=source_id,
        calibration_profile_id=calibration_profile_id,
    )
    db.add(
        AuditRecord(
            actor_id=actor.id,
            action="detection.video",
            entity_type="detection_run",
            entity_id=run.public_id,
            detail={"status": run.status, "candidates": run.candidate_count},
        )
    )
    db.commit()
    return {"run": run_payload(run)}


@router.get("/runs")
def list_runs(
    equipment_id: int | None = None,
    days: int = Query(default=30, ge=1, le=365),
    status: str | None = None,
    origin: str | None = None,
    media_kind: str | None = None,
    on_date: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    since = utcnow() - timedelta(days=days)
    conditions = [DetectionRun.created_at >= since]
    if on_date:
        day = datetime.strptime(on_date, "%Y-%m-%d")
        conditions.append(DetectionRun.created_at >= day)
        conditions.append(DetectionRun.created_at < day + timedelta(days=1))
    if equipment_id:
        conditions.append(DetectionRun.equipment_id == equipment_id)
    if status:
        conditions.append(DetectionRun.status == status)
    if origin:
        conditions.append(DetectionRun.data_origin == origin)
    if media_kind:
        conditions.append(DetectionRun.media_kind == media_kind)

    total = db.execute(select(func.count(DetectionRun.id)).where(*conditions)).scalar_one()
    rows = list(
        db.execute(
            select(DetectionRun)
            .where(*conditions)
            .order_by(DetectionRun.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).scalars()
    )
    return {
        "runs": [run_payload(r, include_candidates=False) for r in rows],
        "page": page,
        "page_size": page_size,
        "total": total,
        "pages": max(1, (total + page_size - 1) // page_size),
        "window_days": days,
    }


@router.get("/runs/{identifier}")
def read_run(
    identifier: str,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    run = get_run(db, identifier)
    return {"run": run_payload(run)}


@router.get("/runs/{identifier}/export")
def export_run(
    identifier: str,
    fmt: str = Query(default="json", pattern="^(json|csv)$"),
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> Response:
    run = get_run(db, identifier)
    payload = run_payload(run)
    db.add(
        AuditRecord(
            actor_id=actor.id,
            action="detection.export",
            entity_type="detection_run",
            entity_id=run.public_id,
            detail={"format": fmt},
        )
    )
    db.commit()
    filename = f"{run.public_id}.{fmt}"
    if fmt == "json":
        body = json.dumps(payload, indent=2, default=str)
        return Response(
            content=body,
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "candidate",
            "classification",
            "size_mm",
            "uncertainty_mm",
            "major_axis_px",
            "equivalent_diameter_px",
            "geometric_quality",
            "solidity",
            "measurement_status",
            "data_origin",
            "policy_version",
        ]
    )
    for candidate in run.candidates:
        assessment = candidate.assessment
        writer.writerow(
            [
                candidate.index + 1,
                assessment.classification if assessment else "INSUFFICIENT_DATA",
                candidate.size_mm if candidate.size_mm is not None else "",
                candidate.uncertainty_mm if candidate.uncertainty_mm is not None else "",
                candidate.major_axis_px,
                candidate.equivalent_diameter_px,
                candidate.geometric_quality,
                candidate.solidity,
                candidate.measurement_status,
                run.data_origin,
                assessment.policy_version if assessment else "",
            ]
        )
    return Response(
        content=buffer.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/summary")
def detection_summary(
    days: int = Query(default=30, ge=1, le=365),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, object]:
    since = utcnow() - timedelta(days=days)
    rows = list(db.execute(select(DetectionRun).where(DetectionRun.created_at >= since)).scalars())
    equipment = {e.id: e.code for e in db.execute(select(EquipmentProfile)).scalars()}
    return {
        "total": len(rows),
        "by_status": {status: sum(1 for r in rows if r.status == status) for status in {
            "COMPLETED",
            "NO_CANDIDATES",
            "INSUFFICIENT_QUALITY",
            "FAILED",
        }},
        "by_equipment": [
            {"equipment": equipment.get(eid, str(eid)), "count": sum(1 for r in rows if r.equipment_id == eid)}
            for eid in sorted({r.equipment_id for r in rows})
        ],
        "median_processing_ms": sorted(r.processed_ms for r in rows)[len(rows) // 2] if rows else None,
        "demo_runs": sum(1 for r in rows if r.data_origin == DataOrigin.DEMO.value),
        "measured_runs": sum(1 for r in rows if r.data_origin == DataOrigin.MEASURED.value),
    }
