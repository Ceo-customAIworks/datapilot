#!/usr/bin/env bash
# DataPilot — full demo scenario setup + run.
# Seeds the database with the whole story (restaurant ops + HR analytics),
# then runs every walkthrough question so you can watch SQL come back audited.
#
# Usage:
#   ./scripts/demo_scenario.sh            # against http://localhost:8000
#   BASE=http://localhost:8001 ./scripts/demo_scenario.sh
#
# Prereqs: backend running (`make dev` or `./run.sh`), LLM key in backend/.env
# (demo default: DATAPILOT_MODEL=xai/grok-3-mini + XAI_API_KEY).
set -euo pipefail

BASE="${BASE:-http://localhost:8000}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

say() { printf '\n━━ %s ━━\n' "$1"; }
ask() {
  local q="$1"
  echo "❓ $q"
  curl -sf -X POST "$BASE/ask" \
    -H 'content-type: application/json' \
    --data "$(python3 -c "import json,sys; print(json.dumps({'question': sys.argv[1]}))" "$q")" \
  | python3 -c "
import json,sys
r = json.load(sys.stdin)
print('   SQL:', (r.get('sql') or r.get('error') or '(none)')[:220].replace(chr(10),' '))
res = r.get('result') or {}
if res.get('columns'):
    print('   cols:', res['columns'])
    for row in res['rows'][:5]: print('   row:', row)
print('   attempts:', r.get('final_attempt'), '| model:', (r.get('generation') or {}).get('model'))
"
}

say "0 · backend health"
curl -sf "$BASE/health"
echo "  ✓ backend live at $BASE"

say "1 · Act One — restaurant ops (tips.csv, 244 bills)"
curl -sf -F "file=@$ROOT/demo-data/tips.csv" "$BASE/upload" \
  | python3 -c "import json,sys; r=json.load(sys.stdin); print('  ✓ table', r['table'], '-', r['row_count'], 'rows')"

say "2 · The money question — average tip per day"
ask "Average tip per day, highest first."

say "3 · Filtered count — parties of 4 or more"
ask "How many parties of 4 or more people are there?"

say "4 · Top-5 detail — biggest bills with day and time"
ask "Show the 5 highest total bills with day and time."

say "5 · Act Two — HR analytics (staff + departments JOIN)"
curl -sf -F "file=@$ROOT/demo-data/staff.csv" "$BASE/upload" \
  | python3 -c "import json,sys; r=json.load(sys.stdin); print('  ✓ table', r['table'], '-', r['row_count'], 'rows')"
curl -sf -F "file=@$ROOT/demo-data/departments.csv" "$BASE/upload" \
  | python3 -c "import json,sys; r=json.load(sys.stdin); print('  ✓ table', r['table'], '-', r['row_count'], 'rows')"
ask "Which department has the highest average salary?"

say "6 · Act Three — trust: honesty + guardrail"
ask "What was the weather like on Sunday?"
echo "🛡 guardrail:"
curl -s -X POST "$BASE/query" -H 'content-type: application/json' \
  -d '{"sql":"DROP TABLE tips","read_only":true}' \
  | python3 -c "import json,sys; print('  ', sys.stdin.read().strip()[:160])"

say "Done — full story ran (see docs/WALKTHROUGH.md for what each step proves)"
