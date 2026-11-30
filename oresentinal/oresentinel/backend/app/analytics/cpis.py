"""Crusher Protection Intelligence Score (CPIS).

CPIS = 0.30R + 0.25T + 0.20D + 0.15A + 0.10S

This is a proposed experimental composite, not an industry standard. Components are only
scored when their underlying evidence exists in the selected environment. A partial score
is reported with its weight coverage, and the score is renormalised over available
components so a missing component is never silently treated as zero.
"""

from __future__ import annotations

from collections import Counter
from datetime import timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.analytics.metrics import Filters, median, metric, pct
from app.models.entities import (
    Alert,
    AlertState,
    DataOrigin,
    DetectionRun,
    EquipmentProfile,
    EvaluationDataset,
    EvaluationResult,
    HealthObservation,
    Incident,
    utcnow,
)
from app.risk.service import TARGET_ALERT_SECONDS

CALCULATION_VERSION = "cpis-1.0.0"
WEIGHTS = {"R": 0.30, "T": 0.25, "D": 0.20, "A": 0.15, "S": 0.10}
ACK_TARGET_SECONDS = 900.0
DEMO_ORIGINS = {DataOrigin.DEMO.value, DataOrigin.SIMULATED.value}
MEASURED_ORIGINS = {
    DataOrigin.MEASURED.value,
    DataOrigin.OPERATOR_RECORDED.value,
    DataOrigin.IMPORTED.value,
}
LABELS = {
    "R": "Detection recall",
    "T": "Alert timeliness",
    "D": "Delivery reliability",
    "A": "Acknowledgment performance",
    "S": "System availability",
}


def _recall(db: Session, origins: set[str]) -> dict[str, Any]:
    results = list(
        db.execute(select(EvaluationResult).order_by(EvaluationResult.created_at.desc())).scalars().all()
    )
    usable = [r for r in results if r.data_origin in origins and r.recall is not None]
    if not usable:
        return {"available": False, "value": None, "sample_size": 0, "detail": "No evaluation result with recall in this environment."}
    latest = usable[0]
    dataset = db.get(EvaluationDataset, latest.dataset_id)
    return {
        "available": True,
        "value": round(float(latest.recall), 4),
        "sample_size": latest.sample_count,
        "detail": f"Evaluation {latest.id} · {dataset.code if dataset else 'dataset'} · IoU {latest.matching_iou:g}",
    }


def _alert_rows(db: Session, since, origins: set[str]) -> list[Alert]:
    stmt = select(Alert).where(Alert.created_at >= since)
    rows = list(db.execute(stmt).scalars().all())
    return [a for a in rows if a.data_origin in origins]


def _timeliness(alerts: list[Alert]) -> dict[str, Any]:
    delivered = [a for a in alerts if a.delivery_latency_ms is not None and a.state in {AlertState.DELIVERED.value, AlertState.ACKNOWLEDGED.value}]
    if not delivered:
        return {"available": False, "value": None, "sample_size": 0, "detail": "No verified delivery latencies in this environment."}
    within = sum(1 for a in delivered if (a.delivery_latency_ms or 0) <= TARGET_ALERT_SECONDS * 1000)
    return {
        "available": True,
        "value": round(within / len(delivered), 4),
        "sample_size": len(delivered),
        "detail": f"{within}/{len(delivered)} alerts reached the receiver within {TARGET_ALERT_SECONDS:g} s; median {median([a.delivery_latency_ms for a in delivered]) / 1000:.2f} s.",
    }


def _delivery(alerts: list[Alert]) -> dict[str, Any]:
    attempted = [a for a in alerts if a.state in {
        AlertState.DELIVERED.value,
        AlertState.ACKNOWLEDGED.value,
        AlertState.FAILED.value,
        AlertState.DELIVERY_UNVERIFIED.value,
    }]
    if not attempted:
        return {"available": False, "value": None, "sample_size": 0, "detail": "No delivery attempts with a recorded outcome."}
    delivered = sum(1 for a in attempted if a.state in {AlertState.DELIVERED.value, AlertState.ACKNOWLEDGED.value})
    return {
        "available": True,
        "value": round(delivered / len(attempted), 4),
        "sample_size": len(attempted),
        "detail": f"{delivered}/{len(attempted)} delivery attempts have a receiver receipt.",
    }


def _acknowledgment(alerts: list[Alert]) -> dict[str, Any]:
    eligible = [a for a in alerts if a.state in {AlertState.DELIVERED.value, AlertState.ACKNOWLEDGED.value}]
    if not eligible:
        return {"available": False, "value": None, "sample_size": 0, "detail": "No delivered alerts to acknowledge."}
    acknowledged = [
        a for a in eligible
        if a.acknowledged_at is not None and (a.acknowledged_at - a.created_at).total_seconds() <= ACK_TARGET_SECONDS
    ]
    return {
        "available": True,
        "value": round(len(acknowledged) / len(eligible), 4),
        "sample_size": len(eligible),
        "detail": f"{len(acknowledged)}/{len(eligible)} acknowledged within {ACK_TARGET_SECONDS / 60:.0f} min.",
    }


def _availability(db: Session, since, source_filters: set[str], equipment_id: int | None) -> dict[str, Any]:
    observations = list(
        db.execute(select(HealthObservation).where(HealthObservation.checked_at >= since)).scalars().all()
    )
    observations = [o for o in observations if o.source in source_filters and o.service in {"api", "database", "detection_worker"}]
    if len(observations) < 3:
        return {"available": False, "value": None, "sample_size": len(observations), "detail": "Too few health observations in this environment."}
    healthy = sum(1 for o in observations if o.status == "HEALTHY")
    degraded = sum(1 for o in observations if o.status == "DEGRADED")
    value = (healthy + 0.5 * degraded) / len(observations)
    return {
        "available": True,
        "value": round(value, 4),
        "sample_size": len(observations),
        "detail": f"{healthy} healthy, {degraded} degraded of {len(observations)} checks.",
    }


def _score(components: dict[str, dict[str, Any]], weights: dict[str, float]) -> tuple[float | None, float]:
    total_weight = 0.0
    acc = 0.0
    for key, component in components.items():
        if component["available"] and component["value"] is not None:
            acc += weights[key] * float(component["value"])
            total_weight += weights[key]
    coverage = round(total_weight, 4)
    if total_weight <= 0:
        return None, 0.0
    return round(acc / total_weight, 4), coverage


def _variant_weights() -> list[tuple[str, dict[str, float]]]:
    return [
        ("proposed weights", dict(WEIGHTS)),
        ("uniform weights", {k: 0.2 for k in WEIGHTS}),
        ("recall emphasis", {"R": 0.45, "T": 0.20, "D": 0.15, "A": 0.10, "S": 0.10}),
        ("alert emphasis", {"R": 0.20, "T": 0.35, "D": 0.25, "A": 0.15, "S": 0.05}),
    ]


def compute(db: Session, filters: Filters, environment: str) -> dict[str, Any]:
    origins = DEMO_ORIGINS if environment == "DEMO" else MEASURED_ORIGINS
    health_sources = {"seed"} if environment == "DEMO" else {"runtime"}
    alerts = _alert_rows(db, filters.since, origins)
    components_raw = {
        "R": _recall(db, origins),
        "T": _timeliness(alerts),
        "D": _delivery(alerts),
        "A": _acknowledgment(alerts),
        "S": _availability(db, filters.since, health_sources, filters.equipment_id),
    }
    score, coverage = _score(components_raw, WEIGHTS)

    components = []
    for key, raw in components_raw.items():
        components.append(
            {
                "key": key,
                "label": LABELS[key],
                "weight": WEIGHTS[key],
                "value": raw["value"],
                "available": raw["available"],
                "sample_size": raw["sample_size"],
                "detail": raw["detail"],
                "contribution": round(WEIGHTS[key] * raw["value"], 4) if raw["available"] and raw["value"] is not None else None,
            }
        )

    variants = []
    for name, weights in _variant_weights():
        variant_score, _ = _score(components_raw, weights)
        variants.append({"name": name, "score": variant_score, "weights": weights})

    scores = [v["score"] for v in variants if v["score"] is not None]
    missing = [LABELS[k] for k, v in components_raw.items() if not v["available"]]

    return {
        "calculation_version": CALCULATION_VERSION,
        "environment": environment,
        "weights": WEIGHTS,
        "score": score,
        "score_percent": round(score * 100, 1) if score is not None else None,
        "coverage": coverage,
        "coverage_percent": round(coverage * 100, 1),
        "complete": coverage >= 0.999,
        "available": score is not None,
        "components": components,
        "missing": missing,
        "sensitivity": variants,
        "range": {
            "min": round(min(scores) * 100, 1) if scores else None,
            "max": round(max(scores) * 100, 1) if scores else None,
        },
        "window": filters.window,
        "notes": [
            "Proposed experimental composite metric, not an industrial standard.",
            "Scores are renormalised across available components; coverage shows how much of the intended weight is backed by evidence.",
            "Demonstration scores are computed from synthetic demo records and are not plant performance.",
        ],
        "metrics": {
            "cpis": metric(
                "cpis",
                "CPIS",
                round(score * 100, 1) if score is not None else None,
                unit="/100",
                sample_size=sum(c["sample_size"] for c in components),
                definition="Weighted composite of recall, alert timeliness, delivery reliability, acknowledgment and availability.",
                formula="0.30R + 0.25T + 0.20D + 0.15A + 0.10S (renormalised over available components)",
                source="Evaluation results, alert receipts, acknowledgment records, health observations",
                verification="SIMULATED" if environment == "DEMO" else "PARTIAL",
                limitations="Dependent on synthetic evaluation imagery and a local test receiver.",
                available=score is not None,
            )
        },
    }
