# DataPilot Walkthrough — the full demo scenario

A complete, repeatable story in three acts: **restaurant ops → HR analytics →
trust**. Every SQL and result below was captured live from this repo
(`xai/grok-3-mini`); your wording may vary slightly, the numbers won't.

Fast path: `./scripts/demo_scenario.sh` runs the whole thing against a live
backend. Slow path: follow along step by step below.

## Setup (once)

```bash
make install && make dev        # backend on http://localhost:8000
# second terminal:
cd frontend && npm install && npm run dev   # UI on http://localhost:3000
```

`/ask` needs one key in `backend/.env` (everything else works without it):

```bash
DATAPILOT_MODEL=xai/grok-3-mini
XAI_API_KEY="xai-..."
```

Then either click **Take the guided tour** in the UI or run:

```bash
./scripts/demo_scenario.sh            # BASE=... to target another port
```

## Scenario map

```text
Act 1 · RESTAURANT OPS (tips: 244 bills)        Act 2 · HR ANALYTICS        Act 3 · TRUST
┌─────────────────────────────────────┐        ┌───────────────────┐        ┌──────────────────┐
│ Q1 money question (GROUP BY + chart)│        │ staff + dept JOIN │        │ honesty sentinel │
│ Q2 filtered count (WHERE + COUNT)   │───────▶│ highest avg salary│───────▶│ guardrail (DROP) │
│ Q3 top-5 detail (ORDER + LIMIT)     │        │ zero-config FK    │        │ decline > invent │
└─────────────────────────────────────┘        └───────────────────┘        └──────────────────┘
```

## Pipeline (what every question travels)

```text
question ─▶ 1 schema briefing ─▶ 2 constrained prompt ─▶ 3 LiteLLM ─▶ 4 extract SQL
             (columns+types+rows+3 samples)   (DuckDB rules, no writes)      (strip fences)
      ─▶ 5 guarded run (read_only regex) ─▶ 6a return SQL+rows+metrics ─▶ UI (SQL + table + chart)
                                     └▶ 6b on error: feed error back, retry (max 3, all logged)
```

See [`architecture.svg`](architecture.svg) for the system view and the
**Pipeline** tab in the UI for an animated replay of these six stages.

## Act 1 · Restaurant ops

Upload `demo-data/tips.csv` → table `tips` (244 rows).

### Q1 — the money question

> Average tip per day, highest first.

```sql
SELECT day, AVG(tip) AS avg_tip
FROM tips
GROUP BY day
ORDER BY avg_tip DESC;
```

| day | avg_tip |
|---|---|
| Sun | 3.26 |
| Sat | 2.99 |
| Thur | 2.77 |
| Fri | 2.73 |

The UI draws this as a bar chart (two columns, second one numeric → chartable).
**Insight:** the chart is free — the agent's contract (name + number columns)
doubles as a rendering rule, no extra model call.

### Q2 — filtered count

> How many parties of 4 or more people are there?

```sql
SELECT COUNT(*) AS n FROM tips WHERE size >= 4;
```

| n |
|---|
| 46 |

**Insight:** the model never saw the data, only the briefing (column `size`,
type BIGINT, sample values). Sample rows are why it writes `size >= 4` instead
of guessing a column like `party_size` — ~200 tokens of context prevents a
whole class of type/name errors.

### Q3 — top-5 detail

> Show the 5 highest total bills with day and time.

```sql
SELECT total_bill, day, time
FROM tips
ORDER BY total_bill DESC
LIMIT 5;
```

| total_bill | day | time |
|---|---|---|
| 50.81 | Sat | Dinner |
| 48.33 | Sat | Dinner |
| 48.27 | Sat | Dinner |
| 48.17 | Sun | Dinner |
| 45.35 | Sun | Dinner |

**Insight:** `LIMIT 5` isn't the model being polite — the system prompt caps
detail queries at 1000 rows and omits LIMIT only for aggregates. Bounded
outputs are a prompt constraint, not a hope.

## Act 2 · HR analytics (the JOIN)

Upload `demo-data/staff.csv` (10 rows) and `demo-data/departments.csv`
(3 rows). No config — the agent finds `staff.dept_id = departments.dept_id`
from column names plus sample rows.

> Which department has the highest average salary?

```sql
SELECT d.dept_name, AVG(s.salary) AS avg_salary
FROM staff s
JOIN departments d ON s.dept_id = d.dept_id
GROUP BY d.dept_name
ORDER BY avg_salary DESC
LIMIT 1;
```

| dept_name | avg_salary |
|---|---|
| Engineering | 96750.0 |

**Insight:** this is the same six-stage pipeline, unchanged — multi-table
reasoning falls out of the schema briefing. The honest limit: the *whole*
schema goes into the prompt, so ~10+ wide tables will need retrieval first
(roadmap, `ARCHITECTURE.md`).

## Act 3 · Trust (the two designed behaviors)

### Honesty — decline instead of inventing

> What was the weather like on Sunday?

```text
-- CANNOT_ANSWER: no weather data in schema
```

The UI shows the sentinel, not a table. **Insight:** this is a prompt rule
*and* a code path (`is_cannot_answer()` short-circuits before execution), so
a model that "explains anyway" still can't smuggle a hallucinated query past
it. Declining is tested behavior, not a failure mode.

### Guardrail — writes never execute

At `http://localhost:8000/docs → POST /query`:

```json
{ "sql": "DROP TABLE tips", "read_only": true }
```

```text
400: Read-only mode: DROP not allowed
```

**Insight:** defense in depth — the prompt forbids writes (stage 2) *and* the
regex in `db.py` rejects them (stage 5). Prompts are suggestions; code is the
boundary. Try INSERT/UPDATE/DELETE/ALTER/CREATE — all stop at the same wall.

## Takeaways (what to say on the call)

1. **Audited, not black-box** — every answer ships its SQL, attempts, model,
   latency, and tokens. Compare approaches instead of vibing.
2. **Errors are fuel** — failed SQL plus the database's own message goes back
   to the model (up to 3 attempts, all logged in the attempt timeline).
3. **Constraints beat cleverness** — dialect, no-write, LIMIT, and the
   CANNOT_ANSWER hatch shrink the output space before generation.
4. **Parse, don't trust** — `extract_sql()` strips fences/explanations with
   unit-tested code, so chatty models still produce runnable SQL.
5. **One env var swaps brains** — LiteLLM routes `DATAPILOT_MODEL` (demo:
   `xai/grok-3-mini`; also OpenAI/Anthropic/Ollama). The pipeline never changes.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Red "backend offline" pill | `make dev` (port 8000) |
| `/ask` 502 "Agent failed" | Missing/dead LLM key — check `backend/.env` |
| `Free tier limit / no credits` from a provider | Switch `DATAPILOT_MODEL` to a funded key |
| Port 8000 busy | `lsof -ti :8000 \| xargs kill -9`, then `make dev` |
| Port 3000 busy | `PORT=3001 npm run dev` (CORS already allows :3001) |
