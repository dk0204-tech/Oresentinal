# OreSentinel AI — deployment on Render + Supabase (free tiers)

Repository layout matters for Render: the GitHub repository root contains
`oresentinal/`, and the application root is `oresentinal/oresentinel` (the directory with
`frontend/`, `backend/`, `scripts/`, `README.md` and `.env.example`).

| Setting | Value |
| --- | --- |
| GitHub repository root | `Oresentinal/` (the repo you push to) |
| Application root | `oresentinal/oresentinel/` |
| Dockerfile path (repository-relative) | `oresentinal/oresentinel/Dockerfile` |
| Docker build context | `oresentinal/oresentinel` |
| Render Blueprint file | `render.yaml` at the repository root |

Two Docker stages produce one image: Bun builds the React/Vite interface
(`frontend/dist`), then a Python 3.12 slim stage installs `backend/requirements.txt`,
copies the built interface and runs FastAPI. FastAPI serves the SPA and the API from the
same origin, so the UI is byte-for-byte the existing one and no frontend URL
configuration is needed.

Everything below uses only free plans: Render free web service, Supabase free PostgreSQL,
Supabase free Storage (1 GB).

---

## 1. Supabase PostgreSQL

1. Create a project at <https://supabase.com> (free plan).
2. Open **Project Settings → Database → Connection string** and copy the **Connection
   pooling** URI (port `6543`). Keep `?sslmode=require` on the end:

   ```
   postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres?sslmode=require
   ```

   Both `postgres://` and `postgresql://` are accepted; the app rewrites them to the
   psycopg 3 driver (`postgresql+psycopg://`) on load, so a copied string works unchanged.
3. That string is the `DATABASE_URL` environment variable. Never commit it.

The schema is owned by Alembic. The container entrypoint runs `alembic upgrade head`
because `RUN_MIGRATIONS=true`, and `AUTO_CREATE_SCHEMA=false` stops SQLAlchemy from
creating tables outside migrations.

## 2. Supabase Storage (persistent media)

A free Render web service has an ephemeral filesystem, so uploads would disappear on a
redeploy or restart. Media is therefore mirrored into Supabase Storage.

1. In Supabase open **Storage → New bucket**, name it `oresentinel-media`, keep it
   **private**.
2. Open **Project Settings → API** and copy:
   - **Project URL** → `SUPABASE_URL` (for example `https://abcdefgh.supabase.co`)
   - **service_role** key → `SUPABASE_SERVICE_KEY`

   The service role key stays server-side. It is read only by the backend, is never sent
   to the browser, and must never be committed.
3. `SUPABASE_STORAGE_BUCKET` is optional and defaults to `oresentinel-media`.

How it behaves: every stored file is written to the local media directory first and then
uploaded with an upsert. `GET /api/v1/media/{path}` reads the local copy when present and
otherwise downloads it from the bucket, so detection previews, thumbnails, video frames
and evaluation dataset images survive restarts. Without `SUPABASE_URL` and
`SUPABASE_SERVICE_KEY` the app still works and uses local disk only.

## 3. Render

### Option A — Blueprint (recommended)

1. Push this repository to GitHub (`main`).
2. In Render choose **New → Blueprint**, select the repository, and apply. Render reads
   `render.yaml` at the repository root and creates the `oresentinel` Docker service with
   build context `oresentinal/oresentinel` and Dockerfile
   `oresentinal/oresentinel/Dockerfile`.
3. Render prompts for the variables marked `sync: false`. Enter `DATABASE_URL`,
   `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `DEMO_PASSWORD` and (optionally) `CORS_ORIGINS`.

   `CORS_ORIGINS` is optional because the UI and API share one origin. Set it to the
   deployed URL (`https://oresentinel.onrender.com`) only if another origin calls the API.

### Option B — Existing Docker web service

In the service's **Settings**:

- **Language / Environment:** Docker
- **Dockerfile Path:** `oresentinal/oresentinel/Dockerfile`
- **Docker Build Context Directory:** `oresentinal/oresentinel`
- **Health Check Path:** `/healthz`

`No matching entries` in Render's Dockerfile picker means the path does not resolve from
the repository root. The value must be `oresentinal/oresentinel/Dockerfile` — not
`Dockerfile`, not `backend/Dockerfile`, and not `oresentinel/Dockerfile` (that is missing
the outer `oresentinal` directory of the repository).

### Environment variables

| Variable | Required | Value |
| --- | --- | --- |
| `DATABASE_URL` | yes | Supabase pooled PostgreSQL URI with `sslmode=require` |
| `ENVIRONMENT` | yes | `production` |
| `SUPABASE_URL` | recommended | `https://<project-ref>.supabase.co` |
| `SUPABASE_SERVICE_KEY` | recommended | Supabase `service_role` key (server-side only) |
| `SUPABASE_STORAGE_BUCKET` | no | `oresentinel-media` |
| `DEMO_PASSWORD` | yes | a strong password replacing `Sentinel#2026` |
| `CORS_ORIGINS` | no | deployed origin, comma separated |
| `COOKIE_SECURE` | no | `true` (already the default when `ENVIRONMENT=production`) |
| `COOKIE_SAMESITE` | no | `lax` |
| `SESSION_TTL_HOURS` | no | `12` |
| `AUTO_CREATE_SCHEMA` | no | `false` (image default) |
| `RUN_MIGRATIONS` | no | `true` (image default) |
| `SEED_DEMO_DATA` | no | `true` seeds demo records once, when none exist |
| `WEB_CONCURRENCY` | no | `1` on the free plan (512 MB) |
| `MEDIA_DIR` / `EXPORTS_DIR` | no | `/app/backend/var/media`, `/app/backend/var/exports` |
| `COPILOT_API_KEY` | no | empty uses the deterministic local summariser |

Secrets belong in Render's environment-variable UI, never in the repository. `.env`,
`backend/var/`, `*.db`, `.venv/` and `node_modules/` are excluded by both Git and
`.dockerignore`.

### Free-plan notes

- OpenCV and the detector peak around 300–400 MB; keep `WEB_CONCURRENCY=1` and
  `MAX_VIDEO_FRAMES` at its 48 default.
- A free instance sleeps after 15 minutes idle; the next request takes 30–60 seconds.
- Uploads are capped by `MAX_UPLOAD_BYTES` (12 MB default).

## 4. First boot

The entrypoint runs, in order:

1. `alembic upgrade head` — creates or updates the PostgreSQL schema.
2. `python -m app.seed` when `SEED_DEMO_DATA=true` — equipment profiles, the synthetic
   benchmark dataset, demo detection runs, incidents and alerts. It is idempotent: if demo
   runs already exist it returns without writing.
3. `uvicorn app.main:app` on `$PORT` behind Render's proxy
   (`--proxy-headers --forwarded-allow-ips=*`), so client IPs and the HTTPS scheme are
   correct and `COOKIE_SECURE` cookies are accepted.

Demo accounts (change `DEMO_PASSWORD` first):

| Role | Email |
| --- | --- |
| Administrator | `admin@oresentinel.local` |
| Analyst | `analyst@oresentinel.local` |
| Viewer | `viewer@oresentinel.local` |

## 5. Verify the deployment

```bash
curl -fsS https://<service>.onrender.com/healthz
# {"status":"ok","version":"1.0.0"}

curl -fsS -o /dev/null -w '%{http_code}\n' https://<service>.onrender.com/            # 200
curl -s   -o /dev/null -w '%{http_code}\n' https://<service>.onrender.com/api/v1/auth/me  # 401
```

Then in a browser: sign in, open **Detection**, upload an image, confirm the thumbnail and
media render, and confirm a `detections/<sha>.png` object exists in the Supabase bucket.
Restart the service and reload the run to confirm the media is re-fetched from storage.

## 6. Local checks (no Docker needed)

```bash
cd oresentinal/oresentinel
python -m venv .venv && .venv/Scripts/python.exe -m pip install -r backend/requirements.txt
cp .env.example .env

# backend tests
cd backend && PYTHONPATH=. ../.venv/Scripts/python.exe -m pytest -q

# frontend production build
cd ../frontend && bun install --frozen-lockfile && bun run build

# serve the built interface through the API
cd .. && PYTHONPATH=backend ./.venv/Scripts/python.exe -m uvicorn app.main:app --port 8000
```

From the repository root, the image can be reproduced with:

```bash
docker build -f oresentinal/oresentinel/Dockerfile -t oresentinel oresentinal/oresentinel
```

Docker was not installed on the machine this change was prepared on, so the image build
itself was not executed there; both stages were verified by running their commands
directly (frontend build, backend tests, and the API serving the built SPA).

## 7. Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `No matching entries` in the Dockerfile picker | Use `oresentinal/oresentinel/Dockerfile`, relative to the repository root. |
| Build fails at `bun install --frozen-lockfile` | `frontend/bun.lock` is out of sync with `package.json`. Run `bun install` locally and commit the lockfile. |
| `ModuleNotFoundError: app` | `PYTHONPATH=/app/backend` and `--app-dir /app/backend` are set by the image; do not override them. |
| `libGL.so.1` / OpenCV import error | `opencv-python-headless` needs `libglib2.0-0` and `libgomp1`, installed in the image. Rebuild after changing the Dockerfile. |
| `psycopg`/`libpq` import error | Requirements install `psycopg[binary]`; rebuild the image after editing requirements. |
| `sqlalchemy.exc.ArgumentError` on startup | `DATABASE_URL` still uses `postgres://`; the app rewrites it, so check for surrounding quotes or whitespace. |
| Migrations hang or time out | Port 6543 is the transaction pooler. Keep `WEB_CONCURRENCY=1` and use the pooled URI. |
| Uploads vanish after redeploy | `SUPABASE_URL`/`SUPABASE_SERVICE_KEY` are unset, so media stayed on local disk. Set both. |
| `403` from Supabase Storage | The bucket must be private and the key must be the `service_role` key, not `anon`. |
| Login fails in production | `COOKIE_SECURE=true` requires HTTPS (Render provides it); plain HTTP will not keep the cookie. |
| Slow first response | Expected cold start on Render's free plan. |
