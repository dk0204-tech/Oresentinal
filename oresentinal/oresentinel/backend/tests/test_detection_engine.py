"""Regression tests for the forbidden legacy defects in the detection pipeline."""

from __future__ import annotations

import cv2
import numpy as np
import pytest

from app.core.errors import InvalidInput
from app.detection.engine import detect
from app.datasets.bench import encode_jpeg, make_scene


def _blank(value: int = 118) -> bytes:
    return encode_jpeg(np.full((900, 1600, 3), value, dtype=np.uint8), quality=90)


def test_blank_image_produces_no_candidates():
    outcome = detect(_blank())
    assert outcome.candidates == []
    assert outcome.status in {"INSUFFICIENT_QUALITY", "NO_CANDIDATES"}
    assert outcome.status != "COMPLETED"


def test_white_image_produces_no_candidates():
    outcome = detect(_blank(250))
    assert outcome.candidates == []
    assert outcome.status != "COMPLETED"


def test_solid_dark_image_is_not_interpreted_as_material():
    outcome = detect(_blank(15))
    assert outcome.candidates == []


def test_corrupt_bytes_are_rejected():
    with pytest.raises(InvalidInput):
        detect(b"this is not an image")


def test_empty_payload_is_rejected():
    with pytest.raises(InvalidInput):
        detect(b"")


def test_tiny_image_is_rejected():
    image = np.zeros((16, 16, 3), dtype=np.uint8)
    with pytest.raises(InvalidInput):
        detect(encode_jpeg(image))


def test_geometric_quality_is_not_reported_as_confidence():
    outcome = detect(encode_jpeg(make_scene(13).image))
    assert outcome.status == "COMPLETED"
    assert outcome.candidates, "bench scene should yield candidate regions"
    for candidate in outcome.candidates:
        payload = candidate.as_dict()
        assert payload["detection_confidence"] is None
        assert payload["confidence_source"] == "UNAVAILABLE"
        assert 0.0 <= payload["geometric_quality"] <= 1.0
        # the legacy heuristic floor must not reappear
        assert payload["geometric_quality"] != 0.70 + 0.25 * payload["solidity"]


def test_mask_is_derived_from_contours_not_invented():
    outcome = detect(encode_jpeg(make_scene(26).image))
    for candidate in outcome.candidates:
        assert len(candidate.contour) >= 3
        assert candidate.bbox["w"] > 0 and candidate.bbox["h"] > 0
        assert candidate.area_px > 0


def test_quality_reports_measured_values():
    outcome = detect(encode_jpeg(make_scene(39).image))
    quality = outcome.quality
    assert quality["verdict"] == "ADEQUATE"
    assert quality["contrast"] > 0
    assert quality["sharpness"] >= 0
    assert quality["version"].startswith("image-quality")


def test_noise_only_image_does_not_create_a_large_box():
    rng = np.random.default_rng(5)
    noise = rng.integers(90, 150, (900, 1600, 3), dtype=np.uint8)
    outcome = detect(encode_jpeg(noise))
    # Texture alone may produce small regions, but never a fabricated large candidate.
    assert all(c.area_px < 0.08 * 1600 * 900 for c in outcome.candidates)
    assert all(c.detection_confidence is None for c in outcome.candidates)


def test_oversized_images_are_downscaled_but_coordinates_stay_in_original_space():
    scene = make_scene(52)
    large = cv2.resize(scene.image, (2400, 1350), interpolation=cv2.INTER_CUBIC)
    outcome = detect(encode_jpeg(large))
    assert outcome.width == 2400 and outcome.height == 1350
    for candidate in outcome.candidates:
        assert 0 <= candidate.bbox["x"] <= 2400
        assert candidate.bbox["x"] + candidate.bbox["w"] <= 2400 + 1
