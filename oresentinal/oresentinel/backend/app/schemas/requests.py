from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class LoginRequest(StrictModel):
    # Plain string with a structural check: the prototype uses .local demo accounts,
    # which public email validators reject as reserved names.
    email: str = Field(
        min_length=5,
        max_length=255,
        pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$",
    )
    password: str = Field(min_length=4, max_length=200)


class EquipmentUpdate(StrictModel):
    name: str | None = Field(default=None, max_length=120)
    warning_threshold_mm: float | None = Field(default=None, gt=0, le=5000)
    max_threshold_mm: float | None = Field(default=None, gt=0, le=5000)
    notes: str | None = Field(default=None, max_length=2000)
    threshold_source: str | None = Field(default=None, max_length=160)


class CalibrationCreate(StrictModel):
    code: str = Field(min_length=2, max_length=40)
    name: str = Field(min_length=2, max_length=120)
    source_id: int | None = None
    method: Literal["reference_object", "survey", "camera_matrix"]
    px_per_mm: float = Field(gt=0, le=1000)
    image_width: int = Field(ge=32, le=20000)
    image_height: int = Field(ge=32, le=20000)
    uncertainty_pct: float = Field(ge=0, lt=60)
    reference_evidence: str = Field(default="", max_length=2000)
    verification_status: Literal["VERIFIED", "UNVERIFIED", "PARTIAL"] = "UNVERIFIED"
    applicable_stage: str = Field(default="", max_length=60)
    notes: str = Field(default="", max_length=2000)


class IncidentCreate(StrictModel):
    candidate_id: int
    equipment_id: int
    title: str = Field(min_length=3, max_length=160)
    summary: str = Field(default="", max_length=4000)


class TransitionRequest(StrictModel):
    to_status: Literal["ALERTED", "ACKNOWLEDGED", "UNDER_REVIEW", "RESOLVED", "CLOSED"]
    note: str = Field(default="", max_length=2000)
    downtime_minutes: float | None = Field(default=None, ge=0, le=100000)
    intervention: str = Field(default="", max_length=2000)
    raise_alert: bool = True


class NoteRequest(StrictModel):
    note: str = Field(min_length=2, max_length=2000)


class OutcomeRequest(StrictModel):
    intervention: str = Field(min_length=2, max_length=2000)
    outcome_type: Literal["MATERIAL_REMOVED", "FEED_ADJUSTED", "CRUSHER_STOPPED", "NO_ACTION", "OTHER"]
    downtime_minutes: float | None = Field(default=None, ge=0, le=100000)
    notes: str = Field(default="", max_length=2000)


class ScenarioRequest(StrictModel):
    downtime_before_hours: float = Field(ge=0, le=10000)
    downtime_after_hours: float = Field(ge=0, le=10000)
    cost_per_hour_inr: float = Field(ge=0, le=100_000_000)
    investment_inr: float = Field(ge=0, le=1_000_000_000)
    recurring_monthly_inr: float = Field(default=0, ge=0, le=100_000_000)


class SimulationRequest(StrictModel):
    equipment_id: int
    size_mm: float = Field(gt=0, le=5000)
    uncertainty_mm: float = Field(default=0, ge=0, le=500)


class EvaluationRunRequest(StrictModel):
    dataset_id: int
    iou_threshold: float = Field(default=0.3, ge=0.05, le=0.95)
    calibration_profile_id: int | None = None


class SettingsUpdate(StrictModel):
    detection_defaults: dict | None = None
    analytics_defaults: dict | None = None
    interface_defaults: dict | None = None
    demo_mode: bool | None = None


class CopilotMessageRequest(StrictModel):
    content: str = Field(min_length=1, max_length=6000)
    context: dict | None = None


class ConversationCreate(StrictModel):
    title: str = Field(default="New conversation", max_length=160)


class DemoResetRequest(StrictModel):
    confirm: Literal["RESET DEMO DATA"]
