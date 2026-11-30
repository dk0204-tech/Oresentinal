# Security

This is a research prototype, not a hardened production service. The controls below are real and
tested; the residual gaps are listed plainly.

## Authentication and sessions

- Passwords are hashed with bcrypt per user; the seed uses a configurable demonstration password
  and the API never returns password hashes.
- Login creates an opaque random token. Only a SHA-256 hash of the token is stored in the
  `session` table; the raw token lives in an `HttpOnly`, `SameSite=Lax` cookie with a configurable
  TTL (default 12 hours). `Secure` is enabled when the deployment is configured for HTTPS.
- Logout deletes the session row; expired sessions are rejected on read.
- Login is rate limited per email and client address (in-process bucket), and failures do not
  reveal whether an account exists.

## Authorisation

- Three roles: VIEWER, ANALYST, ADMINISTRATOR. Route dependencies enforce the minimum role;
  the frontend also hides unavailable actions, but the server is authoritative.
- Upload, incident creation, transitions, outcomes, evaluation runs and alert dispatch require
  ANALYST. Equipment, calibration, settings and demo reset require ADMINISTRATOR.
- Demo reset additionally requires the literal confirmation string `RESET DEMO DATA`.

## Input and file handling

- Uploads are limited by size (`MAX_UPLOAD_BYTES`, default 12 MB), decoded dimensions and
  supported types; the file is decoded before use and failures produce no persisted run.
- Pixels are rescaled for processing but the original file is stored; no user-supplied path is
  used for storage.
- Media is served by an endpoint that resolves the requested path inside the media directory and
  rejects traversal attempts. Media requires an authenticated session.
- All database access uses SQLAlchemy expressions; no string-built SQL is used.
- Request bodies are validated by Pydantic models with `extra="forbid"` for Copilot tool arguments
  and explicit length limits elsewhere.
- Export endpoints write an audit record.

## Transport and headers

The API sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
`Referrer-Policy: no-referrer`, a restrictive `Permissions-Policy`, and a
`Content-Security-Policy` that allows only same-origin scripts, self/data/blob images, same-origin
connections and inline styles (required by the component styling approach). CORS allows only the
configured local origins with credentials.

## Data protection

- Demo accounts use `.local` addresses; the prototype is intended to run on a local machine.
- Uploaded media and the SQLite database stay in `backend/var/` and are excluded from version
  control.
- Copilot provider keys are read from the environment; they are never sent to the browser, logged
  or included in prompts. Without a key, answers are produced locally.
- The Copilot is read-only: ten validated tools, no write tools, no filesystem tools and no
  machinery control. Tool arguments are schema-validated before execution.

## Audit

Privileged and evidentiary actions are recorded in `audit_record`: login failures are rate
limited but not individually listed; detection analysis/export, incident creation/transitions,
equipment updates, calibration creation, settings changes, Copilot conversation deletion and demo
reset are audited with actor, entity and a small detail object.

## Residual gaps (explicit)

- No CSRF token; protection relies on `SameSite=Lax` cookies and JSON-only bodies. A production
  deployment should add a CSRF mechanism or require a custom header on mutating requests.
- Rate limiting is in-process and resets with the server; it is not distributed.
- Session fixation is avoided by issuing a fresh token at login, but there is no refresh/rotation
  schedule or device inventory.
- No MFA, password policy enforcement, account lockout or password reset flow.
- SQLite is a single-machine store; no encryption at rest is configured.
- CSP uses `'unsafe-inline'` for styles. Scripts remain same-origin only.
- The demonstration password is documented for review; any shared deployment must change it and
  use HTTPS.
