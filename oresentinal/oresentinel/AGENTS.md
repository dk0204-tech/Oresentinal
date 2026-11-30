# AGENTS.md — working agreements for OreSentinel AI

Read `MASTER_SPEC.md` and `PROGRESS.md` first. `MASTER_SPEC.md` outranks any habit or
template; `PROGRESS.md` says where the build actually is.

## Non-negotiables

1. **No fabricated data or success.** Blank images must yield zero candidates. Never
   invent confidence, delivery, latency, metrics, telemetry or savings. Every record
   carries `data_origin` and `verification_status`; demo data is `DEMO` and isolated.
2. **One risk service.** All classification flows through `backend/app/risk/service.py`.
   Never re-implement thresholds in routes, frontend or seeds.
3. **Calibration gates physical size.** Pixel measurements are always allowed; millimetre
   values require a valid profile matching the image source resolution.
4. **Geometric quality ≠ confidence.** `geometric_quality` describes contour shape only.
   `detection_confidence` stays null unless a calibrated model provides it.
5. **Backend enforces authorization.** Roles VIEWER < ANALYST < ADMINISTRATOR. Media is
   protected. No unauthenticated destructive endpoints.
6. **Durable events.** Queue state lives in SQLite; only a verified destination receipt
   marks an event synchronised.

## Layout

```
oresentinel/
  backend/   FastAPI app, detection engine, services, migrations, tests
  frontend/  React + Vite app: landing (src/cinematic) and workspace (src/routes)
  datasets/  evaluation data documentation
  docs/      research, screenshots, reports
  scripts/   dev start (PowerShell/bash), seed, screenshot capture
```

## Commands (Windows PowerShell, from `oresentinel/`)

```powershell
# backend
./.venv/Scripts/python.exe -m uvicorn app.main:app --app-dir backend --port 8000
# tests
./.venv/Scripts/python.exe -m pytest backend/tests -q
# frontend
cd frontend; bun install; bun run dev      # http://127.0.0.1:5173
cd frontend; bun run build
```

A one-shot starter exists: `./scripts/start-dev.ps1` (backend + frontend) or
`./scripts/start-dev.sh` under Git Bash.

## Conventions

- Python: typed SQLAlchemy 2 models, Pydantic 2 schemas, `api/v1` routes, service layer
  for logic, structured errors `{error:{code,message,details}}`.
- TypeScript: `verbatimModuleSyntax` on, no `any` in service boundaries, API types in
  `src/services/types.ts`, TanStack Query for server state, Zustand for UI state.
- CSS: design tokens in `src/styles/tokens.css`; Tailwind utilities for layout, tokens
  for colour/type. Copper is ambience, never a status colour.
- Commit-sized changes; update `PROGRESS.md` at the end of each phase with real test
  output only.

## Adding a metric

1. Compute it in a service with an explicit window and sample count.
2. Return `{value, sample_size, available, formula, source, verification, limitations}`.
3. Surface it through `/api/v1/analytics/*` and the metric info drawer.
4. Never substitute `0` for missing data.

## Reporting

`TEST_REPORT.md` records commands and observed output. Never write a passing result that
was not executed. `KNOWN_LIMITATIONS.md` records external resources that were unavailable
(ThreeUI source bundle, Firecrawl MCP, licensed plant photography, trained model).
