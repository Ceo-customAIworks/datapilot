#!/usr/bin/env bash
# DataPilot — one-command local run: backend :8000 + frontend :3000.
# Usage: ./run.sh [--docker]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
BACKEND_PORT="${BACKEND_PORT:-8000}"
FRONTEND_PORT="${PORT:-3000}"

if [ "${1:-}" = "--docker" ]; then
  cd "$ROOT"
  exec docker compose up --build
fi

if [ ! -x "$ROOT/backend/.venv/bin/uvicorn" ]; then
  echo "→ first run: creating backend venv (make install)"
  (cd "$ROOT" && make install)
fi

if [ ! -d "$ROOT/frontend/node_modules" ]; then
  echo "→ first run: installing frontend deps (npm install)"
  (cd "$ROOT/frontend" && npm install)
fi

if [ ! -f "$ROOT/backend/.env" ]; then
  echo "→ note: backend/.env missing — /ask needs an LLM key; upload/query still work"
fi

port_busy() {
  python3 -c "import socket,sys; s=socket.socket(); s.settimeout(0.5); sys.exit(0 if s.connect_ex(('127.0.0.1',$1))==0 else 1)"
}

backend_healthy() {
  curl -sf "http://localhost:$1/health" >/dev/null 2>&1
}

BACKEND_PID=""
FRONTEND_PID=""
cleanup() {
  [ -n "$BACKEND_PID" ] && kill "$BACKEND_PID" 2>/dev/null || true
  [ -n "$FRONTEND_PID" ] && kill "$FRONTEND_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

if port_busy "$BACKEND_PORT"; then
  if backend_healthy "$BACKEND_PORT"; then
    echo "→ backend already up on http://localhost:$BACKEND_PORT — reusing it"
  else
    echo "✗ port $BACKEND_PORT is busy but not a healthy backend."
    echo "  Free it (e.g. lsof -ti :$BACKEND_PORT | xargs kill -9) or run BACKEND_PORT=8001 ./run.sh"
    exit 1
  fi
else
  echo "→ backend on http://localhost:$BACKEND_PORT (docs: /docs)"
  (cd "$ROOT/backend" && .venv/bin/uvicorn app.main:app --reload --port "$BACKEND_PORT") &
  BACKEND_PID=$!
fi

TRIES=0
while port_busy "$FRONTEND_PORT" && [ "$TRIES" -lt 10 ]; do
  echo "→ port $FRONTEND_PORT busy — trying $((FRONTEND_PORT + 1))"
  FRONTEND_PORT=$((FRONTEND_PORT + 1))
  TRIES=$((TRIES + 1))
done
if port_busy "$FRONTEND_PORT"; then
  echo "✗ no free frontend port near ${PORT:-3000}. Free one or run PORT=3001 ./run.sh"
  exit 1
fi

echo "→ frontend on http://localhost:$FRONTEND_PORT"
(cd "$ROOT/frontend" && PORT="$FRONTEND_PORT" NEXT_PUBLIC_API_URL="${NEXT_PUBLIC_API_URL:-http://localhost:$BACKEND_PORT}" npm run dev) &
FRONTEND_PID=$!

wait
