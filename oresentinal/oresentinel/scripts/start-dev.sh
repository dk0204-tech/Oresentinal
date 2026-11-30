#!/usr/bin/env bash
# Start the OreSentinel API and interface for local review.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
python="${root}/.venv/bin/python"

if [[ ! -x "${python}" ]]; then
  echo "No virtual environment found at .venv. Create it and install backend/requirements.txt first." >&2
  exit 1
fi

if [[ ! -d "${root}/frontend/node_modules" ]]; then
  echo "Frontend dependencies are not installed. Run: cd frontend && bun install" >&2
  exit 1
fi

cleanup() {
  [[ -n "${api_pid:-}" ]] && kill "${api_pid}" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "Starting API on http://127.0.0.1:8000 ..."
PYTHONPATH="${root}/backend" "${python}" -m uvicorn app.main:app --host 127.0.0.1 --port 8000 &
api_pid=$!

sleep 2

echo "Starting interface on http://127.0.0.1:5173 ..."
cd "${root}/frontend"
bun run dev

echo ""
echo "Open http://127.0.0.1:5173 and sign in with analyst@oresentinel.local / Sentinel#2026"
