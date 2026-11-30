from __future__ import annotations

import io

import pytest
from PIL import Image

from app.detection.service import measurement_for
from app.detection.engine import Candidate
from app.calibration.service import check
from app.risk.service import assess
from tests.conftest import login, scene_bytes, upload_scene


def test_analysis_requires_authentication(client, base):
    response = upload_scene(client, base)
    assert response.status_code == 401


def test_viewer_cannot_run_analysis(client, base):
    login(client, "viewer")
    response = upload_scene(client, base)
    assert response.status_code == 403


def test_analysis_returns_candidates_and_assessment(client, base):
    login(client, "analyst")
    response = upload_scene(client, base)
    assert response.status_code == 201, response.text
    run = response.json()["run"]
    assert run["status"] == "COMPLETED"
    assert run["candidates"], "scene should produce candidates"
    assert run["processed_ms"] > 0
    for candidate in run["candidates"]:
        assert candidate["detection_confidence"] is None
        assert candidate["geometric_quality"] is not None
        assessment = candidate["assessment"]
        assert assessment["policy_version"] == "risk-policy-1.0.0"
        assert assessment["classification"] in {"LOW", "MEDIUM", "HIGH", "INSUFFICIENT_DATA"}


def test_uncalibrated_upload_is_pixel_only_and_insufficient(client, base):
    login(client, "analyst")
    response = upload_scene(client, base, seed=26)
    run = response.json()["run"]
    assert run["calibration_check"]["status"] == "NOT_SELECTED"
    for candidate in run["candidates"]:
        assert candidate["size_mm"] is None
        assert candidate["measurement_status"] == "PIXEL_ONLY"
        assert candidate["assessment"]["classification"] == "INSUFFICIENT_DATA"


def test_mismatched_calibration_blocks_physical_scale(client, base):
    login(client, "analyst")
    response = upload_scene(client, base, seed=39, calibration_id=base["mismatch"].id)
    run = response.json()["run"]
    assert run["calibration_check"]["status"] == "RESOLUTION_MISMATCH"
    assert run["calibration_check"]["usable"] is False
    for candidate in run["candidates"]:
        assert candidate["size_mm"] is None
        assert candidate["assessment"]["classification"] == "INSUFFICIENT_DATA"


def test_matching_calibration_produces_millimetres_and_consistent_risk(client, base):
    login(client, "analyst")
    response = upload_scene(client, base, seed=13, calibration_id=base["calibration"].id)
    run = response.json()["run"]
    assert run["calibration_check"]["usable"] is True
    for candidate in run["candidates"]:
        assert candidate["size_mm"] == pytest.approx(
            candidate["major_axis_px"] / base["calibration"].px_per_mm, abs=0.2
        )
        expected = assess(
            equipment=base["equipment"],
            size_mm=candidate["size_mm"],
            size_px=candidate["major_axis_px"],
            uncertainty_mm=candidate["uncertainty_mm"],
            measurement_status=candidate["measurement_status"],
        )
        assert candidate["assessment"]["classification"] == expected.classification
        assert candidate["assessment"]["rationale"] == expected.rationale


def test_measurement_uses_longest_projected_dimension(base):
    candidate = Candidate(
        index=0,
        contour=[[0, 0], [10, 0], [10, 5]],
        bbox={"x": 0, "y": 0, "w": 10, "h": 5},
        area_px=50,
        perimeter_px=30,
        equivalent_diameter_px=8,
        major_axis_px=110,
        minor_axis_px=55,
        aspect_ratio=2,
        solidity=0.9,
        edge_strength=0.4,
        geometric_quality=0.8,
        touches_border=False,
    )
    check_result = check(base["calibration"], 1600, 900)
    width_mm, height_mm, size_mm, uncertainty_mm, status = measurement_for(candidate, check_result)
    assert size_mm == pytest.approx(110 / 0.55, abs=0.2)
    assert width_mm == size_mm
    assert height_mm == pytest.approx(55 / 0.55, abs=0.2)
    assert uncertainty_mm > 0
    assert status == "PHYSICAL_UNVERIFIED"


def test_blank_image_is_reported_as_insufficient_quality(client, base):
    login(client, "analyst")
    buffer = io.BytesIO()
    Image.new("RGB", (1600, 900), (118, 118, 118)).save(buffer, "JPEG")
    files = {"image": ("blank.jpg", buffer.getvalue(), "image/jpeg")}
    response = client.post(
        "/api/v1/detection/analyze",
        files=files,
        data={"equipment_id": str(base["equipment"].id)},
    )
    assert response.status_code == 201, response.text
    run = response.json()["run"]
    assert run["status"] == "INSUFFICIENT_QUALITY"
    assert run["candidates"] == []
    assert run["candidate_count"] == 0


def test_corrupt_upload_is_rejected_without_creating_a_run(client, base):
    login(client, "analyst")
    files = {"image": ("broken.jpg", b"\xff\xd8\xffnotreallyanimage", "image/jpeg")}
    response = client.post(
        "/api/v1/detection/analyze",
        files=files,
        data={"equipment_id": str(base["equipment"].id)},
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "INVALID_INPUT"
    assert client.get("/api/v1/detection/runs?days=30").json()["total"] == 0


def test_unsupported_image_format_is_rejected(client, base):
    login(client, "analyst")
    buffer = io.BytesIO()
    Image.new("RGB", (400, 300), (30, 40, 50)).save(buffer, "GIF")
    files = {"image": ("image.gif", buffer.getvalue(), "image/gif")}
    response = client.post(
        "/api/v1/detection/analyze",
        files=files,
        data={"equipment_id": str(base["equipment"].id)},
    )
    assert response.status_code == 422


def test_oversized_upload_is_rejected(client, base):
    login(client, "analyst")
    payload = b"\x00" * (13 * 1024 * 1024)
    files = {"image": ("huge.jpg", payload, "image/jpeg")}
    response = client.post(
        "/api/v1/detection/analyze",
        files=files,
        data={"equipment_id": str(base["equipment"].id)},
    )
    assert response.status_code == 422


def test_export_csv_contains_provenance(client, base):
    login(client, "analyst")
    run = upload_scene(client, base, calibration_id=base["calibration"].id).json()["run"]
    response = client.get(f"/api/v1/detection/runs/{run['public_id']}/export?fmt=csv")
    assert response.status_code == 200
    assert "data_origin" in response.text
    assert run["public_id"] == response.headers["content-disposition"].split('"')[1].replace(".csv", "")


def test_media_is_protected_and_path_traversal_blocked(client, base):
    login(client, "analyst")
    run = upload_scene(client, base).json()["run"]
    path = run["image"]["path"]
    client.cookies.clear()
    assert client.get(f"/api/v1/media/{path}").status_code == 401
    login(client, "viewer")
    assert client.get(f"/api/v1/media/{path}").status_code == 200
    assert client.get("/api/v1/media/../../.env").status_code in {400, 404, 422}
