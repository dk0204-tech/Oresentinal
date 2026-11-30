# Data provenance

## Origin model

Every run, assessment, incident, alert, outcome and dataset carries `data_origin` and, where
relevant, `verification_status`.

| Origin | Meaning in this build |
| --- | --- |
| `MEASURED` | Produced by this application from a file uploaded in the current deployment |
| `DEMO` | Deterministic synthetic record created by `app.seed` |
| `SIMULATED` | Isolated simulator/scenario output; never persisted as operational fact |
| `OPERATOR_RECORDED` | Entered by a person (outcomes, downtime minutes), unverified |
| `IMPORTED` | Reserved; not used by the shipped seed |
| `ESTIMATED` | Derived with an assumption; used only on explicitly labelled fields |
| `UNKNOWN` | Origin not recorded |

Verification values: `VERIFIED`, `PARTIAL`, `UNVERIFIED`, `NOT_APPLICABLE`.

## Detections

- Demo detection runs are created by **running the real detector** on synthetic bench scenes, not
  by fabricating candidate rows. The deliberately blank frame produces `INSUFFICIENT_QUALITY`.
- The synthetic bench generator (`backend/app/datasets/bench.py`) is deterministic and writes
  1600×900 scenes with annotated ground truth. It is not plant imagery.
- Uploaded frames are hashed (SHA-256), stored under the configured media directory and marked
  `MEASURED`. Their assessments remain `UNVERIFIED` until a human or an external process verifies
  them; no such verification workflow is automated here.

## Measurement

- Pixel geometry is always computed: area, perimeter, major/minor axis, solidity, rectangularity,
  aspect ratio, edge strength, border contact.
- Physical millimetres require an active calibration profile whose `image_width`/`image_height`
  match the frame exactly. A mismatch refuses measurement rather than rescaling silently.
- Reported size is the **longest projected axis** divided by `px_per_mm`; uncertainty is a
  percentage of that size from the calibration profile.
- Calibration profiles in the demo (`CAL-BENCH-01`, `CAL-LAB-UNVERIFIED`) are marked `UNVERIFIED`
  and exist to demonstrate the refusal path as well as the successful path.

## Risk

`risk-policy-1.0.0` is the only classifier. It records the point-estimate class, the conservative
class from the upper uncertainty band, whether the band crosses a threshold, and the exact policy
version. Missing physical measurement yields `INSUFFICIENT_DATA`, never `LOW`.

## Evaluation

`DS-BENCH-01` (v1, split `held-out`) contains eight deterministic synthetic scenes with annotated
object polygons and physical sizes. Evaluation uses greedy IoU matching at a configurable
threshold, reports TP/FP/FN, precision, recall, F1 and measurement error, and stores the criteria.
The dataset record states its synthetic origin and the results are marked `PARTIAL` verification.
No accuracy claim about plant performance is made or implied.

## Downtime and outcomes

Downtime enters analytics only through `OutcomeRecord` rows. Demo outcomes are labelled `DEMO`;
outcomes recorded through the UI are `OPERATOR_RECORDED` and `UNVERIFIED`. Downtime comparisons
report availability explicitly and never infer missing hours.

## Seeded demonstration content

`app.seed` creates:

- three equipment profiles with placeholder thresholds marked unverified;
- two calibration profiles, one deliberately unreachable for the 1920×1080 run;
- eight detection runs, including a blank-frame quality failure and a calibration mismatch;
- seven incidents spanning all lifecycle states, with alerts and outcomes;
- 90 days of downtime records and 72 hours of health observations;
- one Copilot conversation;
- a real evaluation of the baseline on the held-out synthetic dataset.

Reset from Settings/API rebuilds demo records while keeping measured uploads. There is no path
that promotes a demo record to measured or vice versa.

## Provenance in the interface

`OriginBadge` is rendered next to runs, candidates, assessments, incidents, alerts, outcomes,
datasets and metric sources. Drawers state sample size and limitations. Where a metric lacks a
denominator, it is shown as unavailable.

## What is absent

- No licensed plant photography or footage.
- No production camera, PLC, SCADA or historian integration.
- No verified equipment threshold document; all thresholds are demo values.
- No external dataset, pretrained industrial model or third-party measurement calibration.
