"""Operational analytics derived from stored records only."""

from __future__ import annotations

from collections import Counter, defaultdict
from datetime import timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.analytics.metrics import Filters, mean, median, metric, pct
from app.models.entities import (
    Alert,
    AlertState,
    DataOrigin,
    DetectionCandidate,
    DetectionRun,
    DowntimeRecord,
    EquipmentProfile,
    EvaluationDataset,
    EvaluationResult,
    Incident,
    IncidentStatus,
    RiskAssessment,
    RiskClass,
    utcnow,
)
from app.risk.service import TARGET_ALERT_SECONDS

OPEN_STATUSES = [
    IncidentStatus.DETECTED.value,
    IncidentStatus.ALERTED.value,
    IncidentStatus.ACKNOWLEDGED.value,
    IncidentStatus.UNDER_REVIEW.value,
]
REVIEWED_STATUSES = [IncidentStatus.RESOLVED.value, IncidentStatus.CLOSED.value]
DELIVERED_STATES = [AlertState.DELIVERED.value, AlertState.ACKNOWLEDGED.value]


def _origin_breakdown(rows) -> dict[str, int]:
    counts = Counter(row.data_origin for row in rows)
    return {origin.value: counts.get(origin.value, 0) for origin in DataOrigin}


def _runs(db: Session, filters: Filters) -> list[DetectionRun]:
    stmt = filters.apply_run_filters(select(DetectionRun))
    return list(db.execute(stmt.order_by(DetectionRun.created_at)).scalars().all())


def _candidates(db: Session, filters: Filters) -> list[DetectionCandidate]:
    stmt = select(DetectionCandidate).join(DetectionRun, DetectionCandidate.run_id == DetectionRun.id)
    filters.apply_run_filters(stmt)
    stmt = filters.apply_run_filters(
        select(DetectionCandidate).join(DetectionRun, DetectionCandidate.run_id == DetectionRun.id)
    )
    return list(db.execute(stmt).scalars().all())


def _incidents(db: Session, filters: Filters) -> list[Incident]:
    stmt = select(Incident).where(Incident.opened_at >= filters.since)
    if filters.equipment_id:
        stmt = stmt.where(Incident.equipment_id == filters.equipment_id)
    if filters.origins:
        stmt = stmt.where(Incident.data_origin.in_(filters.origins))
    elif not filters.include_demo:
        stmt = stmt.where(Incident.data_origin != DataOrigin.DEMO.value)
    return list(db.execute(stmt).scalars().all())


def _alerts(db: Session, filters: Filters, incidents: list[Incident]) -> list[Alert]:
    incident_ids = [i.id for i in incidents]
    if not incident_ids:
        return []
    return list(
        db.execute(select(Alert).where(Alert.incident_id.in_(incident_ids))).scalars().all()
    )


def overview(db: Session, filters: Filters) -> dict[str, Any]:
    runs = _runs(db, filters)
    candidates = _candidates(db, filters)
    incidents = _incidents(db, filters)
    alerts = _alerts(db, filters, incidents)
    assessments = [c.assessment for c in candidates if c.assessment]

    high = [a for a in assessments if a.classification == RiskClass.HIGH.value]
    medium = [a for a in assessments if a.classification == RiskClass.MEDIUM.value]
    low = [a for a in assessments if a.classification == RiskClass.LOW.value]
    insufficient = [a for a in assessments if a.classification == RiskClass.INSUFFICIENT_DATA.value]
    pending = [i for i in incidents if i.status in OPEN_STATUSES]

    delivered = [a for a in alerts if a.state in DELIVERED_STATES]
    latencies = [a.delivery_latency_ms for a in delivered if a.delivery_latency_ms is not None]
    ack_latencies = [
        (a.acknowledged_at - a.created_at).total_seconds()
        for a in alerts
        if a.acknowledged_at is not None and a.created_at is not None
    ]

    days = filters.days
    day_counts: dict[str, dict[str, int]] = {}
    for offset in range(days - 1, -1, -1):
        day = (utcnow() - timedelta(days=offset)).date().isoformat()
        day_counts[day] = {"detections": 0, "candidates": 0, "high_risk": 0}
    for run in runs:
        key = run.created_at.date().isoformat()
        if key in day_counts:
            day_counts[key]["detections"] += 1
    for candidate in candidates:
        key = candidate.run.created_at.date().isoformat()
        if key in day_counts:
            day_counts[key]["candidates"] += 1
            if candidate.assessment and candidate.assessment.classification == RiskClass.HIGH.value:
                day_counts[key]["high_risk"] += 1

    equipment_rows = list(
        db.execute(select(EquipmentProfile).where(EquipmentProfile.is_active.is_(True)).order_by(EquipmentProfile.id)).scalars()
    )
    equipment_payload = []
    for equipment in equipment_rows:
        eq_runs = [r for r in runs if r.equipment_id == equipment.id]
        eq_candidates = [c for c in candidates if c.run.equipment_id == equipment.id]
        eq_incidents = [i for i in incidents if i.equipment_id == equipment.id]
        equipment_payload.append(
            {
                "id": equipment.id,
                "code": equipment.code,
                "name": equipment.name,
                "kind": equipment.kind,
                "stage": equipment.stage,
                "warning_threshold_mm": equipment.warning_threshold_mm,
                "max_threshold_mm": equipment.max_threshold_mm,
                "threshold_source": equipment.threshold_source,
                "threshold_verified": equipment.threshold_verified,
                "detections": len(eq_runs),
                "candidates": len(eq_candidates),
                "high_risk": sum(
                    1 for c in eq_candidates if c.assessment and c.assessment.classification == RiskClass.HIGH.value
                ),
                "incidents": len(eq_incidents),
                "pending_reviews": sum(1 for i in eq_incidents if i.status in OPEN_STATUSES),
                "last_detection_at": max((r.created_at for r in eq_runs), default=None).isoformat()
                if eq_runs
                else None,
            }
        )

    distinct_days = len({run.created_at.date() for run in runs})
    temporal_coverage = round(100.0 * distinct_days / days, 1) if days else 0.0
    origins = _origin_breakdown(runs)
    demo_runs = origins.get(DataOrigin.DEMO.value, 0)
    measured_runs = origins.get(DataOrigin.MEASURED.value, 0)

    return {
        "window": filters.window,
        "filters": filters.as_dict(),
        "generated_at": utcnow().isoformat(),
        "counts": {
            "detections": len(runs),
            "candidates": len(candidates),
            "high_risk": len(high),
            "medium_risk": len(medium),
            "low_risk": len(low),
            "insufficient_data": len(insufficient),
            "incidents": len(incidents),
            "pending_reviews": len(pending),
            "alerts": len(alerts),
            "delivered_alerts": len(delivered),
        },
        "metrics": {
            "detections": metric(
                "detections",
                "Detection runs",
                len(runs),
                unit="runs",
                sample_size=len(runs),
                definition="Uploaded or imported media analysed in the selected window.",
                formula="count(detection_runs in window)",
                source="Detection runs",
                limitations="Counts processing events, not confirmed oversized material.",
            ),
            "high_risk": metric(
                "high_risk",
                "High-risk samples",
                len(high),
                unit="samples",
                sample_size=len(assessments),
                definition="Candidates classified HIGH by the risk service.",
                formula="count(assessments where classification = HIGH)",
                source="Risk assessments",
                verification="UNVERIFIED",
                limitations="Classification depends on calibration and demo thresholds.",
            ),
            "pending_reviews": metric(
                "pending_reviews",
                "Pending reviews",
                len(pending),
                unit="incidents",
                sample_size=len(incidents),
                definition="Incidents that are not resolved or closed.",
                formula="count(incidents where status not in RESOLVED, CLOSED)",
                source="Incident records",
            ),
            "delivery_rate": metric(
                "delivery_rate",
                "Verified alert delivery",
                pct(len(delivered), len(alerts)),
                unit="%",
                sample_size=len(alerts),
                definition="Alerts with a receiver receipt, over alerts created.",
                formula="delivered / alerts created × 100",
                source="Alert receipts",
                verification="PARTIAL",
                limitations="Receipts come from the local test receiver; no external transport.",
            ),
            "median_delivery": metric(
                "median_delivery",
                "Median alert latency",
                round(median(latencies) / 1000.0, 2) if latencies else None,
                unit="s",
                sample_size=len(latencies),
                definition="Median time from alert queueing to receiver receipt.",
                formula="median(sent_at − queued_at)",
                source="Alert receipts",
                verification="PARTIAL",
                limitations="Local receiver latency, not a plant network or SCADA measurement.",
            ),
            "ack_median": metric(
                "ack_median",
                "Median acknowledgment",
                round(median(ack_latencies) / 60.0, 1) if ack_latencies else None,
                unit="min",
                sample_size=len(ack_latencies),
                definition="Median time from alert creation to human acknowledgment.",
                formula="median(acknowledged_at − created_at)",
                source="Incident events",
            ),
        },
        "risk_distribution": [
            {"classification": RiskClass.LOW.value, "count": len(low)},
            {"classification": RiskClass.MEDIUM.value, "count": len(medium)},
            {"classification": RiskClass.HIGH.value, "count": len(high)},
            {"classification": RiskClass.INSUFFICIENT_DATA.value, "count": len(insufficient)},
        ],
        "detection_activity": [
            {"date": day, **counts} for day, counts in sorted(day_counts.items())
        ],
        "equipment": equipment_payload,
        "coverage": {
            "temporal_percent": temporal_coverage,
            "days_with_records": distinct_days,
            "days_in_window": days,
            "origins": origins,
            "demo_runs": demo_runs,
            "measured_runs": measured_runs,
            "demo_share_percent": pct(demo_runs, len(runs)) if runs else None,
        },
        "alerts": {
            "created": len(alerts),
            "delivered": len(delivered),
            "unverified": sum(1 for a in alerts if a.state == AlertState.DELIVERY_UNVERIFIED.value),
            "failed": sum(1 for a in alerts if a.state == AlertState.FAILED.value),
            "queued": sum(1 for a in alerts if a.state == AlertState.QUEUED.value),
            "acknowledged": sum(1 for a in alerts if a.acknowledged_at is not None),
            "median_latency_ms": median(latencies),
            "within_target_percent": pct(
                sum(1 for value in latencies if value <= TARGET_ALERT_SECONDS * 1000), len(latencies)
            )
            if latencies
            else None,
        },
    }


def equipment_comparison(db: Session, filters: Filters) -> list[dict[str, Any]]:
    data = overview(db, filters)
    return data["equipment"]


def alert_timeline(db: Session, filters: Filters) -> dict[str, Any]:
    incidents = _incidents(db, filters)
    alerts = _alerts(db, filters, incidents)
    buckets: dict[str, list[Alert]] = defaultdict(list)
    for alert in alerts:
        buckets[alert.created_at.date().isoformat()].append(alert)
    series = []
    for day in sorted(buckets):
        rows = buckets[day]
        delivered = [a for a in rows if a.state in DELIVERED_STATES]
        series.append(
            {
                "date": day,
                "created": len(rows),
                "delivered": len(delivered),
                "failed": sum(1 for a in rows if a.state == AlertState.FAILED.value),
                "unverified": sum(1 for a in rows if a.state == AlertState.DELIVERY_UNVERIFIED.value),
            }
        )
    latencies = [a.delivery_latency_ms for a in alerts if a.delivery_latency_ms is not None]
    return {
        "series": series,
        "metric": metric(
            "alert_latency",
            "Median alert latency",
            round(median(latencies) / 1000.0, 2) if latencies else None,
            unit="s",
            sample_size=len(latencies),
            definition="Time from queueing to receiver receipt for delivered alerts.",
            formula="median(sent_at − queued_at)",
            source="Alert receipts",
            verification="PARTIAL",
            limitations="Local test receiver only.",
        ),
        "states": dict(Counter(a.state for a in alerts)),
    }


def downtime_summary(db: Session, filters: Filters) -> dict[str, Any]:
    stmt = select(DowntimeRecord).where(DowntimeRecord.started_at >= filters.since)
    if filters.equipment_id:
        stmt = stmt.where(DowntimeRecord.equipment_id == filters.equipment_id)
    records = list(db.execute(stmt).scalars().all())
    if not filters.include_demo:
        records = [r for r in records if r.source != DataOrigin.DEMO.value]

    total_minutes = sum(r.duration_minutes or 0.0 for r in records)
    per_equipment: dict[int, float] = defaultdict(float)
    for record in records:
        per_equipment[record.equipment_id] += record.duration_minutes or 0.0
    equipment_names = {
        e.id: e.code for e in db.execute(select(EquipmentProfile)).scalars().all()
    }
    categories = Counter(r.category for r in records)
    verified = [r for r in records if r.verification_status == "VERIFIED"]

    return {
        "records": len(records),
        "total_minutes": round(total_minutes, 1),
        "total_hours": round(total_minutes / 60.0, 2),
        "verified_records": len(verified),
        "verified_hours": round(sum(r.duration_minutes or 0 for r in verified) / 60.0, 2),
        "by_equipment": [
            {"equipment": equipment_names.get(eid, str(eid)), "hours": round(minutes / 60.0, 2)}
            for eid, minutes in sorted(per_equipment.items(), key=lambda kv: -kv[1])
        ],
        "by_category": [{"category": key, "count": value} for key, value in categories.most_common()],
        "origins": dict(Counter(r.source for r in records)),
        "metrics": {
            "recorded_downtime": metric(
                "recorded_downtime",
                "Recorded downtime",
                round(total_minutes / 60.0, 2),
                unit="h",
                sample_size=len(records),
                definition="Sum of recorded downtime durations in the window.",
                formula="Σ duration_minutes / 60",
                source="Downtime records",
                verification="PARTIAL" if verified else "UNVERIFIED",
                limitations="Operator-recorded or demo entries; not validated against plant logs.",
            ),
            "verified_downtime": metric(
                "verified_downtime",
                "Verified downtime",
                round(sum(r.duration_minutes or 0 for r in verified) / 60.0, 2) if verified else None,
                unit="h",
                sample_size=len(verified),
                definition="Downtime records marked VERIFIED.",
                formula="Σ verified duration_minutes / 60",
                source="Downtime records",
                verification="VERIFIED",
                limitations="No records have been independently verified in this prototype.",
            ),
        },
    }


def downtime_comparison(db: Session, equipment_id: int | None, period_days: int = 30) -> dict[str, Any]:
    """Compare two adjacent recorded windows without implying causation."""
    now = utcnow()
    current_start = now - timedelta(days=period_days)
    previous_start = current_start - timedelta(days=period_days)

    def minutes_between(start, end) -> tuple[float, int]:
        stmt = select(DowntimeRecord).where(
            DowntimeRecord.started_at >= start, DowntimeRecord.started_at < end
        )
        if equipment_id:
            stmt = stmt.where(DowntimeRecord.equipment_id == equipment_id)
        rows = list(db.execute(stmt).scalars().all())
        return sum(r.duration_minutes or 0 for r in rows), len(rows)

    current, current_n = minutes_between(current_start, now)
    previous, previous_n = minutes_between(previous_start, current_start)
    difference = current - previous
    return {
        "period_days": period_days,
        "current": {"hours": round(current / 60.0, 2), "records": current_n, "from": current_start.isoformat()},
        "previous": {"hours": round(previous / 60.0, 2), "records": previous_n, "from": previous_start.isoformat()},
        "difference_hours": round(difference / 60.0, 2),
        "percent_change": pct(difference, previous) if previous > 0 else None,
        "available": previous_n > 0 and current_n > 0,
        "notes": [
            "Before/after comparison of recorded downtime. Operational conditions differ between windows.",
            "This does not establish that detection prevented downtime.",
        ],
    }


def scenario(payload: dict[str, Any]) -> dict[str, Any]:
    """Hypothetical cost calculator. Pure arithmetic; writes nothing."""
    def number(key: str, label: str, *, minimum: float = 0.0) -> float:
        raw = payload.get(key)
        if raw is None or raw == "":
            from app.core.errors import InvalidInput

            raise InvalidInput(f"{label} is required.")
        try:
            value = float(raw)
        except (TypeError, ValueError) as exc:
            raise InvalidInput(f"{label} must be a number.") from exc
        if value != value or value in (float("inf"), float("-inf")):
            raise InvalidInput(f"{label} must be finite.")
        if value < minimum:
            from app.core.errors import InvalidInput

            raise InvalidInput(f"{label} must be at least {minimum:g}.")
        return value

    before = number("downtime_before_hours", "Monthly downtime before")
    after = number("downtime_after_hours", "Monthly downtime after")
    cost_per_hour = number("cost_per_hour_inr", "Downtime cost per hour")
    investment = number("investment_inr", "Initial investment")
    recurring = number("recurring_monthly_inr", "Recurring monthly cost")

    if after > before:
        from app.core.errors import InvalidInput

        raise InvalidInput("Monthly downtime after cannot exceed downtime before in this scenario.")

    hours_saved = before - after
    monthly_gross = hours_saved * cost_per_hour
    monthly_net = monthly_gross - recurring
    annual_net = monthly_net * 12
    payback = investment / monthly_net if monthly_net > 0 else None

    return {
        "inputs": {
            "downtime_before_hours": before,
            "downtime_after_hours": after,
            "cost_per_hour_inr": cost_per_hour,
            "investment_inr": investment,
            "recurring_monthly_inr": recurring,
        },
        "results": {
            "downtime_difference_hours": round(hours_saved, 2),
            "downtime_difference_percent": pct(hours_saved, before),
            "monthly_gross_benefit_inr": round(monthly_gross, 2),
            "monthly_net_benefit_inr": round(monthly_net, 2),
            "annual_net_benefit_inr": round(annual_net, 2),
            "payback_months": round(payback, 1) if payback is not None else None,
        },
        "currency": "INR",
        "hypothetical": True,
        "data_origin": DataOrigin.SIMULATED.value,
        "verification_status": "NOT_APPLICABLE",
        "notes": [
            "This is an isolated hypothetical calculation. It creates no records and changes no data.",
            "Projected figures are not realized savings and exclude operating differences between periods.",
        ],
    }


def performance(db: Session, include_demo: bool = True) -> dict[str, Any]:
    stmt = select(EvaluationResult).order_by(EvaluationResult.created_at.desc())
    results = list(db.execute(stmt).scalars().all())
    if not include_demo:
        results = [r for r in results if r.data_origin != DataOrigin.DEMO.value]
    if not results:
        return {
            "available": False,
            "reason": "No evaluation has been run against annotated ground truth yet.",
            "metrics": {},
            "results": [],
        }
    latest = results[0]
    dataset = db.get(EvaluationDataset, latest.dataset_id)
    return {
        "available": True,
        "dataset": {
            "code": dataset.code if dataset else "unknown",
            "name": dataset.name if dataset else "Unknown dataset",
            "split": dataset.split if dataset else "UNKNOWN",
            "version": dataset.version if dataset else "",
            "data_origin": dataset.data_origin if dataset else DataOrigin.UNKNOWN.value,
            "sample_count": latest.sample_count,
        },
        "results": [
            {
                "id": r.id,
                "dataset_id": r.dataset_id,
                "model_version": r.model_version,
                "matching_iou": r.matching_iou,
                "tp": r.true_positives,
                "fp": r.false_positives,
                "fn": r.false_negatives,
                "precision": r.precision,
                "recall": r.recall,
                "f1": r.f1,
                "sample_count": r.sample_count,
                "measurement_error_mm": r.measurement_error_mm,
                "measurement_error_n": r.measurement_error_n,
                "data_origin": r.data_origin,
                "created_at": r.created_at.isoformat(),
                "notes": r.notes,
            }
            for r in results[:12]
        ],
        "metrics": {
            "precision": metric(
                "precision",
                "Precision",
                latest.precision,
                unit="",
                sample_size=latest.sample_count,
                definition="Share of reported candidates that match annotated material.",
                formula="TP / (TP + FP)",
                source=f"Evaluation {latest.id} on {dataset.code if dataset else 'dataset'}",
                verification="PARTIAL" if latest.data_origin == DataOrigin.DEMO.value else "VERIFIED",
                limitations="Synthetic annotated imagery; not plant data.",
                available=latest.precision is not None,
            ),
            "recall": metric(
                "recall",
                "Recall",
                latest.recall,
                unit="",
                sample_size=latest.sample_count,
                definition="Share of annotated material that the detector reported.",
                formula="TP / (TP + FN)",
                source=f"Evaluation {latest.id}",
                verification="PARTIAL" if latest.data_origin == DataOrigin.DEMO.value else "VERIFIED",
                limitations="Synthetic annotated imagery; not plant data.",
                available=latest.recall is not None,
            ),
            "f1": metric(
                "f1",
                "F1 score",
                latest.f1,
                unit="",
                sample_size=latest.sample_count,
                definition="Harmonic mean of precision and recall.",
                formula="2 × (P × R) / (P + R)",
                source=f"Evaluation {latest.id}",
                verification="PARTIAL" if latest.data_origin == DataOrigin.DEMO.value else "VERIFIED",
                limitations="Undefined when precision and recall are both zero.",
                available=latest.f1 is not None,
            ),
        },
    }


def provenance(db: Session, filters: Filters) -> dict[str, Any]:
    runs = _runs(db, filters)
    incidents = _incidents(db, filters)
    candidates = _candidates(db, filters)
    return {
        "runs": _origin_breakdown(runs),
        "candidates": _origin_breakdown([type("Row", (), {"data_origin": c.run.data_origin}) for c in candidates]),
        "incidents": _origin_breakdown(incidents),
        "definitions": {
            "MEASURED": "Computed by the application from a user-supplied file in this session.",
            "DEMO": "Deterministic synthetic record created by the seed script.",
            "SIMULATED": "Produced by an isolated simulator; not operational data.",
            "OPERATOR_RECORDED": "Entered by a person, not independently verified.",
            "IMPORTED": "Loaded from an external file.",
            "ESTIMATED": "Derived with an assumption.",
            "UNKNOWN": "Origin not recorded.",
        },
    }
