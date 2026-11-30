"""Response serialisers shared by routes and Copilot."""

from __future__ import annotations

from typing import Any

from app.calibration.service import CalibrationCheck, check as check_calibration
from app.models.entities import (
    Alert,
    CalibrationProfile,
    DetectionCandidate,
    DetectionRun,
    EquipmentProfile,
    Incident,
    IncidentEvent,
    MaterialSource,
    OutcomeRecord,
    RiskAssessment,
)


def equipment_payload(e: EquipmentProfile) -> dict[str, Any]:
    return {
        "id": e.id,
        "code": e.code,
        "name": e.name,
        "kind": e.kind,
        "stage": e.stage,
        "location": e.location,
        "warning_threshold_mm": e.warning_threshold_mm,
        "max_threshold_mm": e.max_threshold_mm,
        "threshold_source": e.threshold_source,
        "threshold_verified": e.threshold_verified,
        "nominal_capacity_tph": e.nominal_capacity_tph,
        "feed_opening_mm": e.feed_opening_mm,
        "is_active": e.is_active,
        "notes": e.notes,
        "updated_at": e.updated_at.isoformat() if e.updated_at else None,
    }


def source_payload(s: MaterialSource | None) -> dict[str, Any] | None:
    if s is None:
        return None
    return {
        "id": s.id,
        "code": s.code,
        "name": s.name,
        "kind": s.kind,
        "location": s.location,
        "description": s.description,
        "is_active": s.is_active,
    }


def calibration_payload(c: CalibrationProfile) -> dict[str, Any]:
    return {
        "id": c.id,
        "code": c.code,
        "name": c.name,
        "source_id": c.source_id,
        "source": source_payload(c.source),
        "method": c.method,
        "px_per_mm": c.px_per_mm,
        "image_width": c.image_width,
        "image_height": c.image_height,
        "uncertainty_pct": c.uncertainty_pct,
        "reference_evidence": c.reference_evidence,
        "verification_status": c.verification_status,
        "data_origin": c.data_origin,
        "applicable_stage": c.applicable_stage,
        "notes": c.notes,
        "is_active": c.is_active,
        "created_at": c.created_at.isoformat() if c.created_at else None,
    }


def assessment_payload(a: RiskAssessment | None) -> dict[str, Any] | None:
    if a is None:
        return None
    return {
        "id": a.id,
        "classification": a.classification,
        "base_classification": a.base_classification,
        "observed_size_mm": a.observed_size_mm,
        "observed_size_px": a.observed_size_px,
        "uncertainty_mm": a.uncertainty_mm,
        "warning_threshold_mm": a.warning_threshold_mm,
        "max_threshold_mm": a.max_threshold_mm,
        "measurement_status": a.measurement_status,
        "boundary_uncertain": a.boundary_uncertain,
        "rationale": a.rationale,
        "policy_version": a.policy_version,
        "data_origin": a.data_origin,
        "verification_status": a.verification_status,
    }


def candidate_payload(c: DetectionCandidate, *, include_contour: bool = True) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "id": c.id,
        "index": c.index,
        "label": c.label,
        "bbox": c.bbox,
        "area_px": c.area_px,
        "perimeter_px": c.perimeter_px,
        "equivalent_diameter_px": c.equivalent_diameter_px,
        "major_axis_px": c.major_axis_px,
        "minor_axis_px": c.minor_axis_px,
        "aspect_ratio": c.aspect_ratio,
        "solidity": c.solidity,
        "edge_strength": c.edge_strength,
        "geometric_quality": c.geometric_quality,
        "detection_confidence": c.detection_confidence,
        "confidence_source": c.confidence_source,
        "width_mm": c.width_mm,
        "height_mm": c.height_mm,
        "size_mm": c.size_mm,
        "uncertainty_mm": c.uncertainty_mm,
        "measurement_status": c.measurement_status,
        "calibration_profile_id": c.calibration_profile_id,
        "frame_index": c.frame_index,
        "timestamp_ms": c.timestamp_ms,
        "track_id": c.track_id,
        "touches_border": c.touches_border,
        "assessment": assessment_payload(c.assessment),
    }
    if include_contour:
        payload["contour"] = c.contour
    return payload


def run_payload(run: DetectionRun, *, include_candidates: bool = True) -> dict[str, Any]:
    calibration: CalibrationProfile | None = run.calibration
    check: CalibrationCheck = check_calibration(calibration, run.image_width, run.image_height) if calibration else check_calibration(None, run.image_width, run.image_height)
    payload: dict[str, Any] = {
        "id": run.id,
        "public_id": run.public_id,
        "status": run.status,
        "status_reason": run.status_reason,
        "algorithm": run.algorithm,
        "model_version": run.model_version,
        "equipment": equipment_payload(run.equipment),
        "source": source_payload(run.source) if run.source_id else None,
        "calibration": calibration_payload(calibration) if calibration else None,
        "calibration_check": check.as_dict(),
        "image": {
            "path": run.image_path,
            "thumb_path": run.thumbnail_path,
            "width": run.image_width,
            "height": run.image_height,
            "sha256": run.image_sha256,
            "url": f"/api/v1/media/{run.image_path}",
            "thumb_url": f"/api/v1/media/{run.thumbnail_path}" if run.thumbnail_path else None,
        },
        "quality": run.quality,
        "candidate_count": run.candidate_count,
        "processed_ms": run.processed_ms,
        "notes": run.notes or [],
        "calibration_state": run.calibration_state,
        "data_origin": run.data_origin,
        "verification_status": run.verification_status,
        "media_kind": run.media_kind,
        "video_meta": run.video_meta,
        "created_at": run.created_at.isoformat(),
        "created_by": run.created_by,
    }
    if include_candidates:
        payload["candidates"] = [candidate_payload(c) for c in run.candidates]
    return payload


def event_payload(e: IncidentEvent) -> dict[str, Any]:
    return {
        "id": e.id,
        "event_type": e.event_type,
        "from_status": e.from_status,
        "to_status": e.to_status,
        "note": e.note,
        "actor_label": e.actor_label,
        "meta": e.meta,
        "occurred_at": e.occurred_at.isoformat(),
    }


def alert_brief(a: Alert) -> dict[str, Any]:
    return {
        "id": a.id,
        "channel": a.channel,
        "state": a.state,
        "created_at": a.created_at.isoformat(),
        "queued_at": a.queued_at.isoformat() if a.queued_at else None,
        "sent_at": a.sent_at.isoformat() if a.sent_at else None,
        "acknowledged_at": a.acknowledged_at.isoformat() if a.acknowledged_at else None,
        "delivery_latency_ms": a.delivery_latency_ms,
        "receipt_id": a.receipt_id,
        "data_origin": a.data_origin,
        "verification_status": a.verification_status,
    }


def outcome_payload(o: OutcomeRecord) -> dict[str, Any]:
    return {
        "id": o.id,
        "intervention": o.intervention,
        "outcome_type": o.outcome_type,
        "downtime_minutes": o.downtime_minutes,
        "data_origin": o.data_origin,
        "verification_status": o.verification_status,
        "notes": o.notes,
        "recorded_at": o.recorded_at.isoformat(),
    }


def incident_summary_payload(i: Incident) -> dict[str, Any]:
    return {
        "id": i.id,
        "code": i.code,
        "title": i.title,
        "status": i.status,
        "risk_class": i.risk_class,
        "equipment": {"id": i.equipment.id, "code": i.equipment.code, "name": i.equipment.name}
        if i.equipment
        else None,
        "opened_at": i.opened_at.isoformat(),
        "acknowledged_at": i.acknowledged_at.isoformat() if i.acknowledged_at else None,
        "resolved_at": i.resolved_at.isoformat() if i.resolved_at else None,
        "closed_at": i.closed_at.isoformat() if i.closed_at else None,
        "data_origin": i.data_origin,
        "verification_status": i.verification_status,
        "alert_count": len(i.alerts),
        "candidate_id": i.candidate_id,
    }


def incident_detail_payload(i: Incident, *, allowed: list[str], graph: dict[str, Any]) -> dict[str, Any]:
    payload = incident_summary_payload(i)
    payload.update(
        {
            "summary": i.summary,
            "assessment": assessment_payload(i.assessment),
            "candidate": candidate_payload(i.candidate, include_contour=True) if i.candidate else None,
            "run": run_payload(i.candidate.run, include_candidates=False) if i.candidate else None,
            "events": [event_payload(e) for e in i.events],
            "alerts": [alert_brief(a) for a in i.alerts],
            "outcomes": [outcome_payload(o) for o in i.outcomes],
            "allowed_transitions": allowed,
            "evidence_graph": graph,
        }
    )
    return payload
