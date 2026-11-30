"""The single authoritative risk service.

Every classification in the product — detection results, image annotations, the risk
workspace, incidents, analytics and Copilot — is produced here. Threshold logic is
never reimplemented elsewhere.

Uncertainty policy (risk-policy-1.0.0)
--------------------------------------
The point estimate is mapped to a band. The upper uncertainty bound is mapped as well.
The **conservative** (higher) band becomes the recorded classification, because an
uncertain result must not be presented as safer than it might be. When the two bands
differ, `boundary_uncertain` is true and the rationale names both bands.

Without a valid physical measurement the classification is INSUFFICIENT_DATA. A pixel
measurement alone cannot be compared to a millimetre threshold.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

from app.core.errors import InvalidInput
from app.models.entities import CalibrationProfile, EquipmentProfile, RiskClass

POLICY_VERSION = "risk-policy-1.0.0"
BAND_ORDER = {RiskClass.LOW: 0, RiskClass.MEDIUM: 1, RiskClass.HIGH: 2}
TARGET_ALERT_SECONDS = 120.0


@dataclass
class RiskResult:
    classification: str
    base_classification: str
    observed_size_mm: float | None
    observed_size_px: float | None
    uncertainty_mm: float | None
    warning_threshold_mm: float
    max_threshold_mm: float
    measurement_status: str
    boundary_uncertain: bool
    rationale: str
    policy_version: str = POLICY_VERSION

    def as_dict(self) -> dict[str, object]:
        return {
            "classification": self.classification,
            "base_classification": self.base_classification,
            "observed_size_mm": self.observed_size_mm,
            "observed_size_px": self.observed_size_px,
            "uncertainty_mm": self.uncertainty_mm,
            "warning_threshold_mm": self.warning_threshold_mm,
            "max_threshold_mm": self.max_threshold_mm,
            "measurement_status": self.measurement_status,
            "boundary_uncertain": self.boundary_uncertain,
            "rationale": self.rationale,
            "policy_version": self.policy_version,
        }


def validate_thresholds(equipment: EquipmentProfile) -> None:
    warning = equipment.warning_threshold_mm
    maximum = equipment.max_threshold_mm
    if warning is None or maximum is None or not math.isfinite(warning) or not math.isfinite(maximum):
        raise InvalidInput("Equipment thresholds must be finite numbers.")
    if warning <= 0 or maximum <= warning:
        raise InvalidInput(
            "Equipment thresholds are invalid: the maximum must be greater than the warning threshold.",
            {"warning_mm": warning, "max_mm": maximum},
        )


def band(size_mm: float, warning: float, maximum: float) -> RiskClass:
    if size_mm >= maximum:
        return RiskClass.HIGH
    if size_mm >= warning:
        return RiskClass.MEDIUM
    return RiskClass.LOW


def assess(
    *,
    equipment: EquipmentProfile,
    size_mm: float | None,
    size_px: float | None,
    uncertainty_mm: float | None,
    measurement_status: str,
    calibration: CalibrationProfile | None = None,
) -> RiskResult:
    validate_thresholds(equipment)
    warning = float(equipment.warning_threshold_mm)
    maximum = float(equipment.max_threshold_mm)

    if size_mm is None or measurement_status in {"PIXEL_ONLY", "UNAVAILABLE"}:
        reason = (
            "No valid physical measurement. Pixel dimensions cannot be compared with "
            "millimetre thresholds."
        )
        if calibration is None:
            reason += " Select a calibration profile recorded for this image source."
        return RiskResult(
            classification=RiskClass.INSUFFICIENT_DATA.value,
            base_classification=RiskClass.INSUFFICIENT_DATA.value,
            observed_size_mm=None,
            observed_size_px=size_px,
            uncertainty_mm=None,
            warning_threshold_mm=warning,
            max_threshold_mm=maximum,
            measurement_status=measurement_status,
            boundary_uncertain=False,
            rationale=reason,
        )

    if not math.isfinite(size_mm) or size_mm <= 0:
        raise InvalidInput("Measured size must be a finite positive number.")

    uncertainty = float(uncertainty_mm or 0.0)
    upper = size_mm + abs(uncertainty)
    base = band(size_mm, warning, maximum)
    conservative = band(upper, warning, maximum)
    final = conservative if BAND_ORDER[conservative] > BAND_ORDER[base] else base
    boundary = base != final

    verified = measurement_status == "PHYSICAL_VERIFIED"
    rationale = (
        f"{equipment.code} thresholds are {warning:g} mm (warning) and {maximum:g} mm (maximum). "
        f"Measured {size_mm:.0f} mm ± {abs(uncertainty):.0f} mm "
        f"({measurement_status.replace('_', ' ').lower()}). "
        f"The point estimate is {base.value}; the upper bound {upper:.0f} mm is {conservative.value}. "
    )
    if boundary:
        rationale += (
            "The uncertainty interval crosses a threshold, so the conservative band is "
            "recorded. Review the measurement before acting on it."
        )
    else:
        rationale += f"Recorded as {final.value} under {POLICY_VERSION}."
    if not verified:
        rationale += " The calibration profile is not independently verified."

    return RiskResult(
        classification=final.value,
        base_classification=base.value,
        observed_size_mm=round(size_mm, 1),
        observed_size_px=round(size_px, 1) if size_px is not None else None,
        uncertainty_mm=round(abs(uncertainty), 1),
        warning_threshold_mm=warning,
        max_threshold_mm=maximum,
        measurement_status=measurement_status,
        boundary_uncertain=boundary,
        rationale=rationale,
    )
