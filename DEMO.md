# DataPilot — demo script (60 seconds + full scenario)

For recruiters, hiring managers, and anyone evaluating this project. Total time:
about a minute once the servers are up — 5 minutes for the full three-act story.

Full version with diagrams, verified SQL/results, and talking-point insights:
[`docs/WALKTHROUGH.md`](docs/WALKTHROUGH.md). One-command full run (needs a
live backend): `./scripts/demo_scenario.sh`.

## The wiz-bang: 1-click walkthrough (recommended)

1. Open the UI and click **Start the walkthrough →** (or open `?tour=auto` to auto-arm it).
2. Follow the locked path — one screen, fixed order, no skipping. Each step explains
   itself and plays its proof, then **Next** unlocks and blinks. Back goes one step, Esc exits:
   1 load 244 bills → 2 money question with animated bar chart → 3 filtered count (46) →
   4 top-5 bills → 5 HR JOIN (Engineering 96750.0) → 6 honesty sentinel →
   7 guardrail block. Each step shows its live SQL, chart or table, attempts, and latency inline.
3. Every card tells you why to care plus the best practice it proves, with the file that owns it.
4. Finish with **See the source code →** — it opens the repo behind the demo.

One main point, one golden path, payoff in under 3 minutes — then hand over the
keyboard. The manual script below is the same path, step by step.

## 0 · Start (30s, one time)

```bash
# terminal 1 — backend
make install && make dev        # FastAPI on http://localhost:8000

# terminal 2 — frontend
cd frontend && npm install && npm run dev   # UI on http://localhost:3000
```

Shortcuts: `docker compose up --build` starts both at once (same URLs).
In GitHub Codespaces, open the repo as a codespace — setup and both servers
start automatically; open the forwarded **3000** port for the UI.

Open **http://localhost:3000**. The green "backend live" pill confirms the API
is up. No key needed: the tour runs keyless on the built-in demo (freeform
questions outside the tour need a model key — paste one into the UI's
"Model key (optional)" box, or set it in `backend/.env`; see
`backend/.env.example`).

## 1 · Upload (10s)

1. Click **Choose File** → pick `demo-data/tips.csv` (244 restaurant bills, ships with the repo).
2. Click **Upload** → notice: `Loaded table "tips" (244 rows).`

Talking point: *"Filenames are sanitized into safe table names, CSVs load via
`read_csv_auto`, and the temp file is deleted immediately."*

## 2 · Ask — the killer question (20s)

Click the chip: **"Average tip per day, highest first."**

You'll get back three things — a typical answer (exact SQL varies by model):

```sql
SELECT day, AVG(tip) AS avg_tip
FROM tips
GROUP BY day
ORDER BY avg_tip DESC;
```

…rendered as a **bar chart** (Sun ≈ 3.26 on top), the full result table, and
`Attempts: 1 · Model: … · 1.4s · N tokens`. The **Pipeline** tab replays which
agent stages produced that answer.

Talking points:
- *"The SQL is shown next to the result — every answer is auditable, never a black box."*
- *"If that SQL had failed, the agent feeds the database error back to the model
  and retries — up to 3 attempts, all logged and returned."*

## 3 · Show honesty (15s)

Ask: **"What was the weather like on Sunday?"**

Expected: `-- CANNOT_ANSWER: …` — the model declines instead of hallucinating
a query against columns that don't exist.

Talking point: *"Unanswerable questions get a sentinel, not a made-up query.
That's a deliberate design decision."*

## 4 · Show the guardrail (15s, optional)

Open `http://localhost:8000/docs` → `POST /query` → try:

```json
{ "sql": "DROP TABLE tips", "read_only": true }
```

Expected: `400: Read-only mode: DROP not allowed`.

Talking point: *"Defense in depth — the prompt forbids writes, and the code
rejects them anyway. Prompts are not security boundaries."*

## Encore · the two-table JOIN (1 min, optional)

The “one more thing.” Upload `demo-data/staff.csv` and `demo-data/departments.csv`,
then ask: **“Which department has the highest average salary?”**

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

Talking point: *“Schema retrieval works across tables — it found the foreign-key
relationship from column names and sample rows, with zero configuration.”*

## Troubleshooting

| Symptom | Fix |
|---|---|
| Red "backend offline" pill | Backend isn't running: `make dev` (port 8000) |
| `/ask` returns 502 on a freeform question | No model key for questions outside the tour: paste one into the UI's "Model key (optional)" box, or add one to `backend/.env` (see `backend/.env.example`) |
| Port 8000 busy | `lsof -ti :8000 \| xargs kill -9`, then `make dev` |
| Port 3000 busy (e.g. Open WebUI) | Run the UI on another port: `PORT=3001 npm run dev` → http://localhost:3001 (backend CORS already allows :3001) |
