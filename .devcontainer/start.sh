#!/bin/sh
# (Re)starts DataPilot on every Codespace start. Safe to re-run: busy ports
# are left alone. Computes browser-reachable URLs so the UI talks to the API
# through Codespaces port forwarding (or plain localhost, locally).
set -eu
cd "$(dirname "$0")/.."

BACKEND_PORT="${BACKEND_PORT:-8000}"
FRONTEND_PORT="${FRONTEND_PORT:-3000}"
LOGDIR="$(pwd)/.dev-logs"
mkdir -p "$LOGDIR"

if [ -n "${CODESPACE_NAME:-}" ] && [ -n "${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-}" ]; then
  API_URL="https://${CODESPACE_NAME}-8000.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
  UI_URL="https://${CODESPACE_NAME}-3000.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
else
  API_URL="http://localhost:${BACKEND_PORT}"
  UI_URL="http://localhost:${FRONTEND_PORT}"
fi

port_busy() {
  curl -s -m 2 -o /dev/null "http://localhost:$1/" 2>/dev/null
}

if port_busy "$BACKEND_PORT"; then
  echo "--> backend :$BACKEND_PORT busy, leaving it alone"
elif [ -x backend/.venv/bin/uvicorn ]; then
  echo "--> starting backend :$BACKEND_PORT"
  (cd backend && CORS_ORIGINS="${UI_URL},http://localhost:${FRONTEND_PORT}" nohup .venv/bin/uvicorn app.main:app --reload --port "$BACKEND_PORT" >>"$LOGDIR/backend.log" 2>&1 & echo $! >"$LOGDIR/backend.pid")
else
  echo "--> backend venv missing — post-create step must run first"
fi

if port_busy "$FRONTEND_PORT"; then
  echo "--> frontend :$FRONTEND_PORT busy, leaving it alone"
elif [ -d frontend/node_modules ]; then
  echo "--> starting frontend :$FRONTEND_PORT (api: $API_URL)"
  (cd frontend && NEXT_PUBLIC_API_URL="$API_URL" PORT="$FRONTEND_PORT" nohup npm run dev >>"$LOGDIR/frontend.log" 2>&1 & echo $! >"$LOGDIR/frontend.pid")
else
  echo "--> frontend node_modules missing — post-create step must run first"
fi

echo "==> UI:  $UI_URL"
echo "==> API: ${API_URL}/docs"
