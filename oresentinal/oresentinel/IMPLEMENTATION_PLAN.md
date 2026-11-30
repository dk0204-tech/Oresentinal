# Implementation Plan

Phases follow the master directive §41. Status is tracked in `PROGRESS.md`.

## Phase 0 — Research and specification
- Environment survey (Python 3.14, Bun 1.4.2, no Node on PATH, no Firecrawl MCP).
- Persist `MASTER_SPEC.md`, `AGENTS.md`, `ARCHITECTURE.md`, this plan.
- Record design/technical/scientific research actually performed
  (`docs/research/*.md`), source verification attempts and asset provenance.

## Phase 1 — Foundation
- Backend: config, SQLite + SQLAlchemy 2 models, Alembic migration, bcrypt passwords,
  opaque session tokens (hashed at rest), RBAC dependencies, rate limiting, structured
  errors, audit log, health endpoint.
- Frontend: Vite + React + TS + Tailwind tokens, router, TanStack Query, design tokens,
  bundled fonts, API client.
- Deterministic seed: 3 equipment profiles, 3 sources, 3 calibration profiles,
  3 users, demo detection runs (with generated ore imagery), incidents across lifecycle,
  alerts with demo states, downtime records, evaluation dataset with held-out annotations
  and a real evaluation result, health history, queued events, demo conversations.

## Phase 2 — Vertical slice
- Upload → validation → OpenCV baseline candidates → image quality gate → calibration
  check → risk assessment → persisted run/candidates/assessments → frontend inspection.
- Regression tests: blank, solid, corrupt, oversized, wrong type.

## Phase 3 — Application shell and Overview
- Rail + sidebar + toolbar, equipment context, command palette, route transitions.
- Overview: R3F conceptual equipment viewer, analytical regions from real aggregates.

## Phase 4 — Detection / Risk / Incidents
- Scientific image viewer (zoom/pan/fit/fullscreen/compare/overlays), candidate list,
  inspector, export, history, video (sampled) analysis.
- Risk workspace with uncertainty ruler and isolated simulator.
- Incident master-detail, lifecycle transitions, timeline, evidence graph.

## Phase 5 — Analytics and reliability
- Evaluation workflow (annotation import, IoU matching, precision/recall/F1).
- CPIS with coverage, provenance, sensitivity, demo vs measured.
- Downtime analytics, cost calculator with explicit hypothetical framing.
- System health topology from real observations, durable queue with restart recovery.

## Phase 6 — Cinematic landing
- Chapter 1: authored industrial Three.js scene, per-character masked wordmark behind
  displaced ore meshes, GSAP entrance targets from §3A.
- Chapter 2: scroll-driven reversible camera path with authored viewpoints.
- Chapter 3: single persistent GPU particle system, 4 sampled formations, burst envelope,
  pointer repulsion, quality tiers.
- Chapter 4: `SlatRenderer` (WebGL, downsampled brightness grid), controls, editorial
  light section.
- Chapter 5: real screenshots of the built app, asymmetric staggered panels, links.
- Loader with skip, reduced-motion/static fallback, no scroll trapping, single Lenis.

## Phase 7 — Copilot
- OpenAI-compatible provider adapter (server-side), read-only tool registry with
  parameter validation and role checks, SSE streaming, cancellation, persistence,
  sources inspector, deterministic local summariser fallback.

## Phase 8 — Refinement
- Visual review of every route, natural copy pass, performance tuning against measured
  frame timings, responsive checks, a11y (focus, labels, chart summaries), asset cleanup.

## Phase 9 — Validation and delivery
- `pytest` backend suite, frontend `tsc` + production build, route smoke checks with real
  API, screenshots, `TEST_REPORT.md`, `KNOWN_LIMITATIONS.md`, README, final PROGRESS.
