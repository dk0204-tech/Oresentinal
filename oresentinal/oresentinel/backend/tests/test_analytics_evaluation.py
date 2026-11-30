from __future__ import annotations

import pytest

from app.analytics import cpis as cpis_service
from app.analytics import service as analytics
from app.analytics.metrics import Filters
from app.datasets.bench import HEIGHT, WIDTH, encode_jpeg, make_scene
from app.evaluation.service import evaluate_dataset
from app.models.entities import (
    Alert,
    AlertState,
    DataOrigin,
    EvaluationDataset,
    GroundTruthAnnotation,
    HealthObservation,
    User,
)
from tests.conftest import login, upload_scene


def _dataset(
    db, base, scenes: list[int], with_objects: bool = True, blank: bool = False
) -> EvaluationDataset:
    import io

    from PIL import Image

    from app.core.config import get_settings

    dataset = EvaluationDataset(
        code=f"TEST-DS-{len(scenes)}-{with_objects}",
        name="Test dataset",
        version="1.0",
        split="HELD_OUT",
        data_origin=DataOrigin.DEMO.value,
    )
    db.add(dataset)
    db.flush()
    directory = get_settings().media_dir / "dataset" / dataset.code
    directory.mkdir(parents=True, exist_ok=True)
    for index, seed in enumerate(scenes):
        name = f"scene-{index}.jpg"
        if blank:
            buffer = io.BytesIO()
            Image.new("RGB", (WIDTH, HEIGHT), (118, 118, 118)).save(buffer, "JPEG")
            payload = buffer.getvalue()
            objects: list[dict] = []
        else:
            scene = make_scene(seed)
            payload = encode_jpeg(scene.image)
            objects = scene.objects if with_objects else []
        (directory / name).write_bytes(payload)
        db.add(
            GroundTruthAnnotation(
                dataset_id=dataset.id,
                image_path=f"dataset/{dataset.code}/{name}",
                image_width=WIDTH,
                image_height=HEIGHT,
                objects=objects,
                data_origin=DataOrigin.DEMO.value,
            )
        )
    dataset.item_count = len(scenes)
    db.commit()
    db.refresh(dataset)
    return dataset


def test_evaluation_metrics_follow_the_documented_formulas(db, base):
    dataset = _dataset(db, base, [13, 26, 39])
    result = evaluate_dataset(db, dataset=dataset, actor=base["users"]["analyst"], iou_threshold=0.3)
    assert result.sample_count == 3
    assert result.true_positives > 0
    assert result.precision == pytest.approx(
        result.true_positives / (result.true_positives + result.false_positives), abs=1e-4
    )
    assert result.recall == pytest.approx(
        result.true_positives / (result.true_positives + result.false_negatives), abs=1e-4
    )
    if result.precision and result.recall:
        assert result.f1 == pytest.approx(
            2 * result.precision * result.recall / (result.precision + result.recall), abs=1e-4
        )
    assert result.criteria["iou_threshold"] == 0.3
    assert result.measurement_error_n >= 0


def test_undefined_denominator_stays_undefined(db, base):
    dataset = _dataset(db, base, [999], with_objects=False, blank=True)
    result = evaluate_dataset(db, dataset=dataset, actor=base["users"]["analyst"])
    assert result.true_positives == 0
    assert result.false_positives == 0
    assert result.false_negatives == 0
    # no annotations and no predictions: precision and recall are undefined, never 1.0
    assert result.precision is None
    assert result.recall is None
    assert result.f1 is None


def test_recall_is_zero_only_when_annotations_exist_and_none_are_found(db, base):
    dataset = _dataset(db, base, [999], with_objects=False, blank=True)
    # add an annotation far outside anything the detector can report
    annotation = db.execute(
        __import__("sqlalchemy").select(GroundTruthAnnotation).where(GroundTruthAnnotation.dataset_id == dataset.id)
    ).scalar_one()
    annotation.objects = [{"x": 1, "y": 1, "w": 8, "h": 8, "label": "oversized_material"}]
    db.commit()
    result = evaluate_dataset(db, dataset=dataset, actor=base["users"]["analyst"])
    assert result.false_negatives == 1
    assert result.recall == 0.0


def test_invalid_iou_threshold_is_rejected(db, base):
    from app.core.errors import InvalidInput

    dataset = _dataset(db, base, [13])
    with pytest.raises(InvalidInput):
        evaluate_dataset(db, dataset=dataset, actor=base["users"]["analyst"], iou_threshold=0.99)


def test_cpis_measured_environment_is_unavailable_without_measured_records(db):
    result = cpis_service.compute(db, Filters(days=30), "MEASURED")
    assert result["available"] is False
    assert result["coverage"] == 0
    assert result["score"] is None
    assert len(result["missing"]) == 5
    assert result["sensitivity"]


def test_cpis_partial_coverage_is_reported_honestly(db, base):
    analyst: User = base["users"]["analyst"]
    alert = Alert(
        incident_id=None,
        channel="LOCAL_TEST_RECEIVER",
        state=AlertState.DELIVERED.value,
        delivery_latency_ms=900,
        data_origin=DataOrigin.DEMO.value,
    )
    db.add(alert)
    for _ in range(3):
        db.add(
            HealthObservation(
                service="api", status="HEALTHY", latency_ms=8.0, source="seed", version="seed"
            )
        )
    db.commit()
    result = cpis_service.compute(db, Filters(days=30), "DEMO")
    assert result["available"] is True
    assert result["coverage"] < 1.0
    assert result["complete"] is False
    assert "Detection recall" in result["missing"]
    assert result["score_percent"] is not None
    assert result["range"]["min"] <= result["score_percent"] <= result["range"]["max"]


def test_demo_records_can_be_excluded_from_analytics(client, base):
    login(client, "analyst")
    upload_scene(client, base, calibration_id=base["calibration"].id)
    everything = client.get("/api/v1/analytics/overview?days=30&include_demo=true").json()
    measured_only = client.get("/api/v1/analytics/overview?days=30&include_demo=false").json()
    assert everything["counts"]["detections"] == 1
    assert measured_only["counts"]["detections"] == 1  # the upload is MEASURED
    assert everything["coverage"]["origins"]["MEASURED"] == 1
    assert everything["coverage"]["origins"]["DEMO"] == 0


def test_scenario_calculator_math_and_validation(client, base):
    login(client, "analyst")
    response = client.post(
        "/api/v1/analytics/scenario",
        json={
            "downtime_before_hours": 14.5,
            "downtime_after_hours": 3.8,
            "cost_per_hour_inr": 450000,
            "investment_inr": 3200000,
            "recurring_monthly_inr": 40000,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["results"]["downtime_difference_hours"] == pytest.approx(10.7)
    assert body["results"]["monthly_gross_benefit_inr"] == pytest.approx(4815000)
    assert body["results"]["monthly_net_benefit_inr"] == pytest.approx(4775000)
    assert body["results"]["annual_net_benefit_inr"] == pytest.approx(57300000)
    assert body["results"]["payback_months"] == pytest.approx(0.7, abs=0.05)
    assert body["hypothetical"] is True
    assert body["verification_status"] == "NOT_APPLICABLE"

    invalid = client.post(
        "/api/v1/analytics/scenario",
        json={
            "downtime_before_hours": 4,
            "downtime_after_hours": 9,
            "cost_per_hour_inr": 1000,
            "investment_inr": 100,
            "recurring_monthly_inr": 0,
        },
    )
    assert invalid.status_code == 422


def test_negative_scenario_input_is_rejected(client, base):
    login(client, "analyst")
    response = client.post(
        "/api/v1/analytics/scenario",
        json={
            "downtime_before_hours": 10,
            "downtime_after_hours": 4,
            "cost_per_hour_inr": -5,
            "investment_inr": 100,
            "recurring_monthly_inr": 0,
        },
    )
    assert response.status_code == 422


def test_cost_scenario_without_positive_benefit_has_no_payback(client, base):
    login(client, "analyst")
    response = client.post(
        "/api/v1/analytics/scenario",
        json={
            "downtime_before_hours": 5,
            "downtime_after_hours": 5,
            "cost_per_hour_inr": 1000,
            "investment_inr": 100,
            "recurring_monthly_inr": 500,
        },
    )
    assert response.status_code == 200
    assert response.json()["results"]["payback_months"] is None


def test_downtime_comparison_is_unavailable_without_history(client, base):
    login(client, "analyst")
    response = client.get("/api/v1/analytics/downtime-comparison?period_days=30")
    assert response.status_code == 200
    body = response.json()
    assert body["available"] is False
    assert "not establish" in " ".join(body["notes"]).lower()


def test_equipment_thresholds_are_validated_on_update(client, base):
    login(client, "admin")
    bad = client.patch(
        f"/api/v1/equipment/{base['equipment'].id}",
        json={"warning_threshold_mm": 900, "max_threshold_mm": 500},
    )
    assert bad.status_code == 422
    good = client.patch(
        f"/api/v1/equipment/{base['equipment'].id}",
        json={"warning_threshold_mm": 720, "max_threshold_mm": 860},
    )
    assert good.status_code == 200
    assert good.json()["equipment"]["warning_threshold_mm"] == 720
    assert good.json()["equipment"]["threshold_verified"] is False
