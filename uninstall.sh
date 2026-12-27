#!/usr/bin/env bash
# DataPilot uninstaller — tears down the Docker Compose stack.
# Usage: ./uninstall.sh [--remove-data] [--remove-images] [--yes]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
REMOVE_DATA=0
REMOVE_IMAGES=0
ASSUME_YES=0

usage() {
  cat <<'EOF'
Usage: ./uninstall.sh [--remove-data] [--remove-images] [--yes]

  --remove-data    also delete the datapilot-data volume (your uploaded CSV data)
  --remove-images  also delete the built datapilot images
  --yes            answer yes to all prompts (non-interactive)
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --remove-data) REMOVE_DATA=1; shift ;;
    --remove-images) REMOVE_IMAGES=1; shift ;;
    --yes|-y) ASSUME_YES=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "✗ unknown flag: $1" >&2; usage >&2; exit 1 ;;
  esac
done

if ! command -v docker >/dev/null 2>&1; then
  echo "✗ Docker is not installed — nothing to tear down."
  exit 1
fi

cd "$ROOT"

DOWN_ARGS="down"
if [ "$REMOVE_IMAGES" -eq 1 ]; then
  DOWN_ARGS="down --rmi all"
fi
# Ignore ./.env for the same reason as install.sh (stray local file may not parse).
# shellcheck disable=SC2086
docker compose --env-file /dev/null $DOWN_ARGS || true

volumes_matching() {
  docker volume ls --format '{{.Name}}' 2>/dev/null | grep -i datapilot || true
}

echo "→ containers and network removed."
echo "What remains:"
VOLS="$(volumes_matching)"
if [ -n "$VOLS" ]; then
  echo "$VOLS" | while read -r v; do echo "  volume: $v (uploaded CSV data, DuckDB)"; done
else
  echo "  (no datapilot volumes)"
fi
if [ "$REMOVE_IMAGES" -eq 0 ]; then
  echo "  built images kept (pass --remove-images to delete them)"
fi

if [ -n "$VOLS" ]; then
  do_delete=0
  if [ "$REMOVE_DATA" -eq 1 ]; then
    if [ "$ASSUME_YES" -eq 1 ]; then
      do_delete=1
    else
      printf 'Delete the datapilot-data volume(s) above? [y/N] '
      read -r answer || true
      case "$answer" in
        y|Y|yes|YES) do_delete=1 ;;
      esac
    fi
  fi
  if [ "$do_delete" -eq 1 ]; then
    # shellcheck disable=SC2086
    echo "$VOLS" | xargs docker volume rm -- 2>/dev/null || \
      { echo "✗ could not remove volume(s); remove manually:"; echo "$VOLS"; }
  else
    echo "→ keeping data volume(s); re-run with --remove-data to delete."
  fi
fi

echo "→ proving nothing remains:"
docker ps --filter "name=datapilot" --format 'table {{.Names}}\t{{.Status}}'
LEFT="$(volumes_matching)"
if [ -z "$LEFT" ]; then
  echo "→ no datapilot volumes remain."
else
  echo "→ remaining datapilot volume(s):"
  echo "$LEFT"
fi
echo "✓ uninstall complete."
