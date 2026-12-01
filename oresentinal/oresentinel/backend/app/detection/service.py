"""Detection orchestration: image → candidates → measurement → assessment → storage."""

from __future__ import annotations

import json
import math
import secrets
from datetime import datetime
from pathlib import Path
from typing import Any

import cv2
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.calibration.service import CalibrationCheck, check as check_calibration
from app.core.config import get_settings
from app.core.errors import InvalidInput, NotFound
from app.core.security import ensure_role
from app.detection.engine import ALGORITHM, MODEL_VERSION, Candidate, detect
from app.media import storage
from app.media.service import store_image, store_video
from app.models.entities import (
    CalibrationProfile,
    DataOrigin,
    DetectionCandidate,
    DetectionRun,
    EquipmentProfile,
    MaterialSource,
    RiskAssessment,
    Role,
    User,
    VerificationStatus,
    utcnow,
)
from app.risk.service import assess as assess_risk

ALLOWED_ALGORITHMS = {ALGORITHM: MODEL_VERSION}


def _public_id() -> str:
    return f"run_{utcnow():%Y%m%d}_{secrets.token_hex(4)}"


def measurement_for(
    candidate: Candidate, check: CalibrationCheck
) -> tuple[float | None, float | None, float | None, float | None, str]:
    """Return width_mm, height_mm, size_mm, uncertainty_mm, measurement_status.

    size_mm is the longest projected dimension of the contour, because that is the
    dimension that governs passage through a crusher opening. The projected 2D value is
    not a validated 3D particle size.
    """
    if not check.usable or check.px_per_mm is None:
        return None, None, None, None, "PIXEL_ONLY"
    px_per_mm = check.px_per_mm
    width_mm = candidate.major_axis_px / px_per_mm
    height_mm = candidate.minor_axis_px / px_per_mm
    size_mm = width_mm
    edge_px = 2.0  # +-1 px on each side of the contour boundary
    uncertainty_mm = size_mm * (float(check.uncertainty_pct or 0.0) / 100.0) + edge_px / px_per_mm
    status = "PHYSICAL_VERIFIED" if check.verified else "PHYSICAL_UNVERIFIED"
    return (
        round(width_mm, 1),
        round(height_mm, 1),
        round(size_mm, 1),
        round(uncertainty_mm, 1),
        status,
    )


def _get_equipment(db: Session, equipment_id: int) -> EquipmentProfile:
    equipment = db.get(EquipmentProfile, equipment_id)
    if equipment is None or not equipment.is_active:
        raise NotFound("Equipment", equipment_id)
    return equipment


def _get_calibration(db: Session, calibration_id: int | None) -> CalibrationProfile | None:
    if calibration_id is None:
        return None
    profile = db.get(CalibrationProfile, calibration_id)
    if profile is None:
        raise NotFound("Calibration profile", calibration_id)
    return profile


def _persist_candidates(
    db: Session,
    run: DetectionRun,
    candidates: list[Candidate],
    calibration: CalibrationProfile | None,
    check: CalibrationCheck,
    origin: DataOrigin,
    frames: list[dict[str, Any]] | None = None,
) -> int:
    for candidate in candidates:
        width_mm, height_mm, size_mm, uncertainty_mm, measurement_status = measurement_for(
            candidate, check
        )
        row = DetectionCandidate(
            run_id=run.id,
            index=candidate.index,
            label=candidate.as_dict()["label"],
            bbox=candidate.bbox,
            contour=candidate.contour,
            area_px=candidate.area_px,
            perimeter_px=candidate.perimeter_px,
            equivalent_diameter_px=candidate.equivalent_diameter_px,
            major_axis_px=candidate.major_axis_px,
            minor_axis_px=candidate.minor_axis_px,
            aspect_ratio=candidate.aspect_ratio,
            solidity=candidate.solidity,
            edge_strength=candidate.edge_strength,
            geometric_quality=candidate.geometric_quality,
            detection_confidence=None,
            confidence_source="UNAVAILABLE",
            width_mm=width_mm,
            height_mm=height_mm,
            size_mm=size_mm,
            uncertainty_mm=uncertainty_mm,
            measurement_status=measurement_status,
            calibration_profile_id=calibration.id if check.usable and calibration else None,
            touches_border=candidate.touches_border,
        )
        if frames:
            meta = frames[candidate.index]
            row.frame_index = meta.get("frame_index")
            row.timestamp_ms = meta.get("timestamp_ms")
            row.track_id = meta.get("track_id")
        db.add(row)
        db.flush()

        result = assess_risk(
            equipment=run.equipment,
            size_mm=size_mm,
            size_px=candidate.major_axis_px,
            uncertainty_mm=uncertainty_mm,
            measurement_status=measurement_status,
            calibration=calibration,
        )
        db.add(
            RiskAssessment(
                equipment_id=run.equipment_id,
                candidate_id=row.id,
                calibration_profile_id=calibration.id if check.usable and calibration else None,
                classification=result.classification,
                base_classification=result.base_classification,
                observed_size_mm=result.observed_size_mm,
                observed_size_px=result.observed_size_px,
                uncertainty_mm=result.uncertainty_mm,
                warning_threshold_mm=result.warning_threshold_mm,
                max_threshold_mm=result.max_threshold_mm,
                measurement_status=result.measurement_status,
                boundary_uncertain=result.boundary_uncertain,
                rationale=result.rationale,
                policy_version=result.policy_version,
                data_origin=origin.value,
                verification_status=VerificationStatus.UNVERIFIED.value,
            )
        )
    run.candidate_count = len(candidates)
    return len(candidates)


def create_run(
    db: Session,
    *,
    actor: User,
    equipment_id: int,
    data: bytes,
    filename: str,
    source_id: int | None = None,
    calibration_profile_id: int | None = None,
    algorithm: str = ALGORITHM,
    data_origin: DataOrigin = DataOrigin.MEASURED,
    notes: list[str] | None = None,
) -> DetectionRun:
    ensure_role(actor, Role.ANALYST)
    if algorithm not in ALLOWED_ALGORITHMS:
        raise InvalidInput("Unknown algorithm.", {"algorithm": algorithm})
    equipment = _get_equipment(db, equipment_id)
    calibration = _get_calibration(db, calibration_profile_id)
    source = db.get(MaterialSource, source_id) if source_id else None
    if calibration is not None and source is not None and calibration.source_id not in (None, source.id):
        raise InvalidInput("Calibration profile was recorded for a different material source.")

    stored = store_image(data)
    outcome = detect(
        data,
        min_area_ratio=get_settings().detection_min_area_ratio,
        max_candidates=get_settings().detection_max_candidates,
        max_dimension=get_settings().processing_max_dimension,
    )

    check = check_calibration(calibration, stored.width, stored.height)
    run_notes = list(outcome.notes) + (notes or [])
    if calibration is not None and not check.usable:
        run_notes.append(check.reason)

    run = DetectionRun(
        public_id=_public_id(),
        equipment_id=equipment.id,
        source_id=source.id if source else None,
        calibration_profile_id=calibration.id if calibration else None,
        created_by=actor.id,
        algorithm=outcome.algorithm,
        model_version=outcome.model_version,
        image_path=stored.relative_path,
        image_width=stored.width,
        image_height=stored.height,
        image_sha256=stored.sha256,
        thumbnail_path=stored.thumb_relative_path,
        status=outcome.status,
        status_reason="; ".join(outcome.notes),
        quality=outcome.quality,
        processed_ms=outcome.processed_ms,
        calibration_state=check.status,
        notes=run_notes,
        data_origin=data_origin.value,
        verification_status=VerificationStatus.UNVERIFIED.value,
    )
    if outcome.status == "INSUFFICIENT_QUALITY":
        run.status_reason = "; ".join(outcome.quality.get("reasons", [])) or outcome.status_reason
    db.add(run)
    db.flush()

    if outcome.status == "COMPLETED":
        _persist_candidates(db, run, outcome.candidates, calibration, check, data_origin)

    if outcome.status == "NO_CANDIDATES":
        run.notes = run_notes + ["No candidates survived the geometry filters."]

    db.commit()
    db.refresh(run)
    return run


def _iou(a: dict[str, float], b: dict[str, float]) -> float:
    ax2, ay2 = a["x"] + a["w"], a["y"] + a["h"]
    bx2, by2 = b["x"] + b["w"], b["y"] + b["h"]
    ix = max(0.0, min(ax2, bx2) - max(a["x"], b["x"]))
    iy = max(0.0, min(ay2, by2) - max(a["y"], b["y"]))
    inter = ix * iy
    union = a["w"] * a["h"] + b["w"] * b["h"] - inter
    return inter / union if union > 0 else 0.0


def create_video_run(
    db: Session,
    *,
    actor: User,
    equipment_id: int,
    data: bytes,
    filename: str,
    source_id: int | None = None,
    calibration_profile_id: int | None = None,
    data_origin: DataOrigin = DataOrigin.MEASURED,
) -> DetectionRun:
    """Offline analysis of an uploaded video using evenly sampled frames.

    This is file analysis, not continuous camera monitoring. Frames are sampled at most
    `max_video_frames` times and each sampled frame is run through the same baseline.
    Tracks are matched by bounding-box IoU across consecutive samples; a track is only
    reported once its first appearance, which prevents duplicate observations of the
    same object in adjacent sampled frames from being treated as separate events.
    """
    ensure_role(actor, Role.ANALYST)
    settings = get_settings()
    equipment = _get_equipment(db, equipment_id)
    calibration = _get_calibration(db, calibration_profile_id)
    source = db.get(MaterialSource, source_id) if source_id else None

    path, sha, meta = store_video(data, filename)
    capture = cv2.VideoCapture(str(path))
    fps = float(meta.get("fps") or 0.0)
    total = int(meta.get("frame_count") or 0)
    sample_count = min(settings.max_video_frames, max(2, total))
    indices = [int(round(i * (total - 1) / (sample_count - 1))) for i in range(sample_count)]
    indices = sorted(set(indices))
    frame_dir = settings.media_dir / "frames" / sha
    frame_dir.mkdir(parents=True, exist_ok=True)

    observations: list[dict[str, Any]] = []
    candidates: list[Candidate] = []
    candidate_meta: list[dict[str, Any]] = []
    tracks: list[dict[str, Any]] = []
    check = check_calibration(calibration, int(meta["width"]), int(meta["height"]))
    first_quality: dict[str, Any] = {}
    status = "NO_CANDIDATES"
    processed_total = 0.0

    try:
        for position, frame_index in enumerate(indices):
            capture.set(cv2.CAP_PROP_POS_FRAMES, frame_index)
            ok, frame = capture.read()
            if not ok or frame is None:
                continue
            timestamp_ms = int(round((frame_index / fps) * 1000)) if fps > 0 else 0
            encoded, buffer = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 88])
            if not encoded:
                continue
            frame_bytes = buffer.tobytes()
            (frame_dir / f"{position:03d}.jpg").write_bytes(frame_bytes)
            storage.put(f"frames/{sha}/{position:03d}.jpg", frame_bytes)
            outcome = detect(
                frame_bytes,
                min_area_ratio=settings.detection_min_area_ratio,
                max_candidates=settings.detection_max_candidates,
                max_dimension=settings.processing_max_dimension,
            )
            processed_total += outcome.processed_ms
            if not first_quality:
                first_quality = outcome.quality
            observations.append(
                {
                    "index": position,
                    "frame_index": frame_index,
                    "timestamp_ms": timestamp_ms,
                    "status": outcome.status,
                    "candidate_count": len(outcome.candidates),
                    "thumbnail": f"frames/{sha}/{position:03d}.jpg",
                    "quality": outcome.quality,
                }
            )
            if outcome.status == "COMPLETED":
                for cand in outcome.candidates:
                    matched = None
                    best = 0.3
                    for track in tracks:
                        if track["last_index"] >= position - 2:
                            score = _iou(track["bbox"], cand.bbox)
                            if score > best:
                                best, matched = score, track
                    if matched is None:
                        track_id = f"T{len(tracks) + 1:02d}"
                        tracks.append(
                            {
                                "track_id": track_id,
                                "bbox": cand.bbox,
                                "last_index": position,
                                "first_timestamp_ms": timestamp_ms,
                                "appearances": 1,
                                "representative": cand.as_dict(),
                            }
                        )
                        track = tracks[-1]
                    else:
                        track = matched
                        track["bbox"] = cand.bbox
                        track["last_index"] = position
                        track["appearances"] += 1
                        if cand.area_px > track["representative"]["area_px"]:
                            track["representative"] = cand.as_dict()

                    candidates.append(cand)
                    candidate_meta.append(
                        {
                            "frame_index": frame_index,
                            "timestamp_ms": timestamp_ms,
                            "track_id": track["track_id"],
                        }
                    )
                    status = "COMPLETED"
    finally:
        capture.release()

    if not observations:
        raise InvalidInput("Could not read frames from this video.")

    run = DetectionRun(
        public_id=_public_id(),
        equipment_id=equipment.id,
        source_id=source.id if source else None,
        calibration_profile_id=calibration.id if calibration else None,
        created_by=actor.id,
        algorithm=ALGORITHM,
        model_version=MODEL_VERSION,
        image_path=f"videos/{path.name}",
        image_width=int(meta["width"]),
        image_height=int(meta["height"]),
        image_sha256=sha,
        thumbnail_path=observations[0]["thumbnail"],
        status=status,
        status_reason="Offline analysis of sampled video frames.",
        quality=first_quality,
        processed_ms=round(processed_total, 2),
        calibration_state=check.status,
        notes=[
            f"Sampled {len(observations)} of {total} frames at {meta['fps']} fps.",
            "Offline file analysis only — not continuous camera monitoring.",
        ]
        + ([check.reason] if calibration is not None and not check.usable else []),
        data_origin=data_origin.value,
        verification_status=VerificationStatus.UNVERIFIED.value,
        media_kind="video",
        video_meta={"fps": meta["fps"], "frame_count": total, "duration_s": meta["duration_s"], "observations": observations, "tracks": [{k: v for k, v in t.items() if k != "representative"} for t in tracks]},
    )
    db.add(run)
    db.flush()

    # Only one observation per track is stored, using the largest appearance.
    if candidates:
        representative_indices: list[int] = []
        seen: set[str] = set()
        for i, meta_row in enumerate(candidate_meta):
            if meta_row["track_id"] in seen:
                continue
            seen.add(meta_row["track_id"])
            representative_indices.append(i)
        reps = [candidates[i] for i in representative_indices]
        rep_meta = [candidate_meta[i] for i in representative_indices]
        for new_index, cand in enumerate(reps):
            cand.index = new_index
        _persist_candidates(db, run, reps, calibration, check, data_origin, frames=rep_meta)
        run.candidate_count = len(reps)

    db.commit()
    db.refresh(run)
    return run


def get_run(db: Session, identifier: str) -> DetectionRun:
    row = db.execute(select(DetectionRun).where(DetectionRun.public_id == identifier)).scalar_one_or_none()
    if row is None and identifier.isdigit():
        row = db.get(DetectionRun, int(identifier))
    if row is None:
        raise NotFound("Detection run", identifier)
    return row
