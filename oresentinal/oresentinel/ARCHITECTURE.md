# Architecture

## Overview

```
Browser (React SPA)
  ├─ /                 cinematic landing (lazy-loaded three/gsap bundle)
  └─ /dashboard …      workspace shell (three only for equipment viewer)
        │ fetch /api/v1 (cookie session, JSON)
        ▼
FastAPI (backend/app)
  api/routes  →  services  →  SQLAlchemy 2 models  →  SQLite (WAL)
                    │
                    ├─ detection/  OpenCV baseline, image quality, measurement
                    ├─ calibration/ profile validation + applicability
                    ├─ risk/      single classification + uncertainty policy
                    ├─ alerts/    alert lifecycle + durable queue enqueue
                    ├─ queue/     SQLite durable events, bounded retry, drain
                    ├─ analytics/ aggregates, evaluation, CPIS, downtime
                    └─ copilot/   provider adapter + read-only tool registry
```

Single process; CPU-heavy image work runs in the threadpool so the event loop stays
responsive. SQLite is the only datastore (WAL, foreign keys on). No external services are
required; an OpenAI-compatible provider is optional.

## Backend modules

| Module | Responsibility |
| --- | --- |
| `core/config.py` | Settings from env; paths, CORS, limits, provider config |
| `core/db.py` | Engine/session factory, `PRAGMA foreign_keys`, `session_scope` |
| `core/security.py` | bcrypt hashing, opaque session tokens, role deps, rate limit |
| `core/errors.py` | `AppError` + handler producing `{error:{code,message,details}}` |
| `models/entities.py` | All 21 tables, enums, indexes, provenance columns |
| `detection/engine.py` | `detect(image_bytes, options) -> DetectionOutcome` |
| `detection/quality.py` | Brightness/contrast/sharpness verdicts |
| `calibration/service.py` | Profile validity + resolution compatibility |
| `risk/service.py` | Thresholds, uncertainty policy, rationale |
| `incidents/service.py` | Lifecycle graph, transitions, events, outcomes |
| `alerts/service.py` | Alert creation, local test receiver, receipt evidence |
| `queue/service.py` | Enqueue, claim, drain, backoff, dead letter |
| `analytics/*` | Aggregations, evaluation metrics, CPIS, downtime, finance |
| `copilot/*` | Tool registry (read-only), provider adapter, summaries |

### Detection outcome contract

```python
DetectionOutcome(
  status: COMPLETED | NO_CANDIDATES | INSUFFICIENT_QUALITY | FAILED,
  image: {width, height, sha256, path},
  quality: {brightness, contrast, sharpness, verdict, reasons[]},
  candidates: [Candidate(contour, bbox, area_px, major_axis_px, minor_axis_px,
                         equivalent_diameter_px, solidity, geometric_quality,
                         detection_confidence=None)],
  algorithm, model_version, processed_ms, notes[]
)
```

`geometric_quality` is a shape-regularity score (documented formula). It is never shown
as recognition probability. `detection_confidence` exists in the schema but stays `null`
with `confidence_source="UNAVAILABLE"` for the baseline.

### Risk policy (single implementation)

```
if no valid physical measurement → INSUFFICIENT DATA
band(x): x < warning → LOW; warning ≤ x < max → MEDIUM; x ≥ max → HIGH
base = band(point_size)
conservative = band(point_size + uncertainty)   # upper bound
final = conservative
boundary_uncertain = base != conservative
```
Rationale is a human string built from equipment code, thresholds, size, uncertainty and
the policy version so detection, risk page, incidents, analytics and Copilot all agree.

### Provenance invariants

`data_origin` ∈ {MEASURED, OPERATOR_RECORDED, IMPORTED, ESTIMATED, SIMULATED, DEMO,
UNKNOWN}; `verification_status` ∈ {VERIFIED, UNVERIFIED, PARTIAL, NOT_APPLICABLE}.
Aggregations carry the distinct origins of their inputs. Demo-only aggregations are
tagged `environment="DEMO"` and never merged into measured statistics.

## Frontend structure

```
src/
  routes/            one folder per workspace page (lazy-loaded)
  workspace/         shell: Rail, Sidebar, Topbar, CommandPalette, Drawer
  components/ui/     Button, Panel, Field, Badge, Empty, ProvenanceTag, Dialog, Metric
  components/charts/ hand-built SVG charts (line, bar, distribution, sparkline)
  components/detection/ ImageViewer, CandidateRow, Inspector, Uploader
  components/equipment/ EquipmentViewer (R3F, conceptual models)
  components/incidents/ Timeline, EvidenceGraph
  components/copilot/ Conversation, Sources, Composer
  cinematic/         landing chapters, particles, SlatRenderer, loader
  services/          api client + typed DTOs
  stores/            UI prefs (quality tier, sidebar, equipment context)
  styles/            tokens.css, base.css, workspace.css
```

State: TanStack Query owns server state (staleness, retries, invalidation after
mutations); Zustand owns preferences and cross-page equipment/time-range context persisted
to `localStorage`. No Redux. Charts are hand-built SVG: full control of axes, units,
accessibility summaries and drill-down, no chart library weight.

Performance: landing chapters are separate lazy chunks behind `React.lazy`; Three canvases
use `frameloop="never"` when offscreen via IntersectionObserver, DPR capped per quality
tier, geometries/materials disposed on unmount, `webglcontextlost` handled, and all
animations skipped under `prefers-reduced-motion` or STATIC tier.
