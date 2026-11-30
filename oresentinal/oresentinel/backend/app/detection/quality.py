"""Image quality assessment.

Quality is measured, never assumed. The verdict gates detection: an image that
cannot support measurement returns INSUFFICIENT_QUALITY instead of candidates.
"""

from __future__ import annotations

from typing import Any

import cv2
import numpy as np

QUALITY_VERSION = "image-quality-1.0.0"

# Thresholds are heuristics for this prototype, documented in KNOWN_LIMITATIONS.
MIN_CONTRAST = 8.0
MIN_SHARPNESS = 12.0
MIN_BRIGHTNESS = 18.0
MAX_BRIGHTNESS = 242.0


def assess(gray: np.ndarray) -> dict[str, Any]:
    brightness = float(np.mean(gray))
    contrast = float(np.std(gray))
    sharpness = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    saturation = float(np.mean(gray >= 250) + np.mean(gray <= 5)) / 2.0

    reasons: list[str] = []
    if contrast < MIN_CONTRAST:
        reasons.append("Image contrast is too low to separate material from background.")
    if sharpness < MIN_SHARPNESS:
        reasons.append("Image appears out of focus; edges are not measurable.")
    if brightness < MIN_BRIGHTNESS:
        reasons.append("Image is underexposed.")
    if brightness > MAX_BRIGHTNESS:
        reasons.append("Image is overexposed.")
    if saturation > 0.98:
        reasons.append("Image is almost entirely uniform; there is nothing to measure.")

    verdict = "INSUFFICIENT" if reasons else "ADEQUATE"
    return {
        "brightness": round(brightness, 2),
        "contrast": round(contrast, 2),
        "sharpness": round(sharpness, 2),
        "saturated_fraction": round(saturation, 4),
        "verdict": verdict,
        "reasons": reasons,
        "version": QUALITY_VERSION,
    }
