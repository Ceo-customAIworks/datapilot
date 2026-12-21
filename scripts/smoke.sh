#!/usr/bin/env bash
# End-to-end smoke test against a running server on localhost:8000
set -euo pipefail
BASE="${BASE:-http://localhost:8000}"

echo "→ /health"
curl -sf "$BASE/health" | grep -q '"ok"' || { echo "  FAIL"; exit 1; }

CSV="${CSV:-demo-data/tips.csv}"
if [ -f "$CSV" ]; then
  echo "→ using local CSV: $CSV"
else
  echo "→ downloading tips.csv"
  CSV=$(mktemp)
  trap 'rm -f "$CSV"' EXIT
  curl -sfL https://raw.githubusercontent.com/mwaskom/seaborn-data/master/tips.csv -o "$CSV"
fi

echo "→ /upload"
curl -sf -F "file=@$CSV" "$BASE/upload" | grep -q '"table":"tips"' || { echo "  FAIL"; exit 1; }

echo "→ /tables"
curl -sf "$BASE/tables" | grep -q '"tips"' || { echo "  FAIL"; exit 1; }

echo "→ /ask"
RESP=$(curl -sf -X POST "$BASE/ask" -H 'content-type: application/json' \
  -d '{"question":"Which day has the highest average tip?"}')
echo "$RESP" | python3 -m json.tool
echo "$RESP" | grep -q '"sql":' || { echo "  FAIL: no sql field"; exit 1; }
echo "$RESP" | grep -q '"result":' || { echo "  FAIL: no result field"; exit 1; }

echo "✔ Smoke test passed"
