# DataPilot — 60-second demo script

For recruiters, hiring managers, and anyone evaluating this project. Total time:
about a minute once the servers are up.

## 0 · Start (30s, one time)

```bash
# terminal 1 — backend
make install && make dev        # FastAPI on http://localhost:8000

# terminal 2 — frontend
cd frontend && npm install && npm run dev   # UI on http://localhost:3000
```

Open **http://localhost:3000**. The green "backend live" pill confirms the API
is up. (`/ask` needs an LLM key in `backend/.env`; everything else works without one.)

## 1 · Upload (10s)

1. Click **Choose File** → pick `demo-data/tips.csv` (244 restaurant bills, ships with the repo).
2. Click **Upload** → notice: `Loaded table "tips" (244 rows).`

Talking point: *"Filenames are sanitized into safe table names, CSVs load via
`read_csv_auto`, and the temp file is deleted immediately."*

## 2 · Ask — the killer question (20s)

Click the chip: **"Which day of the week has the highest average tip?"**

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

## Troubleshooting

| Symptom | Fix |
|---|---|
| Red "backend offline" pill | Backend isn't running: `make dev` (port 8000) |
| `/ask` returns 502 "Agent failed" | No LLM key: add one to `backend/.env` (see `.env.example`) |
| Port 8000 busy | `lsof -ti :8000 \| xargs kill -9`, then `make dev` |
| Port 3000 busy (e.g. Open WebUI) | Run the UI on another port: `PORT=3001 npm run dev` → http://localhost:3001 (backend CORS already allows :3001) |
