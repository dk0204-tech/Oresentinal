#!/bin/sh
# Container entrypoint: migrate the database, optionally seed demo data, then serve.
set -e

cd /app/backend

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  echo "Applying database migrations ..."
  alembic upgrade head
fi

if [ "${SEED_DEMO_DATA:-false}" = "true" ]; then
  echo "Seeding demonstration records ..."
  python -m app.seed
fi

echo "Starting OreSentinel API on 0.0.0.0:${PORT:-8000} ..."
exec uvicorn app.main:app \
  --app-dir /app/backend \
  --host 0.0.0.0 \
  --port "${PORT:-8000}" \
  --proxy-headers \
  --forwarded-allow-ips="*" \
  --workers "${WEB_CONCURRENCY:-1}"
