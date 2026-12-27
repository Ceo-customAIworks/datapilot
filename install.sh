#!/usr/bin/env bash
# DataPilot installer — Docker-based setup.
# Usage: ./install.sh [--no-build] [--backend-port PORT] [--frontend-port PORT]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
BACKEND_PORT="${BACKEND_PORT:-8000}"
FRONTEND_PORT="${FRONTEND_PORT:-3000}"
BUILD_ARG="--build"
TIMEOUT_SECS=180

usage() {
  cat <<'EOF'
Usage: ./install.sh [--no-build] [--backend-port PORT] [--frontend-port PORT]

  --no-build           reuse existing images instead of rebuilding
  --backend-port PORT  host port for the API (default 8000, or $BACKEND_PORT)
  --frontend-port PORT host port for the UI (default 3000, or $FRONTEND_PORT)
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --no-build) BUILD_ARG=""; shift ;;
    --backend-port) BACKEND_PORT="${2:?missing port}"; shift 2 ;;
    --frontend-port) FRONTEND_PORT="${2:?missing port}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "✗ unknown flag: $1" >&2; usage >&2; exit 1 ;;
  esac
done

# Installer banner (mark: docs/icon.svg).
cat <<'BANNER'
 ____        _        ____  _ _       _
|  _ \  __ _| |_ __ _|  _ \(_) | ___ | |_
| | | |/ _` | __/ _` | |_) | | |/ _ \| __|
| |_| | (_| | || (_| |  __/| | | (_) | |_
|____/ \__,_|\__\__,_|_|   |_|_|\___/ \__|
BANNER
echo "DataPilot installer · mark: docs/icon.svg"
echo "→ detected OS/arch: $(uname -s)/$(uname -m)"

# Docker check: never half-install without it.
if ! command -v docker >/dev/null 2>&1; then
  echo "✗ Docker is not installed and this script cannot install it for you."
  echo "  Install Docker from https://docs.docker.com/get-docker/ , then re-run ./install.sh"
  echo "  — or skip Docker entirely with ./run.sh (see \"Local dev\" in README.md)."
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "✗ Docker is installed but the daemon is not running."
  echo "  Start Docker Desktop (or dockerd), then re-run ./install.sh"
  echo "  — or skip Docker entirely with ./run.sh (see \"Local dev\" in README.md)."
  exit 1
fi

# Safe no-op: only seed backend/.env when it is absent; never overwrite secrets.
if [ ! -f "$ROOT/backend/.env" ]; then
  echo "→ creating backend/.env from backend/.env.example (add your LLM key for /ask)"
  cp "$ROOT/backend/.env.example" "$ROOT/backend/.env"
else
  echo "→ backend/.env already exists — leaving it untouched"
fi

echo "→ starting services (backend :$BACKEND_PORT, frontend :$FRONTEND_PORT)"
cd "$ROOT"
# Ignore ./.env for interpolation: stray local files there may not parse as
# KEY=VALUE lines and would abort compose. Every installer knob travels as a
# shell variable, which takes precedence over env files anyway.
# shellcheck disable=SC2086
BACKEND_PORT="$BACKEND_PORT" \
FRONTEND_PORT="$FRONTEND_PORT" \
CORS_ORIGINS="${CORS_ORIGINS:-http://localhost:$FRONTEND_PORT,http://localhost:3001}" \
NEXT_PUBLIC_API_URL="${NEXT_PUBLIC_API_URL:-http://localhost:$BACKEND_PORT}" \
  docker compose --env-file /dev/null up -d $BUILD_ARG

poll() {
  local url="$1" waited=0
  while [ "$waited" -lt "$TIMEOUT_SECS" ]; do
    if curl -sf "$url" >/dev/null 2>&1; then return 0; fi
    sleep 5; waited=$((waited + 5))
  done
  return 1
}

fail=0
if poll "http://localhost:$BACKEND_PORT/health"; then
  echo "→ backend healthy at http://localhost:$BACKEND_PORT/health"
else
  echo "✗ backend did not become healthy within ${TIMEOUT_SECS}s — recent logs:"
  docker compose --env-file /dev/null logs --tail=50 backend || true
  fail=1
fi
if poll "http://localhost:$FRONTEND_PORT/"; then
  echo "→ frontend healthy at http://localhost:$FRONTEND_PORT/"
else
  echo "✗ frontend did not become healthy within ${TIMEOUT_SECS}s — recent logs:"
  docker compose --env-file /dev/null logs --tail=50 frontend || true
  fail=1
fi
if [ "$fail" -ne 0 ]; then
  echo "✗ install incomplete — services were started but health checks failed."
  exit 1
fi

cat <<EOF
✓ DataPilot is up:
  UI:  http://localhost:$FRONTEND_PORT/
  API: http://localhost:$BACKEND_PORT/docs

To remove everything again: ./uninstall.sh
EOF
