"""Classical OpenCV candidate detector — baseline-1.0.0.

This is a geometric candidate finder, not a trained recognition model. It reports
contours that *may* be oversized material. It has no calibrated probability of being
a boulder, so `detection_confidence` is always None and `confidence_source` says
UNAVAILABLE.

Design rule inherited from the master spec: when no valid contour exists, return an
empty candidate list. Never synthesise a box, never floor a score.
"""

from __future__ import annotations

import hashlib
import time
from dataclasses import dataclass, field
from typing import Any

import cv2
import numpy as np

from app.core.errors import InvalidInput
from app.detection.quality import assess as assess_quality

ALGORITHM = "classical_contour_v1"
MODEL_VERSION = "baseline-1.0.0"
GEOMETRY_VERSION = "geometry-1.0.0"


@dataclass
class Candidate:
    index: int
    contour: list[list[float]]
    bbox: dict[str, float]
    area_px: float
    perimeter_px: float
    equivalent_diameter_px: float
    major_axis_px: float
    minor_axis_px: float
    aspect_ratio: float
    solidity: float
    edge_strength: float
    geometric_quality: float
    touches_border: bool

    def as_dict(self) -> dict[str, Any]:
        return {
            "index": self.index,
            "label": "Oversized material candidate",
            "contour": self.contour,
            "bbox": self.bbox,
            "area_px": round(self.area_px, 2),
            "perimeter_px": round(self.perimeter_px, 2),
            "equivalent_diameter_px": round(self.equivalent_diameter_px, 2),
            "major_axis_px": round(self.major_axis_px, 2),
            "minor_axis_px": round(self.minor_axis_px, 2),
            "aspect_ratio": round(self.aspect_ratio, 3),
            "solidity": round(self.solidity, 4),
            "edge_strength": round(self.edge_strength, 4),
            "geometric_quality": round(self.geometric_quality, 4),
            "detection_confidence": None,
            "confidence_source": "UNAVAILABLE",
            "touches_border": self.touches_border,
        }


@dataclass
class DetectionOutcome:
    status: str
    width: int
    height: int
    sha256: str
    quality: dict[str, Any]
    candidates: list[Candidate] = field(default_factory=list)
    processed_ms: float = 0.0
    notes: list[str] = field(default_factory=list)
    algorithm: str = ALGORITHM
    model_version: str = MODEL_VERSION


def _decode(data: bytes) -> np.ndarray:
    if not data:
        raise InvalidInput("The uploaded file is empty.")
    buffer = np.frombuffer(data, dtype=np.uint8)
    image = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
    if image is None:
        raise InvalidInput("Could not process this image. Try another file.")
    if image.shape[0] < 32 or image.shape[1] < 32:
        raise InvalidInput("Image is too small to measure (minimum 32 px).")
    return image


def _foreground_mask(gray: np.ndarray) -> tuple[np.ndarray, list[str]]:
    """Illumination-corrected threshold mask. Returns mask plus method notes."""
    notes: list[str] = []
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    sigma = max(gray.shape) * 0.06
    background = cv2.GaussianBlur(blurred, (0, 0), sigma)
    normalised = cv2.divide(blurred, background + 1, scale=255)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(normalised)

    _, otsu = cv2.threshold(clahe, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    fraction = float(np.count_nonzero(otsu)) / otsu.size
    if fraction > 0.55:
        otsu = cv2.bitwise_not(otsu)
        fraction = 1.0 - fraction
        notes.append("Otsu selected the light background; mask inverted to keep material.")

    kernel_open = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    kernel_close = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))
    mask = cv2.morphologyEx(otsu, cv2.MORPH_OPEN, kernel_open)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel_close)
    mask = cv2.medianBlur(mask, 5)
    return mask, notes


def _geometric_quality(solidity: float, rectangularity: float, aspect: float, area_ratio: float) -> float:
    """Shape-regularity score in [0,1]. Not a recognition probability.

    weights: solidity .45, rectangularity .25, aspect .15, size adequacy .15
    """
    aspect_score = max(0.0, 1.0 - min(abs(aspect - 1.25) / 2.5, 1.0))
    size_score = min(1.0, max(0.0, (area_ratio - 0.0005) / 0.02))
    score = 0.45 * solidity + 0.25 * rectangularity + 0.15 * aspect_score + 0.15 * size_score
    return float(min(1.0, max(0.0, score)))


def detect(
    data: bytes,
    *,
    min_area_ratio: float = 0.0012,
    max_candidates: int = 24,
    max_dimension: int = 1600,
    require_adequate_quality: bool = True,
) -> DetectionOutcome:
    started = time.perf_counter()
    image = _decode(data)
    original_h, original_w = image.shape[:2]
    sha = hashlib.sha256(data).hexdigest()

    scale = 1.0
    if max(original_w, original_h) > max_dimension:
        scale = max_dimension / float(max(original_w, original_h))
        working = cv2.resize(
            image, (int(round(original_w * scale)), int(round(original_h * scale))),
            interpolation=cv2.INTER_AREA,
        )
    else:
        working = image

    h, w = working.shape[:2]
    gray = cv2.cvtColor(working, cv2.COLOR_BGR2GRAY)
    gray = cv2.bilateralFilter(gray, 7, 45, 45)
    quality = assess_quality(gray)

    empty = DetectionOutcome(
        status="NO_CANDIDATES",
        width=original_w,
        height=original_h,
        sha256=sha,
        quality=quality,
        processed_ms=round((time.perf_counter() - started) * 1000, 2),
    )

    if quality["verdict"] == "INSUFFICIENT" and require_adequate_quality:
        empty.status = "INSUFFICIENT_QUALITY"
        empty.notes = list(quality["reasons"])
        return empty

    mask, notes = _foreground_mask(gray)
    empty.notes.extend(notes)

    if np.count_nonzero(mask) == 0:
        empty.notes.append("No foreground regions separated from the background.")
        return empty

    min_area = max(120.0, min_area_ratio * w * h)
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    grad_x = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    grad_y = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
    gradient = cv2.magnitude(grad_x, grad_y)

    found: list[Candidate] = []
    rejected = 0
    for contour in contours:
        area = float(cv2.contourArea(contour))
        if area < min_area:
            rejected += 1
            continue
        perimeter = float(cv2.arcLength(contour, True))
        if perimeter <= 0:
            rejected += 1
            continue

        hull = cv2.convexHull(contour)
        hull_area = float(cv2.contourArea(hull))
        solidity = float(area / hull_area) if hull_area > 0 else 0.0
        if solidity < 0.5:
            rejected += 1
            continue

        x, y, bw, bh = cv2.boundingRect(contour)
        rect = cv2.minAreaRect(contour)
        (_, _), (rw, rh), _ = rect
        major = float(max(rw, rh))
        minor = float(min(rw, rh))
        if major <= 0 or minor <= 0:
            rejected += 1
            continue
        aspect = major / minor
        if aspect > 6.0:
            rejected += 1
            continue

        rectangularity = float(area / (bw * bh)) if bw * bh > 0 else 0.0
        equivalent_diameter = float(np.sqrt(4.0 * area / np.pi))

        boundary = np.zeros_like(gray)
        cv2.drawContours(boundary, [contour], -1, 255, 2)
        boundary_values = gradient[boundary > 0]
        edge_strength = float(np.mean(boundary_values) / 255.0) if boundary_values.size else 0.0

        approx = cv2.approxPolyDP(contour, 0.004 * perimeter, True)
        if len(approx) > 160:
            step = max(1, len(approx) // 160)
            approx = approx[::step]
        polygon = [
            [round(float(p[0][0]) / scale, 2), round(float(p[0][1]) / scale, 2)]
            for p in approx
            if len(p) == 1
        ]

        margin = 2.0
        touches = bool(
            x <= margin or y <= margin or x + bw >= w - margin or y + bh >= h - margin
        )

        found.append(
            Candidate(
                index=0,
                contour=polygon,
                bbox={
                    "x": round(float(x) / scale, 2),
                    "y": round(float(y) / scale, 2),
                    "w": round(float(bw) / scale, 2),
                    "h": round(float(bh) / scale, 2),
                },
                area_px=area / (scale * scale),
                perimeter_px=perimeter / scale,
                equivalent_diameter_px=equivalent_diameter / scale,
                major_axis_px=major / scale,
                minor_axis_px=minor / scale,
                aspect_ratio=aspect,
                solidity=solidity,
                edge_strength=edge_strength,
                geometric_quality=_geometric_quality(solidity, rectangularity, aspect, area / (w * h)),
                touches_border=touches,
            )
        )

    if not found:
        empty.notes.append(
            f"No candidate regions matched the geometry filters "
            f"({rejected} region(s) rejected by area, solidity or aspect)."
        )
        return empty

    found.sort(key=lambda c: c.area_px, reverse=True)
    found = found[:max_candidates]
    for i, candidate in enumerate(found):
        candidate.index = i

    if rejected:
        empty.notes.append(f"{rejected} region(s) rejected by geometry filters.")

    return DetectionOutcome(
        status="COMPLETED",
        width=original_w,
        height=original_h,
        sha256=sha,
        quality=quality,
        candidates=found,
        processed_ms=round((time.perf_counter() - started) * 1000, 2),
        notes=empty.notes,
    )
