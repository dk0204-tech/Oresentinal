# Known limitations

These are properties of the prototype, not bugs to be hidden. The interface states most of them
in context.

## Detection

- The detector is a classical contour baseline (`classical_contour_v1`, `baseline-1.0.0`), not a
  trained industrial model. Its performance on plant footage is unknown.
- It emits no calibrated detection confidence; candidates therefore show “Unavailable” rather
  than a fabricated score.
- It is sensitive to lighting, dust, scale and occlusion. The quality gate refuses clearly
  unusable frames but cannot rescue a poor-but-passing frame.
- No live camera or video stream is connected. Video analysis samples a stored file offline.

## Measurement

- Millimetres require a calibration profile that matches the image resolution exactly. No
  profile exists for arbitrary camera geometry.
- Size is the longest projected axis of a 2D contour. It is not a volumetric measurement and
  does not account for perspective or orientation beyond the calibration assumption.
- Calibration profiles shipped with the demo are unverified. Measurement uncertainty is a
  profile-level percentage, not a full error propagation model.

## Risk and operations

- Equipment thresholds are placeholder demo values from the previous concept, marked unverified.
  They are not engineering specifications.
- `risk-policy-1.0.0` is a documented heuristic with a conservative uncertainty band, not a
  validated safety model.
- Downtime is operator-entered or seeded demo data; no causal link between a detection and a
  stoppage is established.
- Alerts are delivered only to an in-process “local test receiver”. There is no email, SMS, PLC
  or SCADA integration. Historical demo alerts are marked `SIMULATED` and have no latency.
- The event queue is durable SQLite, but delivery is single-machine and not exactly-once.

## Evaluation

- The evaluation dataset is eight synthetic scenes generated in code. It measures the baseline on
  a controlled bench, not plant performance.
- Eight scenes are a small sample; precision/recall have wide uncertainty that is not modelled.
- The proposed CPIS composite (0.30/0.25/0.20/0.15/0.10) is an experimental construct. It reports
  coverage and sensitivity rather than presenting a single authoritative score.
- MEASURED CPIS is correctly unavailable because essential components have no measured evidence.

## Interface and graphics

- The equipment model is a conceptual, not-to-scale primitive model. It is not an engineering
  drawing and does not reflect clearances or wear.
- The “Kage” reference could not be retrieved for verification, so the spatial chapter is an
  original composition. No claim of visual equivalence is made.
- The introduction is designed for modern browsers with WebGL; STATIC mode substitutes a
  simplified composition. Screenshots were captured at 1440×900 only.
- Generated industrial images are art direction. They are never used as detection evidence.
- Lenis smooth scrolling and heavy effects are disabled under reduced motion; the page then
  becomes a conventional scrolling document.

## Data and environment

- The deployment contains synthetic demo records by default. They are labelled at every level but
  can be mistaken for history if exported without their origin fields.
- SQLite (WAL) is appropriate for a single-machine prototype, not concurrent plant deployment.
- No multi-tenant separation, backup schedule or retention policy is implemented.
- The demonstration password is documented for reviewers. Any shared deployment must change it
  and use HTTPS.
