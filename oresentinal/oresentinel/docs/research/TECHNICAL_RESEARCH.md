# Technical research notes

## Detection approach

A trained industrial detector was not available, and inventing one would have produced dishonest
numbers. The prototype therefore uses a classical OpenCV baseline:

1. Decode and validate the frame; measure brightness, contrast, sharpness and saturation.
2. Refuse the frame if quality falls below the gate, recording reasons rather than candidates.
3. Segment foreground material with adaptive thresholding and morphology.
4. Extract contours, reject tiny regions and border slivers, and cap the candidate count.
5. Compute geometry: area, perimeter, equivalent diameter, major/minor axis, solidity,
   rectangularity, aspect ratio, edge strength, border contact.
6. Attach no detection confidence, because the baseline has none to offer.

The detector is versioned (`classical_contour_v1`, `baseline-1.0.0`). Regression tests assert that
blank and solid frames produce zero candidates and that geometric quality is never surfaced as
confidence.

## Measurement model

Physical size requires a calibration profile with `px_per_mm`, an exact source resolution and an
uncertainty percentage. When the frame resolution differs, the profile is refused; the run records
a calibration decision and candidates stay in pixels. Reported size is the longest projected axis
divided by `px_per_mm`; `width_mm`/`height_mm` are axis-aligned box dimensions scaled by the same
factor. This is a 2D approximation, documented as such.

## Risk policy

A single policy (`risk-policy-1.0.0`) compares the observed size and its uncertainty band against
equipment thresholds:

- low: upper band < warning;
- medium: upper band ≥ warning and < maximum;
- high: upper band ≥ maximum;
- insufficient data: no physical measurement.

The point-estimate class and the conservative class are both stored, along with a
`boundary_uncertain` flag. Tests cover exact-threshold values and a band that crosses a threshold.

## Durable events

Alerts are written as events in a SQLite queue before delivery. Delivery goes to an in-process test
receiver that returns a receipt; only a stored receipt moves an alert to `DELIVERED`. Retries use
backoff and a dead-letter state. A restart test verifies pending events survive.

## Evaluation

The benchmark is eight deterministic synthetic scenes with annotated polygons and physical sizes.
Matching is greedy IoU at a configurable threshold. Metrics are computed from TP/FP/FN with
explicit undefined-denominator handling; measurement error is reported with its sample size. The
dataset and results are labelled synthetic.

## Frontend architecture

- React 18 with route-level lazy loading; TanStack Query for server state; Zustand for local
  preferences with persistence; no global server-state duplication.
- Hand-built SVG charts avoid a chart dependency and keep the styling consistent.
- Three.js is a shared chunk; the particle field and equipment model only mount when visible.
- A quality tier controls pixel ratio, point count, antialiasing and whether WebGL is used at all.

## Things deliberately not done

- No synthetic confidence calibration: mapping shape regularity to a pseudo-probability would be
  exactly the kind of fabricated metric the brief forbids.
- No client-side threshold logic: the browser never decides risk.
- No video streaming protocol: clips are sampled offline.
- No attempt to hide demo data inside aggregates: provenance is preserved per record.
