from __future__ import annotations

import pytest

from app.models.entities import Alert, Incident, QueuedEvent
from tests.conftest import login, upload_scene


def _candidate(client, base, seed: int = 13, calibration: bool = True):
    run = upload_scene(
        client, base, seed=seed, calibration_id=base["calibration"].id if calibration else None
    ).json()["run"]
    return run, run["candidates"][0]


def _create_incident(client, base, candidate):
    response = client.post(
        "/api/v1/incidents",
        json={
            "candidate_id": candidate["id"],
            "equipment_id": base["equipment"].id,
            "title": "Oversized candidate review",
            "summary": "Created by a regression test.",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["incident"]


def test_incident_creation_requires_assessed_candidate(client, base):
    login(client, "analyst")
    response = client.post(
        "/api/v1/incidents",
        json={"candidate_id": 99999, "equipment_id": base["equipment"].id, "title": "Missing"},
    )
    assert response.status_code == 404


def test_viewer_cannot_create_incidents(client, base):
    login(client, "viewer")
    response = client.post(
        "/api/v1/incidents",
        json={"candidate_id": 1, "equipment_id": base["equipment"].id, "title": "Nope"},
    )
    assert response.status_code == 403


def test_lifecycle_transitions_and_alert_delivery(client, base):
    login(client, "analyst")
    _, candidate = _candidate(client, base)
    incident = _create_incident(client, base, candidate)
    code = incident["code"]
    assert incident["status"] == "DETECTED"
    assert "ALERTED" in incident["allowed_transitions"]

    illegal = client.post(f"/api/v1/incidents/{code}/transition", json={"to_status": "RESOLVED"})
    assert illegal.status_code == 422

    alerted = client.post(f"/api/v1/incidents/{code}/transition", json={"to_status": "ALERTED"}).json()["incident"]
    assert alerted["status"] == "ALERTED"
    assert len(alerted["alerts"]) == 1
    assert alerted["alerts"][0]["state"] == "QUEUED"
    assert alerted["alerts"][0]["receipt_id"] is None

    drained = client.post("/api/v1/alerts/dispatch").json()["result"]
    assert drained["delivered"] >= 1

    refreshed = client.get(f"/api/v1/incidents/{code}").json()["incident"]
    alert = refreshed["alerts"][0]
    assert alert["state"] == "DELIVERED"
    assert alert["receipt_id"]
    assert alert["delivery_latency_ms"] is not None
    assert alert["verification_status"] == "VERIFIED"

    acknowledged = client.post(f"/api/v1/incidents/{code}/transition", json={"to_status": "ACKNOWLEDGED"}).json()["incident"]
    assert acknowledged["status"] == "ACKNOWLEDGED"
    assert acknowledged["acknowledged_at"]
    assert acknowledged["alerts"][0]["state"] == "ACKNOWLEDGED"


def test_closing_an_unreviewed_detection_requires_a_note(client, base):
    login(client, "analyst")
    _, candidate = _candidate(client, base, seed=26)
    code = _create_incident(client, base, candidate)["code"]
    response = client.post(f"/api/v1/incidents/{code}/transition", json={"to_status": "CLOSED"})
    assert response.status_code == 422
    closed = client.post(
        f"/api/v1/incidents/{code}/transition",
        json={"to_status": "CLOSED", "note": "Reviewed: candidate is below the warning threshold."},
    )
    assert closed.status_code == 200
    assert closed.json()["incident"]["status"] == "CLOSED"


def test_outcome_requires_review_and_records_downtime(client, base):
    login(client, "analyst")
    _, candidate = _candidate(client, base, seed=39)
    code = _create_incident(client, base, candidate)["code"]
    blocked = client.post(
        f"/api/v1/incidents/{code}/outcomes",
        json={"intervention": "Removed lump", "outcome_type": "MATERIAL_REMOVED"},
    )
    assert blocked.status_code == 422

    client.post(f"/api/v1/incidents/{code}/transition", json={"to_status": "UNDER_REVIEW"})
    created = client.post(
        f"/api/v1/incidents/{code}/outcomes",
        json={
            "intervention": "Lump broken at the grizzly",
            "outcome_type": "MATERIAL_REMOVED",
            "downtime_minutes": 12.5,
        },
    )
    assert created.status_code == 200
    outcomes = created.json()["incident"]["outcomes"]
    assert outcomes[0]["downtime_minutes"] == 12.5
    assert outcomes[0]["data_origin"] == "OPERATOR_RECORDED"


def test_evidence_graph_contains_real_relations(client, base):
    login(client, "analyst")
    run, candidate = _candidate(client, base)
    incident = _create_incident(client, base, candidate)
    client.post(f"/api/v1/incidents/{incident['code']}/transition", json={"to_status": "ALERTED"})
    detail = client.get(f"/api/v1/incidents/{incident['code']}").json()["incident"]
    graph = detail["evidence_graph"]
    types = {node["type"] for node in graph["nodes"]}
    assert {"incident", "detection_run", "candidate", "assessment", "alert"} <= types
    node_ids = {node["id"] for node in graph["nodes"]}
    for edge in graph["edges"]:
        assert edge["from"] in node_ids and edge["to"] in node_ids
    assert detail["run"]["public_id"] == run["public_id"]


def test_alerts_cannot_be_acknowledged_before_delivery(client, base):
    login(client, "analyst")
    _, candidate = _candidate(client, base, seed=52)
    incident = _create_incident(client, base, candidate)
    client.post(f"/api/v1/incidents/{incident['code']}/transition", json={"to_status": "ALERTED"})
    alert_id = client.get(f"/api/v1/incidents/{incident['code']}").json()["incident"]["alerts"][0]["id"]
    response = client.post(f"/api/v1/alerts/{alert_id}/acknowledge")
    assert response.status_code == 422
    assert response.json()["error"]["details"]["state"] == "QUEUED"


def test_incident_filters_and_pagination(client, base):
    login(client, "analyst")
    for seed in (13, 26, 39):
        _, candidate = _candidate(client, base, seed=seed)
        _create_incident(client, base, candidate)
    page = client.get("/api/v1/incidents?page_size=2&status=DETECTED").json()
    assert page["total"] == 3
    assert len(page["incidents"]) == 2
    assert page["pages"] == 2
    filtered = client.get("/api/v1/incidents?risk=INSUFFICIENT_DATA").json()
    assert filtered["total"] == 0
