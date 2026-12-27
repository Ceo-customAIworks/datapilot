#!/usr/bin/env bash
# Point DataPilot at Free.ai: ./scripts/use-freeai.sh [API_KEY] [MODEL]
# Without args, prompts for the key without showing it.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$ROOT/backend/.env"
MODEL="${2:-openai/auto-coding}"
BASE_URL="https://api.free.ai/v1"

KEY="${1:-}"
if [ -z "$KEY" ]; then
  printf 'Paste your Free.ai key (sk-free-..., input hidden): '
  read -rs KEY
  echo
fi
if [ -z "$KEY" ]; then
  echo "✗ no key given" >&2
  exit 1
fi

cp "$ENV_FILE" "$ENV_FILE.bak.$(date +%Y%m%d%H%M%S)"
python3 - "$ENV_FILE" "$KEY" "$MODEL" "$BASE_URL" <<'EOF'
import sys
from pathlib import Path

path, key, model, base = Path(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4]
wanted = {"OPENAI_API_BASE": base, "OPENAI_API_KEY": key, "DATAPILOT_MODEL": model}
seen = set()
out = []
for line in path.read_text().splitlines():
    s = line.strip()
    if s and not s.startswith("#") and "=" in s:
        name = s.split("=", 1)[0].strip()
        if name in wanted:
            out.append(f"{name}={wanted[name]}")
            seen.add(name)
            continue
    out.append(line)
for name, val in wanted.items():
    if name not in seen:
        out.append(f"{name}={val}")
path.write_text("\n".join(out) + "\n")
EOF

echo "→ backend/.env now points at Free.ai (model: $MODEL, old file backed up)"
echo "  Restart the backend: BACKEND_PORT=8001 ./run.sh"
