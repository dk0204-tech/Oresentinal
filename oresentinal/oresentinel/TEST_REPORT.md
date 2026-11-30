# Test report

Every result below was produced by executing the command in this repository on 30 November 2026.
Nothing here is estimated.

## Backend

```
cd backend
PYTHONPATH=. ../.venv/Scripts/python.exe -m pytest -q
```

Result: **73 passed, 1 warning in 160.47s** (Starlette `TestClient` deprecation warning from the
environment). Exit code 0.

Coverage by file:

| File | Focus |
| --- | --- |
| `test_detection_engine.py` | blank/solid/corrupt/oversized/unsupported inputs; no fabricated candidate; geometric quality is not confidence; quality gate |
| `test_detection_api.py` | upload validation, calibration mismatch, measurement gating, export, authentication |
| `test_risk_and_calibration.py` | policy boundaries, uncertainty crossing, threshold validation, simulator writes nothing |
| `test_incidents_and_alerts.py` | lifecycle transitions, notes/outcomes, alert receipts, demo alert handling |
| `test_queue.py` | retry/backoff, dead-letter, restart recovery |
| `test_analytics_evaluation.py` | evaluation formulas, undefined denominators, CPIS missing data, scenario maths, provenance |
| `test_security_and_copilot.py` | auth/RBAC, media protection, demo-reset protection, Copilot tool validation, local summary, SSE persistence, isolation |

The suite uses an isolated temporary database and media directory; it does not touch `var/`.

### End-to-end checks performed against the running API

- Login with the analyst account returns 200 and sets the session cookie.
- `GET /meta` returns 200 after the fix to `plant.py` (previously 500 due to a misplaced
  `.scalars()`).
- `GET /detection/runs?days=30&page_size=6` returns 8 total runs.
- Multipart upload of a generated 1600×900 bench frame with `CAL-BENCH-01` produces a
  `MEASURED`, `COMPLETED` run with 8 candidates, `calibration_check.status = USABLE`, physical
  sizes and one `HIGH` classification at 876 mm.
- Copilot SSE with no provider configured streams `tool`, `delta`, `sources` and `done` frames and
  persists the assistant message.
- Production SPA is served by the API with the security headers present and all assets (including
  the five screenshots) returning 200; the landing and workspace load without console errors.

## Frontend

```
cd frontend
bun run typecheck      # tsc --noEmit
bun run build          # tsc --noEmit && vite build
```

- Typecheck: exit 0, no diagnostics.
- Production build: exit 0, 2,242 modules transformed, built in 10.84s; a final rebuild after the last interface edits also passed (14.14s).
- Largest chunk: `three` at 986 KB (276 KB gzip), shared by the equipment viewer and the particle
  field and loaded only where needed.
- Landing chunk is lazy; the particle field is a separate 6 KB chunk.
- Output includes the five captured screenshots under `dist/assets/shots/`.

## Browser verification

Using the Local browser against the Vite dev server and the production API build:

- Signed in with the demonstration analyst account.
- Dashboard renders equipment model, protection score (95.4 DEMO), risk distribution
  (9 high / 3 medium / 15 low / 3 insufficient), activity chart, recent detections with thumbnails
  and incident list.
- Detection run `run_20261130_9f27c047` renders the evidence image, three candidate overlays with
  measurement labels, scale bar (0.55 px/mm), candidate inspector (800 mm, ±35.6, HIGH, boundary
  flag false) and the honest “Confidence Unavailable” value.
- Risk page renders the uncertainty ruler, simulator, ranked assessments and policy text.
- Incident `INC-2026-0005` renders the timeline, alerts with receipts, evidence graph and outcome
  panel.
- Analytics renders KPI envelopes, activity chart, equipment comparison, downtime and the metric
  catalogue.
- System health renders service probes and queue counters after loading; Settings renders the four
  tabs and the equipment threshold form; Copilot renders a stored conversation with tool chips and
  sources.
- Landing renders the wordmark behind the foreground ore masses, the chapter map and the
  formation field. No console errors or CSP violations were observed.

Screenshots captured (1440×900) into `frontend/public/assets/shots/`:
`dashboard.png`, `detection.png`, `risk.png`, `incidents.png`, `analytics.png`.

## Not tested

- No automated frontend unit or end-to-end test suite; verification was typecheck, production
  build and manual browser inspection of the screens listed above.
- No cross-browser or mobile-device run; layout was exercised at 1440×900 and 861×900.
- No load, memory or long-run soak test.
- No plant camera, PLC, SCADA or notification-provider integration exists to test.
- WebGL fallback was exercised by forcing the STATIC tier in code paths, not on a machine without
  a GPU.
