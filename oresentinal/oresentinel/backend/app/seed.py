"""Deterministic demonstration data.

Everything created here is labelled `DEMO` (or, for alert records that were never
transported, `SIMULATED`). Seeded detection runs are produced by running the real
detector on locally generated bench scenes, so candidate geometry, measurements and
risk classes are genuine outputs of the pipeline applied to synthetic imagery.
"""

from __future__ import annotations

import logging
import secrets
from datetime import timedelta
from typing import Any

import cv2
import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.datasets.bench import HEIGHT, WIDTH, encode_jpeg, make_scene
from app.detection.service import create_run
from app.evaluation.service import evaluate_dataset
from app.incidents.service import create_incident, transition
from app.media import storage
from app.models.entities import (
    Alert,
    AlertState,
    AuditRecord,
    CalibrationProfile,
    Conversation,
    DataOrigin,
    DetectionCandidate,
    DetectionRun,
    DowntimeRecord,
    EquipmentProfile,
    EvaluationDataset,
    EvaluationResult,
    GroundTruthAnnotation,
    HealthObservation,
    Incident,
    IncidentEvent,
    IncidentStatus,
    MaterialSource,
    Message,
    OutcomeRecord,
    QueuedEvent,
    RiskAssessment,
    Role,
    User,
    VerificationStatus,
    utcnow,
)
from app.queue.service import drain

logger = logging.getLogger("oresentinel.seed")

DEMO_PASSWORD = get_settings().demo_password
DEMO_EMAILS = {
    "admin": get_settings().demo_admin_email,
    "analyst": get_settings().demo_analyst_email,
    "viewer": get_settings().demo_viewer_email,
}


def _user(db: Session, email: str, name: str, role: Role) -> User:
    row = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if row is None:
        row = User(email=email, name=name, role=role.value, password_hash=hash_password(DEMO_PASSWORD))
        db.add(row)
        db.flush()
    return row


def ensure_base(db: Session) -> dict[str, Any]:
    settings = get_settings()
    settings.ensure_dirs()
    analyst = _user(db, DEMO_EMAILS["analyst"], "A. Mahato", Role.ANALYST)
    admin = _user(db, DEMO_EMAILS["admin"], "R. Sengupta", Role.ADMINISTRATOR)
    viewer = _user(db, DEMO_EMAILS["viewer"], "S. Nair", Role.VIEWER)

    source_specs = [
        {
            "code": "CAM-PRIMARY-FEED",
            "name": "Primary feed bench",
            "kind": "camera",
            "location": "Primary crushing station, bench view",
            "description": (
                "Representative framing used to prototype the baseline. No plant camera is connected; "
                "images are uploaded manually."
            ),
        },
        {
            "code": "UPLOAD-LAB",
            "name": "Analysis upload",
            "kind": "upload",
            "location": "Workstation",
            "description": "Any image uploaded for offline candidate analysis.",
        },
        {
            "code": "CONE-FEED",
            "name": "Secondary cone feed",
            "kind": "camera",
            "location": "Secondary crushing, conveyor transfer",
            "description": "Close framing of the cone feed belt for the 1600x900 reference setup.",
        },
    ]
    for spec in source_specs:
        if db.execute(select(MaterialSource).where(MaterialSource.code == spec["code"])).scalar_one_or_none() is None:
            db.add(MaterialSource(**spec))
    db.flush()

    equipment_specs = [
        {
            "code": "GYR-01",
            "name": "Primary Gyratory #1",
            "kind": "gyratory",
            "stage": "Primary",
            "location": "Primary crushing house",
            "warning_threshold_mm": 680,
            "max_threshold_mm": 800,
            "threshold_source": "Demo configuration carried over from the previous project",
            "threshold_verified": False,
            "nominal_capacity_tph": 1250,
            "feed_opening_mm": 1100,
            "notes": "Demo thresholds for prototype evaluation only. Not a certified equipment specification.",
        },
        {
            "code": "JAW-02",
            "name": "Primary Jaw #2",
            "kind": "jaw",
            "stage": "Primary",
            "location": "Primary crushing house, line 2",
            "warning_threshold_mm": 640,
            "max_threshold_mm": 750,
            "threshold_source": "Demo configuration carried over from the previous project",
            "threshold_verified": False,
            "nominal_capacity_tph": 420,
            "feed_opening_mm": 900,
            "notes": "Demo thresholds for prototype evaluation only.",
        },
        {
            "code": "CONE-01",
            "name": "Secondary Cone #1",
            "kind": "cone",
            "stage": "Secondary",
            "location": "Secondary crushing, closed circuit",
            "warning_threshold_mm": 190,
            "max_threshold_mm": 220,
            "threshold_source": "Demo configuration carried over from the previous project",
            "threshold_verified": False,
            "nominal_capacity_tph": 310,
            "feed_opening_mm": 260,
            "notes": "Demo thresholds for prototype evaluation only.",
        },
    ]
    for spec in equipment_specs:
        if db.execute(select(EquipmentProfile).where(EquipmentProfile.code == spec["code"])).scalar_one_or_none() is None:
            db.add(EquipmentProfile(**spec))
    db.flush()

    sources = {s.code: s for s in db.execute(select(MaterialSource)).scalars()}
    calibration_specs = [
        {
            "code": "CAL-BENCH-1600",
            "name": "Bench reference 1600x900",
            "source_code": "CAM-PRIMARY-FEED",
            "method": "reference_object",
            "px_per_mm": 0.55,
            "image_width": WIDTH,
            "image_height": HEIGHT,
            "uncertainty_pct": 4.0,
            "reference_evidence": (
                "Reference bar of known length placed on the belt at the reference distance; "
                "scale derived once for the demo bench setup."
            ),
            "verification_status": VerificationStatus.UNVERIFIED.value,
            "data_origin": DataOrigin.DEMO.value,
            "applicable_stage": "Primary",
            "notes": (
                "Applies only to 1600x900 frames from the demo bench framing. "
                "Uploaded images at other resolutions are not scaled with this profile."
            ),
        },
        {
            "code": "CAL-CONE-1600",
            "name": "Cone feed reference 1600x900",
            "source_code": "CONE-FEED",
            "method": "reference_object",
            "px_per_mm": 0.72,
            "image_width": WIDTH,
            "image_height": HEIGHT,
            "uncertainty_pct": 6.5,
            "reference_evidence": "Reference plate photographed at the transfer point.",
            "verification_status": VerificationStatus.UNVERIFIED.value,
            "data_origin": DataOrigin.DEMO.value,
            "applicable_stage": "Secondary",
            "notes": "Demo calibration. No independent survey evidence is held.",
        },
        {
            "code": "CAL-LAB-UNVERIFIED",
            "name": "Lab lens (unverified)",
            "source_code": "UPLOAD-LAB",
            "method": "camera_matrix",
            "px_per_mm": 1.45,
            "image_width": 1920,
            "image_height": 1080,
            "uncertainty_pct": 12.0,
            "reference_evidence": "Legacy value retained for comparison only.",
            "verification_status": VerificationStatus.UNVERIFIED.value,
            "data_origin": DataOrigin.UNKNOWN.value,
            "applicable_stage": "Any",
            "notes": (
                "Kept deliberately as an example of an unverified factor inherited from the previous "
                "project. It does not apply to 1600x900 bench frames."
            ),
        },
    ]
    for spec in calibration_specs:
        payload = dict(spec)
        source_code = payload.pop("source_code")
        existing = db.execute(
            select(CalibrationProfile).where(CalibrationProfile.code == payload["code"])
        ).scalar_one_or_none()
        if existing is None:
            db.add(
                CalibrationProfile(
                    **payload,
                    source_id=sources[source_code].id if source_code in sources else None,
                )
            )
    db.commit()
    return {
        "users": {"admin": admin, "analyst": analyst, "viewer": viewer},
        "equipment": {e.code: e for e in db.execute(select(EquipmentProfile)).scalars()},
        "sources": {s.code: s for s in db.execute(select(MaterialSource)).scalars()},
        "calibration": {c.code: c for c in db.execute(select(CalibrationProfile)).scalars()},
    }


RUN_PLAN: list[dict[str, Any]] = [
    {"seed": 13, "equipment": "GYR-01", "calibration": "CAL-BENCH-1600", "source": "CAM-PRIMARY-FEED", "days_ago": 21},
    {"seed": 26, "equipment": "JAW-02", "calibration": "CAL-BENCH-1600", "source": "CAM-PRIMARY-FEED", "days_ago": 17},
    {"seed": 39, "equipment": "CONE-01", "calibration": "CAL-CONE-1600", "source": "CONE-FEED", "days_ago": 12},
    {"seed": 52, "equipment": "GYR-01", "calibration": "CAL-BENCH-1600", "source": "CAM-PRIMARY-FEED", "days_ago": 8},
    {"seed": 65, "equipment": "JAW-02", "calibration": "CAL-BENCH-1600", "source": "CAM-PRIMARY-FEED", "days_ago": 4},
    {"seed": 78, "equipment": "GYR-01", "calibration": "CAL-BENCH-1600", "source": "CAM-PRIMARY-FEED", "days_ago": 2},
    # Deliberate calibration mismatch: the profile was recorded at 1920x1080, so this
    # 1600x900 frame cannot be scaled and the assessment must return INSUFFICIENT DATA.
    {"seed": 91, "equipment": "GYR-01", "calibration": "CAL-LAB-UNVERIFIED", "source": "UPLOAD-LAB", "days_ago": 5},
]


def _blank_scene() -> bytes:
    image = np.full((HEIGHT, WIDTH, 3), 118, dtype=np.uint8)
    return encode_jpeg(image, quality=88)


def _demo_runs(db: Session, base: dict[str, Any]) -> list[DetectionRun]:
    analyst: User = base["users"]["analyst"]
    runs: list[DetectionRun] = []
    for plan in RUN_PLAN:
        scene = make_scene(plan["seed"])
        equipment = base["equipment"][plan["equipment"]]
        calibration = base["calibration"][plan["calibration"]]
        run = create_run(
            db,
            actor=analyst,
            equipment_id=equipment.id,
            data=encode_jpeg(scene.image),
            filename=f"bench-{plan['seed']}.jpg",
            source_id=base["sources"][plan["source"]].id,
            calibration_profile_id=calibration.id,
            data_origin=DataOrigin.DEMO,
            notes=["Synthetic bench scene generated by the seed script."],
        )
        created = utcnow() - timedelta(days=plan["days_ago"], hours=3, minutes=plan["seed"] % 47)
        run.created_at = created
        for candidate in run.candidates:
            candidate.created_at = created
            if candidate.assessment:
                candidate.assessment.created_at = created
        runs.append(run)

    blank = create_run(
        db,
        actor=analyst,
        equipment_id=base["equipment"]["GYR-01"].id,
        data=_blank_scene(),
        filename="calibration-blank.jpg",
        source_id=base["sources"]["CAM-PRIMARY-FEED"].id,
        data_origin=DataOrigin.DEMO,
        notes=["Uniform test frame: the pipeline must not report a boulder here."],
    )
    blank.created_at = utcnow() - timedelta(days=1, hours=5)
    db.commit()
    return runs


def _pick(run: DetectionRun, classification: str | None = None):
    for candidate in run.candidates:
        if candidate.assessment is None:
            continue
        if classification is None or candidate.assessment.classification == classification:
            return candidate
    return None


def _historical_incident(
    db: Session,
    base: dict[str, Any],
    candidate,
    title: str,
    summary: str,
    days_ago: int,
    lifecycle: list[str],
    downtime_minutes: float | None = None,
) -> Incident:
    analyst: User = base["users"]["analyst"]
    incident = create_incident(
        db,
        actor=analyst,
        equipment_id=candidate.run.equipment_id,
        candidate_id=candidate.id,
        title=title,
        summary=summary,
    )
    opened = utcnow() - timedelta(days=days_ago, hours=2)
    step_minutes = 6
    for index, status in enumerate(lifecycle):
        incident.opened_at = opened
        transition(
            db,
            actor=analyst,
            incident=incident,
            to_status=status,
            note=(
                "Detection reviewed against the recorded frame. Physical size depends on the demo calibration."
                if status == IncidentStatus.UNDER_REVIEW.value
                else (
                    "Reviewed and closed without an alert: the candidate is under the configured warning threshold."
                    if status == IncidentStatus.CLOSED.value
                    else ""
                )
            ),
            downtime_minutes=downtime_minutes if status == IncidentStatus.RESOLVED.value else None,
            intervention="Material isolated from the feed and removed before the next pass."
            if status == IncidentStatus.RESOLVED.value
            else "",
            raise_alert=False,
        )
        if incident.alerts:
            break

    opened_at = utcnow() - timedelta(days=days_ago, hours=2)
    incident.opened_at = opened_at
    for alert in incident.alerts:
        db.delete(alert)
    db.flush()
    simulated = Alert(
        incident_id=incident.id,
        candidate_id=candidate.id,
        channel="SIMULATED_HISTORICAL",
        destination="Simulated historical record (no transport attempted)",
        state=AlertState.SIMULATED.value,
        created_at=opened_at + timedelta(minutes=1),
        data_origin=DataOrigin.DEMO.value,
        verification_status=VerificationStatus.NOT_APPLICABLE.value,
        evidence={
            "note": "Demonstration alert record. No delivery was attempted, so no receipt or latency exists."
        },
    )
    db.add(simulated)

    cursor = opened_at
    for event in sorted(incident.events, key=lambda e: e.id):
        cursor = cursor + timedelta(minutes=step_minutes)
        event.occurred_at = cursor
        event.meta = {**(event.meta or {}), "demo": True}
    if lifecycle:
        incident.acknowledged_at = opened_at + timedelta(minutes=9) if "ACKNOWLEDGED" in lifecycle else None
        incident.resolved_at = opened_at + timedelta(minutes=32) if "RESOLVED" in lifecycle else None
        incident.closed_at = opened_at + timedelta(minutes=48) if "CLOSED" in lifecycle else None
    incident.data_origin = DataOrigin.DEMO.value
    db.commit()
    db.refresh(incident)
    return incident


def _seed_demo_records(db: Session, base: dict[str, Any]) -> dict[str, Any]:
    analyst: User = base["users"]["analyst"]
    runs = _demo_runs(db, base)
    created: dict[str, Any] = {"runs": [r.public_id for r in runs]}

    high_1 = _pick(runs[0], "HIGH") or _pick(runs[0])
    high_2 = _pick(runs[1], "HIGH") or _pick(runs[1])
    high_3 = _pick(runs[2], "HIGH") or _pick(runs[2])
    low_4 = _pick(runs[3], "LOW") or _pick(runs[3], "MEDIUM") or _pick(runs[3])
    high_5 = _pick(runs[4], "HIGH") or _pick(runs[4])

    incidents: list[Incident] = []
    if high_1:
        incidents.append(
            _historical_incident(
                db,
                base,
                high_1,
                "Oversized material on primary feed",
                "Candidate exceeds the configured maximum threshold for the primary gyratory.",
                days_ago=16,
                lifecycle=["ALERTED", "ACKNOWLEDGED", "UNDER_REVIEW"],
            )
        )
    if high_2:
        incidents.append(
            _historical_incident(
                db,
                base,
                high_2,
                "Jaw feed blocked by oversized lump",
                "Feed stopped briefly while the lump was broken at the grizzly.",
                days_ago=11,
                lifecycle=["ALERTED", "ACKNOWLEDGED", "UNDER_REVIEW", "RESOLVED"],
                downtime_minutes=28.0,
            )
        )
    if high_3:
        incidents.append(
            _historical_incident(
                db,
                base,
                high_3,
                "Cone feed oversize review",
                "Candidate measured above the cone maximum under the cone calibration profile.",
                days_ago=6,
                lifecycle=["ALERTED", "ACKNOWLEDGED", "UNDER_REVIEW", "RESOLVED", "CLOSED"],
                downtime_minutes=14.5,
            )
        )
    if low_4:
        incidents.append(
            _historical_incident(
                db,
                base,
                low_4,
                "Candidate below warning threshold",
                "Reviewed and closed. Size is under the configured warning threshold.",
                days_ago=3,
                lifecycle=["CLOSED"],
            )
        )
    created["incidents"] = [i.code for i in incidents]

    # One live alert cycle today, delivered to the real local test receiver.
    live_incident = None
    if high_5:
        live_incident = create_incident(
            db,
            actor=analyst,
            equipment_id=high_5.run.equipment_id,
            candidate_id=high_5.id,
            title="Live alert cycle on the jaw feed",
            summary=(
                "Raised to exercise the alert transport and acknowledgment path. "
                "Delivery receipts come from the in-process local test receiver."
            ),
        )
        transition(db, actor=analyst, incident=live_incident, to_status="ALERTED", note="Alert raised for the local receiver.")
    created["live_incident"] = live_incident.code if live_incident else None

    # A second open incident left at DETECTED so the review queue is not empty.
    pending_candidate = _pick(runs[5], "MEDIUM") or _pick(runs[5])
    if pending_candidate:
        pending = create_incident(
            db,
            actor=analyst,
            equipment_id=pending_candidate.run.equipment_id,
            candidate_id=pending_candidate.id,
            title="Detection awaiting first review",
            summary="Awaiting an analyst. No alert has been raised.",
        )
        created["pending_incident"] = pending.code

    drain(db, limit=20)
    if live_incident:
        db.refresh(live_incident)
        for alert in live_incident.alerts:
            if alert.state == AlertState.DELIVERED.value:
                transition(
                    db,
                    actor=analyst,
                    incident=live_incident,
                    to_status="ACKNOWLEDGED",
                    note="Acknowledged at the workstation after reviewing the frame.",
                )
                break

    # A second alert event stays queued (never delivered) to show queue depth honestly.
    queued_candidate = runs[4].candidates[-1] if runs[4].candidates else _pick(runs[3])
    if queued_candidate:
        queued_incident = create_incident(
            db,
            actor=analyst,
            equipment_id=queued_candidate.run.equipment_id,
            candidate_id=queued_candidate.id,
            title="Queued alert awaiting dispatch",
            summary="Alert created and queued; the queue has not been drained yet.",
        )
        transition(db, actor=analyst, incident=queued_incident, to_status="ALERTED", note="Alert queued for dispatch.")
        created["queued_incident"] = queued_incident.code

    # Downtime history (90 days), explicitly demo.
    rng = np.random.default_rng(7)
    for equipment_code, base_count in (("GYR-01", 5), ("JAW-02", 4), ("CONE-01", 3)):
        equipment = base["equipment"][equipment_code]
        for index in range(base_count):
            days_ago = int(8 + index * 11 + rng.integers(0, 5))
            minutes = float(rng.choice([12.5, 18.0, 24.5, 31.0, 42.0, 55.5]))
            started = utcnow() - timedelta(days=days_ago, hours=int(rng.integers(1, 9)))
            db.add(
                DowntimeRecord(
                    equipment_id=equipment.id,
                    started_at=started,
                    ended_at=started + timedelta(minutes=minutes),
                    duration_minutes=minutes,
                    category=str(rng.choice(["UNPLANNED_STOP", "FEED_BLOCKAGE", "SCREEN_CHANGE", "PLANNED_MAINTENANCE"])),
                    cause=str(rng.choice(["Oversized lump at feed", "Belt tracking adjustment", "Planned liner inspection", "Transfer chute blockage"])),
                    source=DataOrigin.DEMO.value,
                    verification_status=VerificationStatus.UNVERIFIED.value,
                    cost_per_hour_inr=450000.0,
                    notes="Synthetic demonstration downtime record.",
                )
            )
    db.commit()

    # Evaluation dataset: 8 generated bench scenes with exact annotations.
    dataset = db.execute(select(EvaluationDataset).where(EvaluationDataset.code == "DS-BENCH-01")).scalar_one_or_none()
    if dataset is None:
        dataset = EvaluationDataset(
            code="DS-BENCH-01",
            name="Synthetic bench scenes (held out)",
            version="1.0.0",
            split="HELD_OUT",
            description=(
                "Eight locally generated belt scenes with exact object boxes. Held out from any tuning; "
                "used only to measure the baseline honestly. Synthetic imagery, not plant footage."
            ),
            license="Project-generated synthetic data",
            source="Generated by backend/app/datasets/bench.py",
            data_origin=DataOrigin.DEMO.value,
            verification_status=VerificationStatus.PARTIAL.value,
        )
        db.add(dataset)
        db.flush()
        calibration = base["calibration"]["CAL-BENCH-1600"]
        settings = get_settings()
        directory = settings.media_dir / "dataset" / dataset.code
        directory.mkdir(parents=True, exist_ok=True)
        for index, seed in enumerate(range(101, 109)):
            scene = make_scene(seed * 7)
            path = directory / f"scene-{index + 1:02d}.jpg"
            encoded_scene = encode_jpeg(scene.image)
            path.write_bytes(encoded_scene)
            storage.put(f"dataset/{dataset.code}/{path.name}", encoded_scene)
            objects = []
            for obj in scene.objects:
                objects.append(
                    {
                        **obj,
                        "size_mm": round(obj["major_axis_px"] / calibration.px_per_mm, 1),
                    }
                )
            db.add(
                GroundTruthAnnotation(
                    dataset_id=dataset.id,
                    image_path=f"dataset/{dataset.code}/{path.name}",
                    image_width=WIDTH,
                    image_height=HEIGHT,
                    equipment_code="GYR-01",
                    objects=objects,
                    data_origin=DataOrigin.DEMO.value,
                )
            )
        dataset.item_count = 8
        db.commit()
        evaluate_dataset(
            db,
            dataset=dataset,
            actor=analyst,
            iou_threshold=0.3,
            calibration=calibration,
        )

    # Health history for the demo environment (explicitly seeded, source='seed').
    if db.execute(select(HealthObservation).where(HealthObservation.source == "seed")).scalars().first() is None:
        rng = np.random.default_rng(11)
        for hours_ago in range(72, 0, -3):
            for service in ("api", "database", "detection_worker"):
                degraded = bool(rng.random() < 0.06)
                db.add(
                    HealthObservation(
                        service=service,
                        status="DEGRADED" if degraded else "HEALTHY",
                        latency_ms=float(round(rng.uniform(4, 26), 2)),
                        detail="Seeded demonstration observation.",
                        version="seed",
                        source="seed",
                        checked_at=utcnow() - timedelta(hours=hours_ago),
                    )
                )
        db.commit()

    admin: User = base["users"]["admin"]
    if not db.execute(select(Conversation).where(Conversation.user_id == admin.id)).scalars().first():
        conversation = Conversation(
            public_id=f"conv_{secrets.token_hex(6)}",
            user_id=admin.id,
            title="Where do the demo numbers come from?",
        )
        db.add(conversation)
        db.flush()
        db.add(
            Message(
                conversation_id=conversation.id,
                role="user",
                content="Which metrics are based on demo data?",
            )
        )
        db.add(
            Message(
                conversation_id=conversation.id,
                role="assistant",
                content=(
                    "**Local summary — no AI provider is connected.**\n\n"
                    "### Data provenance\n\n"
                    "- Demonstration records exist as both sealed-on-device samples and demo downtime records.\n"
                    "- Every seeded detection, incident, alert record and downtime row carries `data_origin = DEMO`.\n"
                    "- The alert that reached the local test receiver today carries a real receipt; historical "
                    "alerts are marked `SIMULATED` because no transport was attempted.\n\n"
                    "### Limits\n\n"
                    "- Synthetic bench imagery is not plant footage.\n"
                    "- Demo thresholds are not certified equipment specifications."
                ),
                provider="local-summarizer",
                sources=[{"type": "analytics", "id": "provenance", "label": "Provenance breakdown", "data_origin": "DEMO"}],
            )
        )
        db.commit()

    return created


def seed_all(db: Session) -> dict[str, Any]:
    base = ensure_base(db)
    existing = db.execute(select(DetectionRun).where(DetectionRun.data_origin == DataOrigin.DEMO.value)).scalars().first()
    if existing is not None:
        return {"seeded": False, "reason": "Demo records already present."}
    result = _seed_demo_records(db, base)
    logger.info("Seeded demo records: %s", result)
    return {"seeded": True, **result}


def reset_demo_data(db: Session) -> dict[str, Any]:
    """Replace demo records only. Users, equipment, sources and calibration stay put."""
    from sqlalchemy import delete

    base = ensure_base(db)
    incident_ids = [
        row
        for row in db.execute(
            select(Incident.id).where(Incident.data_origin == DataOrigin.DEMO.value)
        ).scalars()
    ]
    run_ids = [
        row
        for row in db.execute(
            select(DetectionRun.id).where(DetectionRun.data_origin == DataOrigin.DEMO.value)
        ).scalars()
    ]
    dataset_ids = [
        row
        for row in db.execute(
            select(EvaluationDataset.id).where(EvaluationDataset.data_origin == DataOrigin.DEMO.value)
        ).scalars()
    ]

    alert_ids = []
    if incident_ids:
        alert_ids = [
            row
            for row in db.execute(select(Alert.id).where(Alert.incident_id.in_(incident_ids))).scalars()
        ]
        db.execute(delete(OutcomeRecord).where(OutcomeRecord.incident_id.in_(incident_ids)))
        db.execute(delete(Alert).where(Alert.incident_id.in_(incident_ids)))
        db.execute(delete(IncidentEvent).where(IncidentEvent.incident_id.in_(incident_ids)))
        db.execute(delete(Incident).where(Incident.id.in_(incident_ids)))

    if run_ids:
        candidate_ids = [
            row
            for row in db.execute(
                select(DetectionCandidate.id).where(DetectionCandidate.run_id.in_(run_ids))
            ).scalars()
        ]
        if candidate_ids:
            db.execute(delete(RiskAssessment).where(RiskAssessment.candidate_id.in_(candidate_ids)))
        db.execute(delete(DetectionRun).where(DetectionRun.id.in_(run_ids)))

    if dataset_ids:
        db.execute(delete(EvaluationResult).where(EvaluationResult.dataset_id.in_(dataset_ids)))
        db.execute(
            delete(GroundTruthAnnotation).where(GroundTruthAnnotation.dataset_id.in_(dataset_ids))
        )
        db.execute(delete(EvaluationDataset).where(EvaluationDataset.id.in_(dataset_ids)))

    db.execute(delete(DowntimeRecord).where(DowntimeRecord.source == DataOrigin.DEMO.value))
    db.execute(delete(HealthObservation).where(HealthObservation.source == "seed"))

    if alert_ids:
        db.execute(delete(QueuedEvent).where(QueuedEvent.event_uid.in_([f"alert-{i}" for i in alert_ids])))
    for event in list(db.execute(select(QueuedEvent).where(QueuedEvent.event_type == "alert.dispatch")).scalars()):
        alert_id = event.payload.get("alert_id")
        if alert_id is not None and db.get(Alert, int(alert_id)) is None:
            db.execute(delete(QueuedEvent).where(QueuedEvent.id == event.id))
    db.commit()

    result = _seed_demo_records(db, base)
    return {
        "reset": True,
        "incidents_removed": len(incident_ids),
        "runs_removed": len(run_ids),
        **result,
    }


def seed_cli() -> None:
    from app.core.db import SessionLocal, init_schema

    init_schema()
    with SessionLocal() as db:
        result = seed_all(db)
        print(result)


if __name__ == "__main__":
    seed_cli()
