"""Normalised schema for OreSentinel AI (SQLite via SQLAlchemy 2)."""

from __future__ import annotations

import enum
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base

SCHEMA_VERSION = "1.0.0"


def utcnow() -> datetime:
    """Naive UTC timestamp — SQLite stores no timezone, so we standardise here."""
    return datetime.now(UTC).replace(tzinfo=None)


class Role(str, enum.Enum):
    VIEWER = "VIEWER"
    ANALYST = "ANALYST"
    ADMINISTRATOR = "ADMINISTRATOR"


ROLE_RANK = {Role.VIEWER: 1, Role.ANALYST: 2, Role.ADMINISTRATOR: 3}


class DataOrigin(str, enum.Enum):
    MEASURED = "MEASURED"
    OPERATOR_RECORDED = "OPERATOR_RECORDED"
    IMPORTED = "IMPORTED"
    ESTIMATED = "ESTIMATED"
    SIMULATED = "SIMULATED"
    DEMO = "DEMO"
    UNKNOWN = "UNKNOWN"


class VerificationStatus(str, enum.Enum):
    VERIFIED = "VERIFIED"
    UNVERIFIED = "UNVERIFIED"
    PARTIAL = "PARTIAL"
    NOT_APPLICABLE = "NOT_APPLICABLE"


class DetectionStatus(str, enum.Enum):
    COMPLETED = "COMPLETED"
    NO_CANDIDATES = "NO_CANDIDATES"
    INSUFFICIENT_QUALITY = "INSUFFICIENT_QUALITY"
    FAILED = "FAILED"


class RiskClass(str, enum.Enum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"


class IncidentStatus(str, enum.Enum):
    DETECTED = "DETECTED"
    ALERTED = "ALERTED"
    ACKNOWLEDGED = "ACKNOWLEDGED"
    UNDER_REVIEW = "UNDER_REVIEW"
    RESOLVED = "RESOLVED"
    CLOSED = "CLOSED"


class AlertState(str, enum.Enum):
    CREATED = "CREATED"
    QUEUED = "QUEUED"
    SIMULATED = "SIMULATED"
    DELIVERY_UNVERIFIED = "DELIVERY_UNVERIFIED"
    DELIVERED = "DELIVERED"
    FAILED = "FAILED"
    ACKNOWLEDGED = "ACKNOWLEDGED"


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)


# ---------------------------------------------------------------------------
# Identity and audit
# ---------------------------------------------------------------------------
class User(Base, TimestampMixin):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[str] = mapped_column(String(32), default=Role.VIEWER.value, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime)


class SessionToken(Base):
    __tablename__ = "session_tokens"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class AuditRecord(Base):
    __tablename__ = "audit_records"

    id: Mapped[int] = mapped_column(primary_key=True)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    action: Mapped[str] = mapped_column(String(120), index=True)
    entity_type: Mapped[str] = mapped_column(String(80))
    entity_id: Mapped[str | None] = mapped_column(String(80))
    detail: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)


class SettingRecord(Base):
    __tablename__ = "settings"

    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    value: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    updated_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)


# ---------------------------------------------------------------------------
# Plant configuration
# ---------------------------------------------------------------------------
class EquipmentProfile(Base, TimestampMixin):
    __tablename__ = "equipment_profiles"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120))
    kind: Mapped[str] = mapped_column(String(40))  # gyratory | jaw | cone
    stage: Mapped[str] = mapped_column(String(60), default="Primary")
    location: Mapped[str] = mapped_column(String(120), default="")
    warning_threshold_mm: Mapped[float] = mapped_column(Float)
    max_threshold_mm: Mapped[float] = mapped_column(Float)
    threshold_source: Mapped[str] = mapped_column(String(160), default="Demo configuration")
    threshold_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    nominal_capacity_tph: Mapped[float | None] = mapped_column(Float)
    feed_opening_mm: Mapped[float | None] = mapped_column(Float)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    notes: Mapped[str] = mapped_column(Text, default="")


class MaterialSource(Base, TimestampMixin):
    __tablename__ = "material_sources"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120))
    kind: Mapped[str] = mapped_column(String(40))  # camera | upload | import
    location: Mapped[str] = mapped_column(String(160), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class CalibrationProfile(Base, TimestampMixin):
    __tablename__ = "calibration_profiles"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120))
    source_id: Mapped[int | None] = mapped_column(ForeignKey("material_sources.id", ondelete="SET NULL"))
    method: Mapped[str] = mapped_column(String(60))  # reference_object | survey | camera_matrix
    px_per_mm: Mapped[float] = mapped_column(Float)
    image_width: Mapped[int] = mapped_column(Integer)
    image_height: Mapped[int] = mapped_column(Integer)
    uncertainty_pct: Mapped[float] = mapped_column(Float, default=5.0)
    reference_evidence: Mapped[str] = mapped_column(Text, default="")
    verification_status: Mapped[str] = mapped_column(String(32), default=VerificationStatus.UNVERIFIED.value)
    data_origin: Mapped[str] = mapped_column(String(32), default=DataOrigin.DEMO.value)
    applicable_stage: Mapped[str] = mapped_column(String(60), default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    source: Mapped[MaterialSource | None] = relationship()


# ---------------------------------------------------------------------------
# Detection
# ---------------------------------------------------------------------------
class DetectionRun(Base):
    __tablename__ = "detection_runs"

    id: Mapped[int] = mapped_column(primary_key=True)
    public_id: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    equipment_id: Mapped[int] = mapped_column(ForeignKey("equipment_profiles.id"), index=True)
    source_id: Mapped[int | None] = mapped_column(ForeignKey("material_sources.id", ondelete="SET NULL"))
    calibration_profile_id: Mapped[int | None] = mapped_column(
        ForeignKey("calibration_profiles.id", ondelete="SET NULL")
    )
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    algorithm: Mapped[str] = mapped_column(String(60), default="classical_contour_v1")
    model_version: Mapped[str] = mapped_column(String(40), default="baseline-1.0.0")
    image_path: Mapped[str] = mapped_column(String(255))
    image_width: Mapped[int] = mapped_column(Integer)
    image_height: Mapped[int] = mapped_column(Integer)
    image_sha256: Mapped[str] = mapped_column(String(64), index=True)
    thumbnail_path: Mapped[str | None] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(32), index=True)
    status_reason: Mapped[str] = mapped_column(Text, default="")
    quality: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    candidate_count: Mapped[int] = mapped_column(Integer, default=0)
    processed_ms: Mapped[float] = mapped_column(Float, default=0.0)
    calibration_state: Mapped[str] = mapped_column(String(40), default="NOT_SELECTED")
    notes: Mapped[list[str]] = mapped_column(JSON, default=list)
    data_origin: Mapped[str] = mapped_column(String(32), default=DataOrigin.MEASURED.value)
    verification_status: Mapped[str] = mapped_column(String(32), default=VerificationStatus.UNVERIFIED.value)
    media_kind: Mapped[str] = mapped_column(String(20), default="image")
    video_meta: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)

    equipment: Mapped[EquipmentProfile] = relationship()
    source: Mapped[MaterialSource | None] = relationship()
    calibration: Mapped[CalibrationProfile | None] = relationship()
    candidates: Mapped[list[DetectionCandidate]] = relationship(
        back_populates="run", cascade="all, delete-orphan", order_by="DetectionCandidate.id"
    )


class DetectionCandidate(Base):
    __tablename__ = "detection_candidates"

    id: Mapped[int] = mapped_column(primary_key=True)
    run_id: Mapped[int] = mapped_column(ForeignKey("detection_runs.id", ondelete="CASCADE"), index=True)
    index: Mapped[int] = mapped_column(Integer, default=0)
    label: Mapped[str] = mapped_column(String(60), default="Oversized material candidate")
    # geometry in ORIGINAL image pixel coordinates
    bbox: Mapped[dict[str, Any]] = mapped_column(JSON)
    contour: Mapped[list[list[float]]] = mapped_column(JSON)
    area_px: Mapped[float] = mapped_column(Float)
    perimeter_px: Mapped[float] = mapped_column(Float)
    equivalent_diameter_px: Mapped[float] = mapped_column(Float)
    major_axis_px: Mapped[float] = mapped_column(Float)
    minor_axis_px: Mapped[float] = mapped_column(Float)
    aspect_ratio: Mapped[float] = mapped_column(Float)
    solidity: Mapped[float] = mapped_column(Float)
    edge_strength: Mapped[float] = mapped_column(Float, default=0.0)
    geometric_quality: Mapped[float] = mapped_column(Float)
    touches_border: Mapped[bool] = mapped_column(Boolean, default=False)
    detection_confidence: Mapped[float | None] = mapped_column(Float)
    confidence_source: Mapped[str] = mapped_column(String(60), default="UNAVAILABLE")
    # physical measurement (only when calibration valid & compatible)
    width_mm: Mapped[float | None] = mapped_column(Float)
    height_mm: Mapped[float | None] = mapped_column(Float)
    size_mm: Mapped[float | None] = mapped_column(Float)
    uncertainty_mm: Mapped[float | None] = mapped_column(Float)
    measurement_status: Mapped[str] = mapped_column(String(40), default="PIXEL_ONLY")
    calibration_profile_id: Mapped[int | None] = mapped_column(
        ForeignKey("calibration_profiles.id", ondelete="SET NULL")
    )
    frame_index: Mapped[int | None] = mapped_column(Integer)
    timestamp_ms: Mapped[int | None] = mapped_column(Integer)
    track_id: Mapped[str | None] = mapped_column(String(40), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    run: Mapped[DetectionRun] = relationship(back_populates="candidates")
    assessment: Mapped[RiskAssessment | None] = relationship(
        back_populates="candidate", uselist=False, cascade="all, delete-orphan"
    )


class RiskAssessment(Base):
    __tablename__ = "risk_assessments"

    id: Mapped[int] = mapped_column(primary_key=True)
    equipment_id: Mapped[int] = mapped_column(ForeignKey("equipment_profiles.id"), index=True)
    candidate_id: Mapped[int | None] = mapped_column(
        ForeignKey("detection_candidates.id", ondelete="CASCADE"), unique=True
    )
    calibration_profile_id: Mapped[int | None] = mapped_column(
        ForeignKey("calibration_profiles.id", ondelete="SET NULL")
    )
    classification: Mapped[str] = mapped_column(String(32), index=True)
    base_classification: Mapped[str] = mapped_column(String(32))
    observed_size_mm: Mapped[float | None] = mapped_column(Float)
    observed_size_px: Mapped[float | None] = mapped_column(Float)
    uncertainty_mm: Mapped[float | None] = mapped_column(Float)
    warning_threshold_mm: Mapped[float] = mapped_column(Float)
    max_threshold_mm: Mapped[float] = mapped_column(Float)
    measurement_status: Mapped[str] = mapped_column(String(40))
    boundary_uncertain: Mapped[bool] = mapped_column(Boolean, default=False)
    rationale: Mapped[str] = mapped_column(Text)
    policy_version: Mapped[str] = mapped_column(String(40), default="risk-1.0.0")
    data_origin: Mapped[str] = mapped_column(String(32), default=DataOrigin.MEASURED.value)
    verification_status: Mapped[str] = mapped_column(String(32), default=VerificationStatus.UNVERIFIED.value)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)

    equipment: Mapped[EquipmentProfile] = relationship()
    candidate: Mapped[DetectionCandidate | None] = relationship(back_populates="assessment")


# ---------------------------------------------------------------------------
# Incidents and response
# ---------------------------------------------------------------------------
class Incident(Base, TimestampMixin):
    __tablename__ = "incidents"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    equipment_id: Mapped[int] = mapped_column(ForeignKey("equipment_profiles.id"), index=True)
    candidate_id: Mapped[int | None] = mapped_column(ForeignKey("detection_candidates.id", ondelete="SET NULL"))
    assessment_id: Mapped[int | None] = mapped_column(ForeignKey("risk_assessments.id", ondelete="SET NULL"))
    status: Mapped[str] = mapped_column(String(32), index=True)
    risk_class: Mapped[str] = mapped_column(String(32), index=True)
    title: Mapped[str] = mapped_column(String(160))
    summary: Mapped[str] = mapped_column(Text, default="")
    opened_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    assigned_to: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    opened_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime)
    data_origin: Mapped[str] = mapped_column(String(32), default=DataOrigin.DEMO.value, index=True)
    verification_status: Mapped[str] = mapped_column(String(32), default=VerificationStatus.UNVERIFIED.value)

    equipment: Mapped[EquipmentProfile] = relationship()
    candidate: Mapped[DetectionCandidate | None] = relationship()
    assessment: Mapped[RiskAssessment | None] = relationship()
    events: Mapped[list[IncidentEvent]] = relationship(
        back_populates="incident", cascade="all, delete-orphan", order_by="IncidentEvent.occurred_at"
    )
    alerts: Mapped[list[Alert]] = relationship(back_populates="incident", order_by="Alert.created_at")
    outcomes: Mapped[list[OutcomeRecord]] = relationship(back_populates="incident")


class IncidentEvent(Base):
    __tablename__ = "incident_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    incident_id: Mapped[int] = mapped_column(ForeignKey("incidents.id", ondelete="CASCADE"), index=True)
    event_type: Mapped[str] = mapped_column(String(40))
    from_status: Mapped[str | None] = mapped_column(String(32))
    to_status: Mapped[str | None] = mapped_column(String(32))
    note: Mapped[str] = mapped_column(Text, default="")
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    actor_label: Mapped[str] = mapped_column(String(120), default="System")
    meta: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    occurred_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)

    incident: Mapped[Incident] = relationship(back_populates="events")


class Alert(Base):
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(primary_key=True)
    incident_id: Mapped[int | None] = mapped_column(ForeignKey("incidents.id", ondelete="CASCADE"), index=True)
    candidate_id: Mapped[int | None] = mapped_column(ForeignKey("detection_candidates.id", ondelete="SET NULL"))
    channel: Mapped[str] = mapped_column(String(60), default="LOCAL_TEST_RECEIVER")
    destination: Mapped[str] = mapped_column(String(160), default="")
    state: Mapped[str] = mapped_column(String(32), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)
    queued_at: Mapped[datetime | None] = mapped_column(DateTime)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime)
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime)
    delivery_latency_ms: Mapped[float | None] = mapped_column(Float)
    receipt_id: Mapped[str | None] = mapped_column(String(80))
    failure_reason: Mapped[str | None] = mapped_column(Text)
    evidence: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    data_origin: Mapped[str] = mapped_column(String(32), default=DataOrigin.SIMULATED.value)
    verification_status: Mapped[str] = mapped_column(String(32), default=VerificationStatus.UNVERIFIED.value)

    incident: Mapped[Incident | None] = relationship(back_populates="alerts")


class OutcomeRecord(Base):
    __tablename__ = "outcome_records"

    id: Mapped[int] = mapped_column(primary_key=True)
    incident_id: Mapped[int] = mapped_column(ForeignKey("incidents.id", ondelete="CASCADE"), index=True)
    intervention: Mapped[str] = mapped_column(Text, default="")
    outcome_type: Mapped[str] = mapped_column(String(60), default="REVIEWED")
    downtime_minutes: Mapped[float | None] = mapped_column(Float)
    records_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    data_origin: Mapped[str] = mapped_column(String(32), default=DataOrigin.OPERATOR_RECORDED.value)
    verification_status: Mapped[str] = mapped_column(String(32), default=VerificationStatus.UNVERIFIED.value)
    notes: Mapped[str] = mapped_column(Text, default="")
    recorded_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    incident: Mapped[Incident] = relationship(back_populates="outcomes")


class DowntimeRecord(Base):
    __tablename__ = "downtime_records"

    id: Mapped[int] = mapped_column(primary_key=True)
    equipment_id: Mapped[int] = mapped_column(ForeignKey("equipment_profiles.id"), index=True)
    started_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime)
    duration_minutes: Mapped[float | None] = mapped_column(Float)
    category: Mapped[str] = mapped_column(String(60), default="UNPLANNED_STOP")
    cause: Mapped[str] = mapped_column(String(200), default="")
    source: Mapped[str] = mapped_column(String(32), default=DataOrigin.OPERATOR_RECORDED.value)
    verification_status: Mapped[str] = mapped_column(String(32), default=VerificationStatus.UNVERIFIED.value)
    cost_per_hour_inr: Mapped[float | None] = mapped_column(Float)
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    equipment: Mapped[EquipmentProfile] = relationship()


# ---------------------------------------------------------------------------
# Evaluation
# ---------------------------------------------------------------------------
class EvaluationDataset(Base, TimestampMixin):
    __tablename__ = "evaluation_datasets"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(160))
    version: Mapped[str] = mapped_column(String(40))
    split: Mapped[str] = mapped_column(String(20), default="HELD_OUT")
    description: Mapped[str] = mapped_column(Text, default="")
    license: Mapped[str] = mapped_column(String(120), default="Original synthetic annotations")
    source: Mapped[str] = mapped_column(String(200), default="Project-generated")
    data_origin: Mapped[str] = mapped_column(String(32), default=DataOrigin.DEMO.value)
    verification_status: Mapped[str] = mapped_column(String(32), default=VerificationStatus.UNVERIFIED.value)
    item_count: Mapped[int] = mapped_column(Integer, default=0)


class GroundTruthAnnotation(Base):
    __tablename__ = "ground_truth_annotations"

    id: Mapped[int] = mapped_column(primary_key=True)
    dataset_id: Mapped[int] = mapped_column(
        ForeignKey("evaluation_datasets.id", ondelete="CASCADE"), index=True
    )
    image_path: Mapped[str] = mapped_column(String(255))
    image_width: Mapped[int] = mapped_column(Integer)
    image_height: Mapped[int] = mapped_column(Integer)
    equipment_code: Mapped[str] = mapped_column(String(40), default="")
    objects: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    notes: Mapped[str] = mapped_column(Text, default="")
    data_origin: Mapped[str] = mapped_column(String(32), default=DataOrigin.DEMO.value)


class EvaluationResult(Base):
    __tablename__ = "evaluation_results"

    id: Mapped[int] = mapped_column(primary_key=True)
    dataset_id: Mapped[int] = mapped_column(ForeignKey("evaluation_datasets.id"), index=True)
    model_version: Mapped[str] = mapped_column(String(60))
    matching_iou: Mapped[float] = mapped_column(Float, default=0.3)
    true_positives: Mapped[int] = mapped_column(Integer)
    false_positives: Mapped[int] = mapped_column(Integer)
    false_negatives: Mapped[int] = mapped_column(Integer)
    precision: Mapped[float | None] = mapped_column(Float)
    recall: Mapped[float | None] = mapped_column(Float)
    f1: Mapped[float | None] = mapped_column(Float)
    sample_count: Mapped[int] = mapped_column(Integer)
    measurement_error_mm: Mapped[float | None] = mapped_column(Float)
    measurement_error_n: Mapped[int] = mapped_column(Integer, default=0)
    notes: Mapped[str] = mapped_column(Text, default="")
    criteria: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    data_origin: Mapped[str] = mapped_column(String(32), default=DataOrigin.DEMO.value)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


# ---------------------------------------------------------------------------
# Health, durable queue
# ---------------------------------------------------------------------------
class HealthObservation(Base):
    __tablename__ = "health_observations"

    id: Mapped[int] = mapped_column(primary_key=True)
    service: Mapped[str] = mapped_column(String(60), index=True)
    status: Mapped[str] = mapped_column(String(32))
    latency_ms: Mapped[float | None] = mapped_column(Float)
    detail: Mapped[str] = mapped_column(Text, default="")
    version: Mapped[str] = mapped_column(String(40), default="")
    source: Mapped[str] = mapped_column(String(40), default="runtime")
    checked_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)


class QueuedEvent(Base):
    __tablename__ = "queued_events"
    __table_args__ = (UniqueConstraint("event_uid", name="uq_queued_event_uid"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    event_uid: Mapped[str] = mapped_column(String(80), index=True)
    event_type: Mapped[str] = mapped_column(String(60), index=True)
    payload: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    state: Mapped[str] = mapped_column(String(24), default="PENDING", index=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    max_attempts: Mapped[int] = mapped_column(Integer, default=4)
    last_error: Mapped[str | None] = mapped_column(Text)
    destination: Mapped[str] = mapped_column(String(120), default="")
    synced: Mapped[bool] = mapped_column(Boolean, default=False)
    sync_receipt: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)
    next_attempt_at: Mapped[datetime | None] = mapped_column(DateTime)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime)


# ---------------------------------------------------------------------------
# Copilot
# ---------------------------------------------------------------------------
class Conversation(Base):
    __tablename__ = "conversations"

    id: Mapped[int] = mapped_column(primary_key=True)
    public_id: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(160), default="New conversation")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)

    messages: Mapped[list[Message]] = relationship(
        back_populates="conversation", cascade="all, delete-orphan", order_by="Message.id"
    )


class Message(Base):
    __tablename__ = "messages"

    id: Mapped[int] = mapped_column(primary_key=True)
    conversation_id: Mapped[int] = mapped_column(
        ForeignKey("conversations.id", ondelete="CASCADE"), index=True
    )
    role: Mapped[str] = mapped_column(String(20))  # user | assistant | system
    content: Mapped[str] = mapped_column(Text, default="")
    provider: Mapped[str] = mapped_column(String(60), default="local-summarizer")
    status: Mapped[str] = mapped_column(String(20), default="complete")  # streaming | complete | error
    tool_calls: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    sources: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    error: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)

    conversation: Mapped[Conversation] = relationship(back_populates="messages")


Index("ix_detection_runs_equipment_created", DetectionRun.equipment_id, DetectionRun.created_at)
Index("ix_incidents_status_opened", Incident.status, Incident.opened_at)
Index("ix_queued_events_state_next", QueuedEvent.state, QueuedEvent.next_attempt_at)
Index("ix_health_service_checked", HealthObservation.service, HealthObservation.checked_at)
