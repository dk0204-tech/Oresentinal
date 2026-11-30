# Progress

Status at 30 November 2026. This file records what was actually built and executed.

## Complete

### Platform and data

- FastAPI application with a versioned `/api/v1` router, central error envelope, structured
  logging, CORS restricted to local origins and security headers (CSP, frame denial, nosniff).
- 23-table SQLAlchemy model, Alembic initial migration (`b0a4548c022b`), SQLite with WAL and
  foreign keys enforced.
- bcrypt passwords, opaque hashed session tokens, HttpOnly/SameSite cookies, role enforcement,
  in-process rate limiting and an audit trail.
- Deterministic seed: 3 equipment profiles, 2 calibration profiles, 8 detection runs (including a
  blank-frame quality failure and a deliberate 1920×1080 calibration mismatch), 7 incidents across
  all statuses, 6 alerts, 90 days of downtime, 72 health observations, one Copilot conversation
  and a real held-out evaluation.
- `reset_demo_data` rebuilds demo records and preserves measured uploads.

### Intelligence

- Baseline detector (`classical_contour_v1` / `baseline-1.0.0`) with quality gate, candidate
  geometry, border-contact flag and video sampling with IoU tracking.
- Calibration service that refuses resolution mismatches; uncertainty carried through.
- Single risk policy (`risk-policy-1.0.0`) with point and conservative bands, and
  `INSUFFICIENT_DATA` when no physical measurement exists.
- Durable SQLite event queue with retry, backoff, dead-letter and restart recovery; alert delivery
  only via a stored receiver receipt.
- Incident lifecycle graph, append-only events, evidence graph and operator outcomes.
- Analytics with metric envelopes (definition, formula, sample size, source, verification,
  limitations), coverage, CPIS with sensitivity, evaluation with IoU matching, provenance and a
  hypothetical scenario calculator.
- Copilot with ten read-only, schema-validated tools, SSE streaming, persistence, ownership checks
  and a deterministic local summariser when no provider is configured.

### Interface

- Workspace shell: icon rail, contextual sidebar (equipment, thresholds, data environment),
  top bar (global filters, search, notifications, account), command palette (⌘/Ctrl+K,
  ⌘/Ctrl+B), responsive mobile navigation, reduced-motion class.
- Overview: conceptual crusher model (Three.js) with annotations, exploded view, quality-tiered
  DPR and STATIC fallback; CPIS; risk mix; activity chart; equipment comparison; recent evidence;
  incident list; coverage and alert-path panels.
- Detection: image and video upload with validation, scientific viewer (zoom, pan, fit, 1:1,
  fullscreen, overlay toggles, hold-to-compare, scale bar), candidate table and inspector,
  run record, quality gate, export.
- Risk: uncertainty ruler, policy simulator (isolated, writes nothing), ranked assessments,
  evidence/record tabs.
- Incidents: filtered register, lifecycle transitions with validation, timeline, notes, outcomes,
  alerts with receipts, evidence graph.
- Analytics: operation, reliability, evaluation and economics tabs, metric drawers, CPIS and
  sensitivity, provenance, evaluation runner and history, scenario calculator, CSV export.
- Copilot: conversation rail, streaming thread with tool chips and sources, context panel,
  honest provider-mode notice, stop/delete.
- System health: service probes, queue counters and drain action, stored history, simulated-state
  explanation.
- Settings: equipment thresholds with validation, calibration creation, interface defaults,
  demo reset with confirmation, audit trail.
- Login, 404, empty and unavailable states throughout.

### Introduction

- Lazy-loaded cinematic landing: layered hero with genuine wordmark occlusion, 1.35s zoom and
  staggered navigation; spatial chapter; 60k-point four-formation field with quality tiers and a
  static fallback; 52-slat material study; light editorial section; real product screenshots
  linking to working routes.
- Reduced-motion and STATIC paths; single Lenis instance; single scroll loop.

### Verification executed

- Backend: **73 tests passed** (160.47s), exit 0.
- Frontend: `tsc --noEmit` exit 0; `vite build` exit 0 (10.84s, final rebuild 14.14s; five screenshots emitted).
- Live API: login, meta, runs, measured upload, Copilot SSE, production SPA with CSP headers.
- Browser: dashboard, detection, risk, incident, analytics and landing inspected; screenshots saved
  at 1440×900.

## Not done / constrained

- ThreeUI “Kage” reference could not be retrieved or verified (no Firecrawl MCP, direct fetch
  unusable). The spatial chapter is an original industrial composition; this is documented in
  `SOURCE_VERIFICATION.md` and `KNOWN_LIMITATIONS.md`.
- No licensed plant photography or footage. Four images were generated in-session for art
  direction; synthetic bench scenes supply detection evidence.
- No trained industrial detector, no live camera, no PLC/SCADA, no external notification channel.
- The measurement model is 2D longest-axis; no volumetric reconstruction.
- No automated frontend tests, cross-browser matrix or load testing.
- Fonts are bundled but their licence files are not included in this repository; redistribution
  requires verification (see `ASSET_PROVENANCE.md`).
- Nothing was committed to git; the repository was not initialised.
