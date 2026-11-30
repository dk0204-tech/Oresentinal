"""Metric envelope used everywhere a number is shown.

A number without a source, window and sample size is decoration. Every metric emitted
by the analytics services is wrapped here so the UI can explain it and so missing data
stays missing instead of collapsing to zero.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import Select
from sqlalchemy.sql.elements import ColumnElement

from app.models.entities import DataOrigin, DetectionRun, utcnow

DISCLAIMER = (
    "Prototype analytics computed from stored records. Not a certified industrial "
    "performance measurement."
)


def metric(
    key: str,
    label: str,
    value: float | int | None,
    *,
    unit: str | None = None,
    sample_size: int = 0,
    formula: str = "",
    definition: str = "",
    source: str = "Detection and incident records",
    verification: str = "UNVERIFIED",
    limitations: str = "",
    available: bool = True,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    is_available = available and value is not None
    payload: dict[str, Any] = {
        "key": key,
        "label": label,
        "value": value if is_available else None,
        "unit": unit,
        "available": is_available,
        "sample_size": sample_size,
        "definition": definition,
        "formula": formula,
        "source": source,
        "verification": verification,
        "limitations": limitations,
        "disclaimer": DISCLAIMER,
    }
    if extra:
        payload.update(extra)
    return payload


@dataclass
class Filters:
    equipment_id: int | None = None
    days: int = 30
    include_demo: bool = True
    origins: list[str] | None = None

    def __post_init__(self) -> None:
        self.days = max(1, min(int(self.days), 730))

    @property
    def since(self) -> datetime:
        return utcnow() - timedelta(days=self.days)

    @property
    def window(self) -> dict[str, Any]:
        return {"days": self.days, "from": self.since.isoformat(), "to": utcnow().isoformat()}

    def run_conditions(self) -> list[ColumnElement[bool]]:
        conditions: list[ColumnElement[bool]] = [DetectionRun.created_at >= self.since]
        if self.equipment_id:
            conditions.append(DetectionRun.equipment_id == self.equipment_id)
        return conditions

    def apply_run_filters(self, stmt: Select) -> Select:
        for condition in self.run_conditions():
            stmt = stmt.where(condition)
        if self.origins:
            stmt = stmt.where(DetectionRun.data_origin.in_(self.origins))
        elif not self.include_demo:
            stmt = stmt.where(
                DetectionRun.data_origin.in_(
                    [DataOrigin.MEASURED.value, DataOrigin.OPERATOR_RECORDED.value, DataOrigin.IMPORTED.value]
                )
            )
        return stmt

    def as_dict(self) -> dict[str, Any]:
        return {
            "equipment_id": self.equipment_id,
            "days": self.days,
            "include_demo": self.include_demo,
            "origins": self.origins or [],
        }


def pct(numerator: float | None, denominator: float | None) -> float | None:
    if numerator is None or denominator is None or denominator <= 0:
        return None
    return round(100.0 * numerator / denominator, 1)


def mean(values: list[float]) -> float | None:
    return round(sum(values) / len(values), 2) if values else None


def median(values: list[float]) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    mid = len(ordered) // 2
    if len(ordered) % 2:
        return round(ordered[mid], 2)
    return round((ordered[mid - 1] + ordered[mid]) / 2.0, 2)


@dataclass
class MetricGroup:
    items: list[dict[str, Any]] = field(default_factory=list)

    def add(self, *args: Any, **kwargs: Any) -> None:
        self.items.append(metric(*args, **kwargs))

    def index(self) -> dict[str, dict[str, Any]]:
        return {item["key"]: item for item in self.items}
