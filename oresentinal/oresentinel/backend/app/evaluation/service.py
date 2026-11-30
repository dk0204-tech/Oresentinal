"""Ground-truth evaluation.

Matching: a predicted box matches an annotation when their intersection-over-union is at
least the configured threshold. Matches are greedy, highest IoU first, each annotation and
prediction used once. Unmatched predictions are false positives, unmatched annotations are
false negatives. Denominators that are zero yield `None`, never 0.0 or 1.0.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import InvalidInput, NotFound
from app.detection.engine import detect
from app.models.entities import (
    CalibrationProfile,
    DataOrigin,
    EvaluationDataset,
    EvaluationResult,
    GroundTruthAnnotation,
    User,
)

logger = logging.getLogger("oresentinel.evaluation")
DEFAULT_IOU = 0.3


def _iou(a: dict[str, float], b: dict[str, float]) -> float:
    ax1, ay1, ax2, ay2 = a["x"], a["y"], a["x"] + a["w"], a["y"] + a["h"]
    bx1, by1, bx2, by2 = b["x"], b["y"], b["x"] + b["w"], b["y"] + b["h"]
    ix = max(0.0, min(ax2, bx2) - max(ax1, bx1))
    iy = max(0.0, min(ay2, by2) - max(ay1, by1))
    inter = ix * iy
    union = a["w"] * a["h"] + b["w"] * b["h"] - inter
    return inter / union if union > 0 else 0.0


def _safe_div(numerator: int, denominator: int) -> float | None:
    return round(numerator / denominator, 4) if denominator > 0 else None


def evaluate_dataset(
    db: Session,
    *,
    dataset: EvaluationDataset,
    actor: User,
    iou_threshold: float = DEFAULT_IOU,
    calibration: CalibrationProfile | None = None,
) -> EvaluationResult:
    if not (0.05 <= iou_threshold <= 0.95):
        raise InvalidInput("IoU threshold must be between 0.05 and 0.95.")
    annotations = list(
        db.execute(
            select(GroundTruthAnnotation).where(GroundTruthAnnotation.dataset_id == dataset.id)
        ).scalars().all()
    )
    if not annotations:
        raise InvalidInput("This dataset has no annotated images.")

    settings = get_settings()
    tp = fp = fn = 0
    errors: list[float] = []
    processed = 0
    failures = 0

    for annotation in annotations:
        path = settings.media_dir / annotation.image_path
        if not path.exists():
            failures += 1
            logger.warning("Evaluation image missing: %s", path)
            continue
        try:
            outcome = detect(path.read_bytes(), require_adequate_quality=False)
        except InvalidInput:
            failures += 1
            continue
        processed += 1
        predictions = [
            {"x": c.bbox["x"], "y": c.bbox["y"], "w": c.bbox["w"], "h": c.bbox["h"], "candidate": c}
            for c in outcome.candidates
        ]
        truths = annotation.objects or []

        pairs = []
        for ti, truth in enumerate(truths):
            for pi, prediction in enumerate(predictions):
                score = _iou(truth, prediction)
                if score >= iou_threshold:
                    pairs.append((score, ti, pi))
        pairs.sort(reverse=True)
        used_t, used_p = set(), set()
        for _, ti, pi in pairs:
            if ti in used_t or pi in used_p:
                continue
            used_t.add(ti)
            used_p.add(pi)
            tp += 1
            expected = truths[ti].get("size_mm")
            if expected and predictions[pi]["candidate"].major_axis_px and calibration is not None:
                measured = predictions[pi]["candidate"].major_axis_px / calibration.px_per_mm
                errors.append(abs(measured - float(expected)))
        fn += len([i for i in range(len(truths)) if i not in used_t])
        fp += len([i for i in range(len(predictions)) if i not in used_p])

    if processed == 0:
        raise InvalidInput("No evaluation images could be processed.")

    precision = _safe_div(tp, tp + fp)
    recall = _safe_div(tp, tp + fn)
    f1 = (
        round(2 * precision * recall / (precision + recall), 4)
        if precision is not None and recall is not None and (precision + recall) > 0
        else None
    )

    result = EvaluationResult(
        dataset_id=dataset.id,
        model_version="baseline-1.0.0",
        matching_iou=iou_threshold,
        true_positives=tp,
        false_positives=fp,
        false_negatives=fn,
        precision=precision,
        recall=recall,
        f1=f1,
        sample_count=processed,
        measurement_error_mm=round(sum(errors) / len(errors), 1) if errors else None,
        measurement_error_n=len(errors),
        notes=(
            f"Greedy IoU matching at {iou_threshold:g}. "
            f"{failures} image(s) could not be processed and were excluded. "
            "Synthetic annotated imagery; not plant data."
        ),
        criteria={
            "iou_threshold": iou_threshold,
            "matching": "greedy, highest IoU first, one-to-one",
            "iou": "intersection / union of axis-aligned boxes",
            "unmatched_prediction": "false positive",
            "unmatched_annotation": "false negative",
            "measurement_error": "|measured - annotated| in mm for matched objects with annotations",
        },
        data_origin=dataset.data_origin,
    )
    db.add(result)
    db.commit()
    db.refresh(result)
    logger.info("Evaluation %s: TP=%s FP=%s FN=%s", result.id, tp, fp, fn)
    return result


def dataset_payload(db: Session, dataset: EvaluationDataset) -> dict[str, Any]:
    annotations = list(
        db.execute(
            select(GroundTruthAnnotation).where(GroundTruthAnnotation.dataset_id == dataset.id)
        ).scalars().all()
    )
    objects = sum(len(a.objects or []) for a in annotations)
    return {
        "id": dataset.id,
        "code": dataset.code,
        "name": dataset.name,
        "version": dataset.version,
        "split": dataset.split,
        "description": dataset.description,
        "license": dataset.license,
        "source": dataset.source,
        "data_origin": dataset.data_origin,
        "verification_status": dataset.verification_status,
        "item_count": len(annotations),
        "object_count": objects,
        "items": [
            {
                "id": a.id,
                "image": a.image_path,
                "width": a.image_width,
                "height": a.image_height,
                "objects": a.objects,
                "notes": a.notes,
            }
            for a in annotations
        ],
    }


def get_dataset(db: Session, identifier: int | str) -> EvaluationDataset:
    if isinstance(identifier, int) or str(identifier).isdigit():
        dataset = db.get(EvaluationDataset, int(identifier))
    else:
        dataset = db.execute(
            select(EvaluationDataset).where(EvaluationDataset.code == str(identifier))
        ).scalar_one_or_none()
    if dataset is None:
        raise NotFound("Evaluation dataset", identifier)
    return dataset
