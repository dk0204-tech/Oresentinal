"""Read-only analytical tools for Copilot.

Every tool validates its arguments, applies the caller's role, and returns records with
their provenance. Tools never write, never control equipment, and never invent a source.
"""

from __future__ import annotations

from typing import Any, Callable

from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.analytics import cpis as cpis_service
from app.analytics import service as analytics
from app.analytics.metrics import Filters
from app.core.errors import AppError, InvalidInput
from app.health.service import collect as collect_health
from app.models.entities import (
    DetectionRun,
    EquipmentProfile,
    EvaluationDataset,
    Incident,
    RiskAssessment,
    User,
)


class ToolArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")


class EquipmentArgs(ToolArgs):
    equipment_code: str | None = Field(default=None, max_length=40)


class WindowArgs(ToolArgs):
    days: int = Field(default=30, ge=1, le=365)
    equipment_code: str | None = Field(default=None, max_length=40)


class IncidentsArgs(ToolArgs):
    days: int = Field(default=90, ge=1, le=365)
    status: str | None = Field(default=None, max_length=32)
    limit: int = Field(default=8, ge=1, le=25)


class CopisArgs(ToolArgs):
    environment: str = Field(default="DEMO", pattern="^(DEMO|MEASURED)$")
    days: int = Field(default=90, ge=1, le=365)


class ScenarioArgs(ToolArgs):
    downtime_before_hours: float = Field(ge=0, le=10000)
    downtime_after_hours: float = Field(ge=0, le=10000)
    cost_per_hour_inr: float = Field(ge=0, le=100_000_000)
    investment_inr: float = Field(ge=0, le=1_000_000_000)
    recurring_monthly_inr: float = Field(default=0, ge=0, le=100_000_000)


class ProvenanceArgs(ToolArgs):
    days: int = Field(default=90, ge=1, le=365)


class HealthArgs(ToolArgs):
    pass


def _equipment_id(db: Session, code: str | None) -> tuple[int | None, str | None]:
    if not code:
        return None, None
    row = db.execute(select(EquipmentProfile).where(EquipmentProfile.code == code)).scalar_one_or_none()
    if row is None:
        raise InvalidInput(f"No equipment profile matches '{code}'.")
    return row.id, row.code


def _source(kind: str, identifier: Any, label: str, origin: str = "") -> dict[str, Any]:
    return {"type": kind, "id": str(identifier), "label": label, "data_origin": origin}


def equipment_summary(db: Session, _: User, args: EquipmentArgs) -> dict[str, Any]:
    stmt = select(EquipmentProfile).where(EquipmentProfile.is_active.is_(True))
    if args.equipment_code:
        stmt = stmt.where(EquipmentProfile.code == args.equipment_code)
    rows = list(db.execute(stmt).scalars().all())
    records = [
        {
            "code": e.code,
            "name": e.name,
            "kind": e.kind,
            "stage": e.stage,
            "warning_threshold_mm": e.warning_threshold_mm,
            "max_threshold_mm": e.max_threshold_mm,
            "threshold_source": e.threshold_source,
            "threshold_verified": e.threshold_verified,
        }
        for e in rows
    ]
    return {
        "records": records,
        "summary": (
            f"{len(records)} active equipment profile(s). "
            "Thresholds are prototype demo values unless marked verified."
        ),
        "sources": [_source("equipment", e.code, e.name) for e in rows],
        "limitations": [
            "Configured thresholds come from the previous project's demo values and are not certified equipment specifications."
        ],
    }


def detection_summary(db: Session, _: User, args: WindowArgs) -> dict[str, Any]:
    equipment_id, code = _equipment_id(db, args.equipment_code)
    filters = Filters(equipment_id=equipment_id, days=args.days, include_demo=True)
    overview = analytics.overview(db, filters)
    runs = list(
        db.execute(
            select(DetectionRun).order_by(DetectionRun.created_at.desc()).limit(6)
        ).scalars().all()
    )
    records = [
        {
            "run": r.public_id,
            "equipment": r.equipment.code if r.equipment else "",
            "status": r.status,
            "candidates": r.candidate_count,
            "created_at": r.created_at.isoformat(),
            "data_origin": r.data_origin,
        }
        for r in runs
    ]
    return {
        "counts": overview["counts"],
        "window": overview["window"],
        "records": records,
        "summary": (
            f"{overview['counts']['detections']} detection run(s) and "
            f"{overview['counts']['candidates']} candidate(s) in the last {args.days} days"
            + (f" for {code}." if code else ".")
        ),
        "sources": [_source("analytics", f"window-{args.days}d", "Detection analytics")]
        + [_source("detection_run", r.public_id, r.public_id, r.data_origin) for r in runs],
        "limitations": [
            "Counts describe candidate regions, not confirmed oversized material.",
            "Demo origins are included; see the provenance breakdown.",
        ],
    }


def list_incidents(db: Session, _: User, args: IncidentsArgs) -> dict[str, Any]:
    from datetime import timedelta

    from app.models.entities import utcnow

    stmt = select(Incident).where(Incident.opened_at >= utcnow() - timedelta(days=args.days))
    if args.status:
        stmt = stmt.where(Incident.status == args.status.upper())
    rows = list(db.execute(stmt.order_by(Incident.opened_at.desc()).limit(args.limit)).scalars().all())
    records = [
        {
            "code": i.code,
            "equipment": i.equipment.code if i.equipment else "",
            "status": i.status,
            "risk_class": i.risk_class,
            "title": i.title,
            "opened_at": i.opened_at.isoformat(),
            "data_origin": i.data_origin,
        }
        for i in rows
    ]
    return {
        "records": records,
        "summary": f"{len(records)} incident(s) matched.",
        "sources": [_source("incident", i.code, i.title, i.data_origin) for i in rows],
        "limitations": ["Only stored incidents are returned; the assistant cannot see records outside this database."],
    }


def risk_distribution(db: Session, _: User, args: WindowArgs) -> dict[str, Any]:
    equipment_id, code = _equipment_id(db, args.equipment_code)
    filters = Filters(equipment_id=equipment_id, days=args.days, include_demo=True)
    overview = analytics.overview(db, filters)
    ranked = sorted(overview["equipment"], key=lambda item: item["high_risk"], reverse=True)
    top = ranked[0] if ranked else None
    return {
        "distribution": overview["risk_distribution"],
        "counts": overview["counts"],
        "records": [
            {
                "equipment": item["code"],
                "count": item["high_risk"],
                "data_origin": "DEMO" if overview["coverage"]["measured_runs"] == 0 else "MIXED",
            }
            for item in ranked
            if item["high_risk"]
        ],
        "summary": (
            (f"{top['code']} has the most high-risk candidates ({top['high_risk']}) in the last {args.days} days. " if top and top["high_risk"] else "No high-risk candidates were stored in this window. ")
            + ", ".join(
                f"{row['count']} {row['classification'].replace('_', ' ').lower()}"
                for row in overview["risk_distribution"]
            )
        ),
        "sources": [_source("risk_assessment", f"window-{args.days}d", "Risk assessments")],
        "limitations": [
            "INSUFFICIENT DATA means the measurement could not support a classification; it is not a safe result."
        ],
    }


def evaluation_metrics(db: Session, _: User, args: ToolArgs) -> dict[str, Any]:
    data = analytics.performance(db, include_demo=True)
    dataset = None
    if data["available"]:
        dataset = data["dataset"]
    return {
        "performance": data,
        "summary": (
            f"Latest evaluation: precision {data['results'][0]['precision']}, recall {data['results'][0]['recall']} "
            f"on {data['dataset']['sample_count']} image(s)."
            if data["available"]
            else data.get("reason", "No evaluation available.")
        ),
        "sources": [_source("evaluation", dataset["code"], dataset["name"], dataset["data_origin"])]
        if dataset
        else [],
        "limitations": [
            "Evaluation uses synthetic annotated imagery and does not establish plant accuracy."
        ],
    }


def cpis_breakdown(db: Session, _: User, args: CopisArgs) -> dict[str, Any]:
    data = cpis_service.compute(db, Filters(days=args.days), args.environment)
    parts = []
    for component in data["components"]:
        value = "n/a" if not component["available"] else f"{component['value']:.2f}"
        parts.append(f"{component['label']} {value}")
    if data["score"] is None:
        headline = f"{args.environment} CPIS is unavailable"
    else:
        headline = f"{args.environment} CPIS {data['score_percent']}/100"
    return {
        "cpis": data,
        "summary": f"{headline} with {data['coverage_percent']}% evidence coverage ({', '.join(parts)}).",
        "sources": [_source("cpis", data["calculation_version"], "CPIS calculation")],
        "limitations": data["notes"],
    }


def downtime_summary(db: Session, _: User, args: WindowArgs) -> dict[str, Any]:
    equipment_id, code = _equipment_id(db, args.equipment_code)
    filters = Filters(equipment_id=equipment_id, days=args.days, include_demo=True)
    data = analytics.downtime_summary(db, filters)
    return {
        "downtime": data,
        "summary": f"{data['total_hours']} recorded downtime hour(s) across {data['records']} record(s).",
        "sources": [_source("downtime", f"window-{args.days}d", "Downtime records")],
        "limitations": [
            "Recorded downtime is operator-entered or demo data and does not prove causation.",
        ],
    }


def scenario_calculation(db: Session, _: User, args: ScenarioArgs) -> dict[str, Any]:
    data = analytics.scenario(args.model_dump())
    return {
        "scenario": data,
        "summary": (
            f"Hypothetical: {data['results']['downtime_difference_hours']} h saved per month, "
            f"INR {data['results']['monthly_net_benefit_inr']:,.0f} net monthly benefit."
        ),
        "sources": [_source("scenario", "hypothetical", "Cost scenario calculation")],
        "limitations": ["Hypothetical projection only. Not realized savings."],
    }


def system_health(db: Session, _: User, args: HealthArgs) -> dict[str, Any]:
    data = collect_health(db)
    return {
        "health": {"overall": data["overall"], "services": data["services"], "queue": data["queue"]},
        "summary": f"Overall status: {data['overall']}. "
        + ", ".join(f"{s['name']} {s['status']}" for s in data["services"]),
        "sources": [_source("system_health", data["checked_at"], "Runtime health check")],
        "limitations": ["Checks cover this application only. No plant network or machine telemetry is read."],
    }


def data_provenance(db: Session, _: User, args: ProvenanceArgs) -> dict[str, Any]:
    filters = Filters(days=args.days)
    data = analytics.provenance(db, filters)
    return {
        "provenance": data,
        "summary": f"Detection origins: {data['runs']}.",
        "sources": [_source("analytics", f"provenance-{args.days}d", "Provenance breakdown")],
        "limitations": ["DEMO records are synthetic and must not be read as plant performance."],
    }


TOOLS: dict[str, tuple[type[ToolArgs], Callable[[Session, User, Any], dict[str, Any]], str]] = {
    "get_equipment_summary": (
        EquipmentArgs,
        equipment_summary,
        "List configured crusher equipment with warning and maximum size thresholds.",
    ),
    "get_detection_summary": (
        WindowArgs,
        detection_summary,
        "Summarise detection runs and candidate counts for a time window, optionally per equipment.",
    ),
    "list_incidents": (
        IncidentsArgs,
        list_incidents,
        "List stored incidents, optionally filtered by status, with codes and risk classes.",
    ),
    "get_risk_distribution": (
        WindowArgs,
        risk_distribution,
        "Return the LOW/MEDIUM/HIGH/INSUFFICIENT DATA distribution of stored risk assessments.",
    ),
    "get_evaluation_metrics": (
        ToolArgs,
        evaluation_metrics,
        "Return the latest precision, recall and F1 from ground-truth evaluation.",
    ),
    "get_cpis_breakdown": (
        CopisArgs,
        cpis_breakdown,
        "Return the CPIS composite with components, coverage and sensitivity for DEMO or MEASURED records.",
    ),
    "get_downtime_summary": (
        WindowArgs,
        downtime_summary,
        "Summarise recorded downtime hours by equipment and category.",
    ),
    "calculate_scenario": (
        ScenarioArgs,
        scenario_calculation,
        "Run the isolated hypothetical cost calculator. Writes nothing.",
    ),
    "get_system_health": (HealthArgs, system_health, "Return live application health and queue status."),
    "get_data_provenance": (
        ProvenanceArgs,
        data_provenance,
        "Return the origin breakdown so demo and measured records are distinguishable.",
    ),
}


def tool_schema() -> list[dict[str, Any]]:
    specs = []
    for name, (args_model, _handler, description) in TOOLS.items():
        schema = args_model.model_json_schema()
        schema.pop("title", None)
        specs.append(
            {
                "type": "function",
                "function": {
                    "name": name,
                    "description": description,
                    "parameters": schema,
                },
            }
        )
    return specs


def execute_tool(db: Session, user: User, name: str, arguments: dict[str, Any]) -> dict[str, Any]:
    if name not in TOOLS:
        raise InvalidInput(f"Unknown tool '{name}'.", {"allowed": list(TOOLS)})
    args_model, handler, _ = TOOLS[name]
    try:
        parsed = args_model.model_validate(arguments or {})
    except ValidationError as exc:
        raise InvalidInput(
            f"Invalid arguments for {name}.", {"errors": exc.errors(include_url=False)}
        ) from exc
    try:
        result = handler(db, user, parsed)
    except AppError:
        raise
    except Exception as exc:  # noqa: BLE001
        raise InvalidInput(f"Tool {name} failed to read records.") from exc
    result["tool"] = name
    result["arguments"] = parsed.model_dump()
    return result
