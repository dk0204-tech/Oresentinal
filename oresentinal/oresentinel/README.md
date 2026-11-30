# OreSentinel AI

A research prototype for industrial boulder detection, crusher risk assessment, incident
response, detection-system evaluation and downtime analytics. It was built for the Tata Steel
Women of Mettle 2026 problem statement.

OreSentinel is **human-reviewed decision support**. It is not a certified industrial safety
system, an autonomous crusher controller or a verified live plant deployment. It issues no
control commands and connects to no plant network.

## What the prototype does

- Accepts a still frame or a short clip, validates it, and runs a versioned classical detector.
- Measures each candidate in pixels; converts to millimetres only when a stored calibration
  profile matches the frame resolution exactly.
- Classifies risk through one backend policy service, using both the point estimate and a
  conservative uncertainty band.
- Keeps an incident lifecycle (detected → alerted → acknowledged → under review → resolved →
  closed) with an append-only event timeline, evidence graph and operator-recorded outcomes.
- Evaluates the detector against an annotated synthetic benchmark and reports precision,
  recall, F1 and measurement error with their limitations.
- Surfaces a proposed composite protection index (CPIS) with explicit coverage and sensitivity.
- Reports application health, queue durability and alert delivery only where a receipt exists.

Everything is labelled by origin: `DEMO`, `MEASURED`, `OPERATOR_RECORDED`, `SIMULATED` or
`UNKNOWN`. Demo records are seeded deterministically and are never presented as plant history.

## Stack

| Layer | Choice |
| --- | --- |
| API | FastAPI, Pydantic 2, SQLAlchemy 2, Alembic |
| Data | SQLite (WAL, foreign keys on), local media directory |
| Detection | OpenCV classical contour baseline (`classical_contour_v1` / `baseline-1.0.0`) |
| Frontend | React 18, TypeScript, Vite 6, Tailwind v4, TanStack Query, Zustand |
| Graphics | Three.js with React Three Fiber for the equipment model, hand-authored particle field |
| Auth | bcrypt password hashes, opaque hashed session tokens, HttpOnly cookies |

## Running locally

Requirements: Python 3.11+ (tested on 3.14), Node 20+ or Bun 1.1+.

```bash
# from the project root
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r backend/requirements.txt   # Windows
# .venv/bin/python -m pip install -r backend/requirements.txt         # POSIX

cp .env.example .env
```

Start the API:

```bash
PYTHONPATH=backend ./.venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Start the interface:

```bash
cd frontend
bun install
bun run dev        # http://127.0.0.1:5173, proxies /api to :8000
```

Build the interface so the API can serve it at `http://127.0.0.1:8000/`:

```bash
cd frontend && bun run build
```

Convenience scripts are in `scripts/` (`start-dev.ps1`, `start-dev.sh`). The migration is
`alembic upgrade head`; `AUTO_CREATE_SCHEMA=true` creates the schema directly for local demos.

## Demonstration accounts

| Role | Email | Password |
| --- | --- | --- |
| Analyst | `analyst@oresentinel.local` | `Sentinel#2026` |
| Administrator | `admin@oresentinel.local` | `Sentinel#2026` |
| Viewer | `viewer@oresentinel.local` | `Sentinel#2026` |

Change `DEMO_PASSWORD` in `.env` before sharing a deployment. The accounts exist only to make
the prototype reviewable.

## Seed and reset

```bash
# from the project root
PYTHONPATH=backend ./.venv/Scripts/python.exe -m app.seed
```

The seed creates equipment profiles, a synthetic benchmark dataset, detection runs produced by
actually running the detector on synthetic bench scenes, incidents, alerts, downtime outcomes,
health observations and one Copilot conversation. Rebuilding demo data from Settings removes
only demo records; measured uploads are preserved.

## Tests and checks

```bash
# backend
cd backend && PYTHONPATH=. ../.venv/Scripts/python.exe -m pytest -q

# frontend
cd frontend && bun run typecheck && bun run build
```

Current results are recorded in `TEST_REPORT.md`. They were produced by executing the commands
in this repository, not estimated.

## Documentation

- `MASTER_SPEC.md` — the full product directive and acceptance criteria
- `ARCHITECTURE.md` — system boundaries and data flow
- `PROGRESS.md` — what is complete, what is simulated, what remains
- `DESIGN_SYSTEM.md` / `GRAPHICS_ARCHITECTURE.md` — visual and graphics decisions
- `API_REFERENCE.md` — endpoint inventory
- `DATA_PROVENANCE.md` — origin model and dataset provenance
- `SECURITY.md` — implemented controls and residual gaps
- `TEST_REPORT.md` — executed checks
- `KNOWN_LIMITATIONS.md` — honest limits of the prototype
- `docs/research/` — design, technical and scientific notes
- `SOURCE_VERIFICATION.md` / `ASSET_PROVENANCE.md` — reference and asset record

## Licence and use

This repository is a competition prototype. Third-party assets and fonts retain their own
licences; see `ASSET_PROVENANCE.md`. Do not present the demonstration records as plant data or
the detector as a certified safety function.
