# Datasets

## `DS-BENCH-01` — synthetic conveyor bench

This is the only evaluation dataset shipped with the prototype. It is generated in code by
`bench.py` and contains no third-party imagery.

- **Scene size:** 1600 × 900 pixels.
- **Content:** a deterministic conveyor-like background with scattered ore stones drawn as
  irregular polygons, highlights and shadow. A fixed random seed per scene makes the set
  reproducible.
- **Annotations:** each stone has a polygon and a ground-truth physical size in millimetres.
  Annotations are generated with the scene, not hand-labelled.
- **Split:** `held-out`. The detector is not tuned per scene; the seed script runs the real
  detector over all eight scenes to produce the stored evaluation.
- **Licence:** part of this repository; no external licence applies.
- **What it can measure:** detection precision/recall/F1 at a chosen IoU, and measurement error
  against the annotated sizes when a matching calibration profile is used.
- **What it cannot measure:** plant performance, robustness to dust/water/lighting, or performance
  on material types not drawn by this generator.

The dataset is labelled `DEMO` and marked `PARTIAL` verification in the interface. Do not present
its metrics as industrial accuracy.

## Adding a dataset

A new dataset must be registered in the `evaluation_dataset` and `evaluation_item` tables with:

- a code, version, split and description;
- item images and annotated objects with polygons and size metadata;
- a licence and source field that truthfully states where the imagery came from;
- a `data_origin` of `MEASURED`, `IMPORTED` or `DEMO` as appropriate.

Evaluation results store the IoU criteria and measurement-error sample size. Do not add synthetic
results to a measured dataset or remove the demo label without replacing the imagery.
