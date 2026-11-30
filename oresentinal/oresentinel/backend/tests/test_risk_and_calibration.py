from __future__ import annotations

import pytest

from app.calibration.service import check
from app.core.errors import InvalidInput
from app.models.entities import EquipmentProfile
from app.risk.service import assess


def _equipment(warning: float = 680, maximum: float = 800) -> EquipmentProfile:
    return EquipmentProfile(
        code="TEST-01",
        name="Test crusher",
        kind="gyratory",
        warning_threshold_mm=warning,
        max_threshold_mm=maximum,
    )


def test_below_warning_is_low():
    result = assess(
        equipment=_equipment(),
        size_mm=500,
        size_px=300,
        uncertainty_mm=10,
        measurement_status="PHYSICAL_VERIFIED",
    )
    assert result.classification == "LOW"
    assert result.boundary_uncertain is False


def test_at_warning_boundary_is_medium():
    result = assess(
        equipment=_equipment(),
        size_mm=680,
        size_px=300,
        uncertainty_mm=0,
        measurement_status="PHYSICAL_VERIFIED",
    )
    assert result.classification == "MEDIUM"


def test_at_maximum_boundary_is_high():
    result = assess(
        equipment=_equipment(),
        size_mm=800,
        size_px=400,
        uncertainty_mm=0,
        measurement_status="PHYSICAL_VERIFIED",
    )
    assert result.classification == "HIGH"


def test_uncertainty_crossing_a_threshold_is_recorded_conservatively():
    result = assess(
        equipment=_equipment(),
        size_mm=660,
        size_px=300,
        uncertainty_mm=40,
        measurement_status="PHYSICAL_VERIFIED",
    )
    assert result.base_classification == "LOW"
    assert result.classification == "MEDIUM"
    assert result.boundary_uncertain is True
    assert "upper bound" in result.rationale


def test_missing_measurement_is_insufficient_data_not_low():
    result = assess(
        equipment=_equipment(),
        size_mm=None,
        size_px=812,
        uncertainty_mm=None,
        measurement_status="PIXEL_ONLY",
    )
    assert result.classification == "INSUFFICIENT_DATA"
    assert result.observed_size_mm is None


def test_invalid_thresholds_are_rejected():
    with pytest.raises(InvalidInput):
        assess(
            equipment=_equipment(warning=800, maximum=400),
            size_mm=500,
            size_px=None,
            uncertainty_mm=0,
            measurement_status="PHYSICAL_VERIFIED",
        )


def test_non_positive_measurement_is_rejected():
    with pytest.raises(InvalidInput):
        assess(
            equipment=_equipment(),
            size_mm=0,
            size_px=None,
            uncertainty_mm=0,
            measurement_status="PHYSICAL_VERIFIED",
        )


def test_calibration_resolution_mismatch_blocks_physical_scale(base):
    result = check(base["mismatch"], 1600, 900)
    assert result.usable is False
    assert result.status == "RESOLUTION_MISMATCH"
    assert result.px_per_mm is None


def test_calibration_matching_resolution_is_usable(base):
    result = check(base["calibration"], 1600, 900)
    assert result.usable is True
    assert result.px_per_mm == pytest.approx(0.55)


def test_invalid_calibration_factor_is_rejected(base):
    base["calibration"].px_per_mm = 0
    result = check(base["calibration"], 1600, 900)
    assert result.usable is False
    assert result.status == "INVALID_PROFILE"


def test_unverified_calibration_is_still_flagged(base):
    result = check(base["calibration"], 1600, 900)
    assert result.verified is False


def test_simulate_endpoint_writes_nothing(client, base):
    from app.models.entities import DetectionRun, Incident

    client.post(
        "/api/v1/auth/login",
        json={"email": "analyst@test.local", "password": "TestPass#1"},
    )
    before = (
        client.get("/api/v1/detection/runs?days=30").json()["total"],
        client.get("/api/v1/incidents").json()["counts"]["total"],
    )
    response = client.post(
        "/api/v1/risk/simulate",
        json={"equipment_id": base["equipment"].id, "size_mm": 720, "uncertainty_mm": 30},
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["hypothetical"] is True
    assert payload["assessment"]["classification"] == "MEDIUM"
    after = (
        client.get("/api/v1/detection/runs?days=30").json()["total"],
        client.get("/api/v1/incidents").json()["counts"]["total"],
    )
    assert before == after
