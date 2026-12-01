# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Stage 1 — build the React interface with the committed Bun lockfile.
# ---------------------------------------------------------------------------
FROM oven/bun:1 AS frontend-build

WORKDIR /build/frontend
COPY frontend/package.json frontend/bun.lock ./
RUN bun install --frozen-lockfile
COPY frontend/ ./
RUN bun run build

# ---------------------------------------------------------------------------
# Stage 2 — FastAPI runtime serving the built interface from frontend/dist.
# ---------------------------------------------------------------------------
FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PYTHONPATH=/app/backend \
    PORT=8000 \
    MEDIA_DIR=/app/backend/var/media \
    EXPORTS_DIR=/app/backend/var/exports \
    AUTO_CREATE_SCHEMA=false \
    RUN_MIGRATIONS=true \
    SEED_DEMO_DATA=false

# opencv-python-headless still needs libglib/libgomp at import time; libjpeg backs Pillow.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libglib2.0-0 libgomp1 libjpeg62-turbo \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN python -m pip install --no-cache-dir --upgrade pip \
    && python -m pip install --no-cache-dir -r backend/requirements.txt

COPY backend/ backend/
COPY --from=frontend-build /build/frontend/dist frontend/dist
COPY scripts/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

RUN chmod +x /usr/local/bin/docker-entrypoint.sh \
    && mkdir -p backend/var/media backend/var/exports \
    && useradd --create-home --uid 10001 --shell /usr/sbin/nologin appuser \
    && chown -R appuser:appuser /app

USER appuser
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 \
    CMD python -c "import os,urllib.request;urllib.request.urlopen('http://127.0.0.1:'+os.environ.get('PORT','8000')+'/healthz',timeout=4)" || exit 1

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
