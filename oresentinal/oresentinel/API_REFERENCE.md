# API reference

Base path: `/api/v1`. All endpoints return JSON unless noted. Authentication is a session cookie
(`os_session`) created by `POST /auth/login`; missing or expired sessions return `401` with a
shape of `{"error": {"code", "message", "details"}}`.

Roles: **V** viewer (read), **A** analyst (analysis and incident work), **D** administrator
(configuration, demo reset). A role includes the permissions to its left.

## Authentication

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| POST | `/auth/login` | — | Email + password; rate limited per email/IP |
| POST | `/auth/logout` | any | Deletes the session server-side |
| GET | `/auth/me` | any | Current user and permissions |
| GET | `/auth/users` | D | Account list without password material |

## Plant and configuration

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/meta` | any | Version, limits, Copilot mode, equipment count |
| GET | `/equipment` | V | Equipment profiles and thresholds |
| PATCH | `/equipment/{id}` | D | Requires `max > warning`; all edits audited |
| GET | `/sources` | V | Material sources |
| GET | `/calibration` | V | Calibration profiles |
| POST | `/calibration` | D | New profiles are created unverified |

## Detection

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| POST | `/detection/analyze` | A | Multipart: `image`, `equipment_id`, optional `source_id`, `calibration_profile_id`, `notes` |
| POST | `/detection/video` | A | Multipart: `video`, `equipment_id`, optional source/calibration; samples up to `MAX_VIDEO_FRAMES` |
| GET | `/detection/runs` | V | Filters: `equipment_id`, `days`, `status`, `origin`, `media_kind`, `on_date`, `page`, `page_size` |
| GET | `/detection/runs/{public_id}` | V | Full run including candidates and assessments |
| GET | `/detection/runs/{public_id}/export` | V | `fmt=json\|csv`; export is audited |
| GET | `/detection/summary` | V | Counts by status/equipment and median processing time |

Uploads pass type, size and decodability checks. A frame that fails the quality gate produces
`INSUFFICIENT_QUALITY` with no candidates. A failed read produces no persisted run.

## Risk

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/risk/assessments` | V | Filters: `equipment_id`, `classification`, `days`, `limit` |
| GET | `/risk/candidates/{id}` | V | Candidate detail with equipment |
| POST | `/risk/simulate` | any | Isolated calculation; writes nothing; returns `hypothetical: true` |

## Incidents

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/incidents` | V | `q`, filters, sort, pagination |
| POST | `/incidents` | A | Requires a candidate with a physical assessment |
| GET | `/incidents/{code}` | V | Detail with events, alerts, outcomes, evidence graph, allowed transitions |
| POST | `/incidents/{code}/transition` | A | Validated against the lifecycle graph |
| POST | `/incidents/{code}/notes` | A | Append-only note |
| POST | `/incidents/{code}/outcomes` | A | Requires acknowledgement or later status |

## Alerts and queue

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/alerts` | V | Alert records with states and receipts |
| POST | `/alerts/{id}/acknowledge` | A | Records acknowledgement |
| POST | `/alerts/dispatch` | A | Delivers queued alerts to the local test receiver |

## Analytics

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/analytics/overview` | V | Counts, metric envelopes, risk mix, activity, coverage |
| GET | `/analytics/equipment` | V | Equipment comparison |
| GET | `/analytics/alerts` | V | Alert timeline and state counts |
| GET | `/analytics/downtime` | V | Hours, records, origins |
| GET | `/analytics/downtime-comparison` | V | Current vs previous period, availability flag |
| GET | `/analytics/performance` | V | Latest held-out evaluation and metric envelopes |
| GET | `/analytics/cpis` | V | CPIS for `DEMO` or `MEASURED` with sensitivity |
| GET | `/analytics/provenance` | V | Origin breakdown and definitions |
| POST | `/analytics/scenario` | any | Hypothetical cost arithmetic; no writes |
| GET | `/analytics/datasets` | V | Evaluation datasets with items and ground truth |
| GET | `/analytics/evaluations` | V | Evaluation history |
| POST | `/analytics/evaluate` | A | Replays the detector on a dataset; stores a new result |
| GET | `/analytics/export` | V | CSV of metric envelopes and activity |

## System health, Copilot, workspace

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/system-health` | V | Services, queue, environment, history |
| POST | `/system-health/queue/drain` | A | Processes pending delivery events |
| GET | `/notifications` | any | Attention list derived from stored records |
| GET | `/copilot/suggestions` | any | Suggested questions and provider mode |
| GET/POST | `/copilot/conversations` | any | List/create conversations |
| GET/DELETE | `/copilot/conversations/{id}` | any (owner) | Read/delete own conversation |
| POST | `/copilot/conversations/{id}/messages` | any (owner) | SSE stream: `tool`, `delta`, `sources`, `done`, `error` |
| GET | `/settings` / PATCH `/settings` | V / D | Interface, detection and analytics defaults |
| GET | `/audit` | D | Recent privileged actions |
| POST | `/demo/reset` | D | Requires `confirm: "RESET DEMO DATA"`; keeps measured uploads |
| GET | `/media/{path}` | any | Stored evidence, path-validated |

## Errors

Errors use a single envelope and never expose stack traces:

```json
{ "error": { "code": "INVALID_INPUT", "message": "…", "details": {} } }
```

Validation failures (422) include field locations. Authentication failures are deliberately
generic. Rate limits return `429` with a retry hint.
