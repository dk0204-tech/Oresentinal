"""Calibration validity and applicability.

A px/mm factor is only meaningful for the optical setup it was measured on. A profile
recorded at 1920x1080 does not apply to a 1600x900 upload unless that relationship is
independently established, so a resolution mismatch blocks physical measurement.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

from app.models.entities import CalibrationProfile


@dataclass
class CalibrationCheck:
    usable: bool
    status: str
    reason: str
    px_per_mm: float | None = None
    uncertainty_pct: float | None = None
    verified: bool = False

    def as_dict(self) -> dict[str, object]:
        return {
            "usable": self.usable,
            "status": self.status,
            "reason": self.reason,
            "px_per_mm": self.px_per_mm,
            "uncertainty_pct": self.uncertainty_pct,
            "verified": self.verified,
        }


NOT_SELECTED = CalibrationCheck(
    usable=False, status="NOT_SELECTED", reason="No calibration profile selected."
)


def check(
    profile: CalibrationProfile | None,
    image_width: int,
    image_height: int,
) -> CalibrationCheck:
    if profile is None:
        return NOT_SELECTED
    if not profile.is_active:
        return CalibrationCheck(False, "INVALID_PROFILE", "Calibration profile is inactive.")
    px_per_mm = profile.px_per_mm
    if px_per_mm is None or not math.isfinite(px_per_mm) or px_per_mm <= 0:
        return CalibrationCheck(False, "INVALID_PROFILE", "Calibration factor must be a finite positive number.")
    if profile.image_width <= 0 or profile.image_height <= 0:
        return CalibrationCheck(False, "INVALID_PROFILE", "Profile has no valid reference resolution.")
    if not (0 <= profile.uncertainty_pct < 60):
        return CalibrationCheck(False, "INVALID_PROFILE", "Uncertainty must be between 0 and 60 percent.")
    same_resolution = (
        int(profile.image_width) == int(image_width) and int(profile.image_height) == int(image_height)
    )
    if not same_resolution:
        return CalibrationCheck(
            usable=False,
            status="RESOLUTION_MISMATCH",
            reason=(
                "Profile was recorded at "
                f"{profile.image_width}x{profile.image_height} but this image is "
                f"{image_width}x{image_height}. Physical scale is not transferable."
            ),
        )
    return CalibrationCheck(
        usable=True,
        status="USABLE",
        reason="Profile matches the image resolution.",
        px_per_mm=float(px_per_mm),
        uncertainty_pct=float(profile.uncertainty_pct),
        verified=profile.verification_status == "VERIFIED",
    )


def validate_profile_numbers(px_per_mm: float, uncertainty_pct: float, width: int, height: int) -> None:
    from app.core.errors import InvalidInput

    if not math.isfinite(px_per_mm) or px_per_mm <= 0:
        raise InvalidInput("Calibration factor must be a finite positive number.")
    if not math.isfinite(uncertainty_pct) or uncertainty_pct < 0 or uncertainty_pct >= 60:
        raise InvalidInput("Measurement uncertainty must be between 0 and 60 percent.")
    if width < 32 or height < 32:
        raise InvalidInput("Reference resolution must be at least 32x32 px.")
