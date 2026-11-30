from __future__ import annotations

import json

import pytest

from app.copilot.provider import Provider, ProviderError
from app.copilot.service import local_summary
from app.copilot.tools import execute_tool, tool_schema
from app.core.errors import InvalidInput
from tests.conftest import login, upload_scene


def test_authentication_is_required_on_sensitive_routes(client):
    for path in (
        "/api/v1/analytics/overview",
        "/api/v1/incidents",
        "/api/v1/settings",
        "/api/v1/copilot/conversations",
        "/api/v1/system-health",
    ):
        assert client.get(path).status_code == 401, path


def test_login_rejects_bad_password(client, base):
    response = client.post(
        "/api/v1/auth/login", json={"email": "analyst@test.local", "password": "wrong-password"}
    )
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_CREDENTIALS"


def test_login_is_rate_limited(client, base):
    for _ in range(8):
        client.post("/api/v1/auth/login", json={"email": "analyst@test.local", "password": "nope"})
    response = client.post(
        "/api/v1/auth/login", json={"email": "analyst@test.local", "password": "nope"}
    )
    assert response.status_code == 429


def test_viewer_cannot_change_configuration(client, base):
    login(client, "viewer")
    assert client.patch("/api/v1/settings", json={"interface": {"graphics_quality": "LOW"}}).status_code == 403
    assert (
        client.post(
            "/api/v1/calibration",
            json={
                "code": "NEW",
                "name": "New profile",
                "method": "survey",
                "px_per_mm": 1.0,
                "image_width": 1600,
                "image_height": 900,
                "uncertainty_pct": 5,
            },
        ).status_code
        == 403
    )
    assert client.get("/api/v1/audit").status_code == 403


def test_demo_reset_requires_confirmation_and_admin(client, base):
    login(client, "analyst")
    response = client.post("/api/v1/demo/reset", json={"confirm": "RESET DEMO DATA"})
    assert response.status_code == 403

    login(client, "admin")
    wrong = client.post("/api/v1/demo/reset", json={"confirm": "yes"})
    assert wrong.status_code == 422


def test_demo_reset_preserves_measured_records(client, base):
    login(client, "analyst")
    run = upload_scene(client, base, calibration_id=base["calibration"].id).json()["run"]
    assert run["data_origin"] == "MEASURED"
    client.post("/api/v1/auth/logout")

    login(client, "admin")
    response = client.post("/api/v1/demo/reset", json={"confirm": "RESET DEMO DATA"})
    assert response.status_code == 200, response.text
    client.post("/api/v1/auth/logout")

    login(client, "analyst")
    runs = client.get("/api/v1/detection/runs?days=30&page_size=50").json()
    kept = [r for r in runs["runs"] if r["public_id"] == run["public_id"]]
    assert kept and kept[0]["data_origin"] == "MEASURED"
    # the reset rebuilds demo records, which must stay identifiable as DEMO
    assert any(r["data_origin"] == "DEMO" for r in runs["runs"])
    assert all(r["data_origin"] in {"MEASURED", "DEMO"} for r in runs["runs"])


def test_copilot_tool_registry_is_read_only_and_validated():
    names = {spec["function"]["name"] for spec in tool_schema()}
    assert "get_risk_distribution" in names
    assert not any(word in name for name in names for word in ("create", "update", "delete", "set_"))


def test_copilot_rejects_unknown_tools_and_bad_arguments(db, base):
    user = base["users"]["analyst"]
    with pytest.raises(InvalidInput):
        execute_tool(db, user, "drop_tables", {})
    with pytest.raises(InvalidInput):
        execute_tool(db, user, "get_detection_summary", {"days": 99999})
    with pytest.raises(InvalidInput):
        execute_tool(db, user, "get_equipment_summary", {"unexpected": True})


def test_local_summary_is_labelled_and_sourced(db, base):
    text, sources, tools = local_summary(db, base["users"]["analyst"], "What is the CPIS?")
    lowered = text.lower()
    assert "no ai provider is connected" in lowered
    assert "deterministic" in lowered
    assert "CPIS" in text
    assert tools
    assert sources


def test_provider_reports_missing_configuration(monkeypatch):
    provider = Provider()
    provider.api_key = None

    async def _should_not_run(*args, **kwargs):
        raise AssertionError("no network call expected")

    with pytest.raises(ProviderError):
        import asyncio

        asyncio.run(provider.complete([{"role": "user", "content": "hi"}]))


def test_copilot_stream_persists_messages(client, base):
    login(client, "analyst")
    conversation = client.post("/api/v1/copilot/conversations", json={"title": "Test"}).json()
    with client.stream(
        "POST",
        f"/api/v1/copilot/conversations/{conversation['id']}/messages",
        json={"content": "Which incidents still need review?"},
    ) as response:
        assert response.status_code == 200
        body = "".join(response.iter_text())
    assert "event" not in body or "data:" in body
    events = [json.loads(line[6:]) for line in body.splitlines() if line.startswith("data: ")]
    assert any(event["type"] == "delta" for event in events)
    assert any(event["type"] == "done" for event in events)
    done = next(event for event in events if event["type"] == "done")
    assert done["provider"] == "local-summarizer"

    detail = client.get(f"/api/v1/copilot/conversations/{conversation['id']}").json()
    assert detail["messages"][0]["role"] == "user"
    assert detail["messages"][-1]["status"] == "complete"


def test_conversations_are_isolated_between_users(client, base):
    login(client, "analyst")
    conversation = client.post("/api/v1/copilot/conversations", json={"title": "Private"}).json()
    client.post("/api/v1/auth/logout")
    login(client, "admin")
    assert client.get(f"/api/v1/copilot/conversations/{conversation['id']}").status_code == 404
