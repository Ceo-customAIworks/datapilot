# <img src="docs/icon.svg" width="32" height="32" alt="DataPilot mark" /> DataPilot

**Plain English → audited SQL for any CSV — for anyone who has data and
questions but doesn't write SQL.** Upload a spreadsheet, ask like a human,
get back the exact SQL, the result table, and every step the agent took.
Never a black-box answer.

**Why it's worth 60 seconds:** most text-to-SQL is one-shot and hallucinates
columns. DataPilot feeds the database's *own error back* to the model and
retries (max 3 attempts, all logged), declines unanswerable questions instead
of inventing queries, and blocks writes in code — not just in the prompt.

🎬 [Watch the 60-second tour](docs/demo.mp4) · 🚀 [Run it yourself](#start-it-pick-one)
in three commands · 📖 [How it works](#how-it-works-the-method)

[![CI](https://github.com/Ceo-customAIworks/datapilot/actions/workflows/ci.yml/badge.svg)](https://github.com/Ceo-customAIworks/datapilot/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/python-3.11+-blue.svg)
![Next.js](https://img.shields.io/badge/frontend-Next.js_14-black.svg)
![License](https://img.shields.io/badge/license-MIT-green.svg)

> **Reviewers:** open the [60-second demo](DEMO.md) — upload
> `demo-data/tips.csv`, click an example question, and watch SQL stream back
> with its result. No API key needed to explore the UI and the read-only
> `/query` API (an LLM key is only needed for `/ask`).

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/Ceo-customAIworks/datapilot)

## Start it (pick one)

| | Command | Where you end up |
|---|---|---|
| Easiest — Docker | `docker compose up --build` | UI at http://localhost:3000, API at http://localhost:8000 |
| Zero install — Codespaces | Click the badge above, wait for auto-setup, open the forwarded **3000** port | Same UI, running in your browser tab |
| Local dev | `make install && make dev`, plus `cd frontend && npm install && npm run dev` | Same, with hot-reload on your machine |

In Codespaces the browser reaches the API through port forwarding, so start
Docker there with the forwarded URLs (one line — see the comment at the top of
[`docker-compose.yml`](docker-compose.yml)). The devcontainer already handles
this automatically for the non-Docker path.

## Features

- **Plain-English to SQL** — schema-aware generation over any uploaded CSV (DuckDB).
- **Self-correcting agent loop** — up to 3 attempts: failed SQL plus the database
  error is fed back to the model for a repair (`backend/app/agent.py`).
- **Honest answers** — unanswerable questions return a `-- CANNOT_ANSWER: …`
  sentinel instead of a hallucinated query.
- **Every answer is auditable** — the exact SQL, attempts, model, latency, and
  token counts come back with each response.
- **Read-only by construction** — DDL/DML is rejected by a guard *and* forbidden
  by the system prompt (defense in depth).
- **Demo-ready UI** — animated pipeline visualizer, auto-rendered charts,
  one-click example questions, copy-SQL, attempt timelines, plus guided
  **How it works** and **Best practices** tabs that explain the method.

## How it works (the method)

Textbook NL-to-SQL pipeline, each step isolated and testable — see the full flow in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md):

```mermaid
stateDiagram-v2
    [*] --> BuildSchema: Question arrives
    BuildSchema --> GenerateSQL: system prompt + schema
    GenerateSQL --> ExtractSQL: strip markdown fences
    
    state ExtractSQL <<choice>>
    ExtractSQL --> EmptySQL: empty output
    ExtractSQL --> CannotAnswer: -- CANNOT_ANSWER
    ExtractSQL --> RunSQL: valid SQL
    
    EmptySQL --> GenerateSQL: retry (attempt < 3)
    CannotAnswer --> [*]: honest decline, no SQL run
    
    RunSQL --> Success: query runs clean
    RunSQL --> RepairSQL: database error
    
    state RepairSQL <<choice>>
    RepairSQL --> GenerateSQL: feed error + SQL + schema back
    RepairSQL --> [*]: max 3 attempts reached → return failure
    
    Success --> [*]: return SQL + rows + attempts + metrics
    
    note right of GenerateSQL: LiteLLM routes to<br/>any model via DATAPILOT_MODEL
    note right of RunSQL: Thread-safe, comment-stripped guard
```

**Stage-by-stage:**

1. **Schema retrieval** — `build_schema_context()` dumps every table's columns,
   types, row counts, and 3 sample rows into the prompt. Sample rows matter:
   models make far fewer type errors (dates, enums, currency) when they see real
   values (~200 tokens/table).
2. **Constrained generation** — a strict system prompt (DuckDB dialect, no DDL/DML,
   `LIMIT 1000`, explicit aliases) routed through LiteLLM, so one env var swaps
   providers (OpenAI, Anthropic, Ollama).
3. **SQL extraction** — `extract_sql()` strips markdown fences and trailing
   semicolons; models that "explain anyway" still produce runnable SQL.
4. **Guarded execution** — `Database.query(read_only=True)` rejects
   INSERT/UPDATE/DELETE/DROP/… via regex before anything runs.
5. **Self-correction loop** — on failure, a repair prompt containing the question,
   the failed SQL, the error, and the schema is retried (max 3 attempts). Every
   attempt is logged and returned.
6. **Metrics** — model name, prompt/completion tokens, and latency are recorded
   per attempt, so approaches can be compared instead of vibes-checked.

Security: `POST /query` is read-only by default; writes require an explicit opt-in.
The guard strips comments before checking, so `-- c\nDROP TABLE t` and
`SELECT 1; DROP TABLE t` cannot bypass it. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
for the full guard diagram and security notes.

## Case study in brief

**Problem:** ad-hoc CSV questions can't be hardcoded — every new column,
table, and phrasing needs a new template, so non-technical teams wait on
tickets. **Constraints:** solo build, demo must run on a laptop, answers
must be auditable. **Key decision:** a hybrid pipeline — the model does
only the fuzzy step (language → SQL) while deterministic code parses,
guards, executes, repairs, and audits (five verifiable stages, one fuzzy
one). Given up: full schema in the prompt, so ~10+ wide tables will need
retrieval (roadmap, stated openly). **Result:** 244 bills grouped, 46
large parties, top-5 bills, zero-config JOIN at Engineering 96750.0,
honest declines, blocked writes — 72 tests, CI-gated, live numbers in
[`docs/TALKTRACK.md`](docs/TALKTRACK.md).

## Engineering best practices on display

| Practice | Where |
|---|---|
| 12-factor config — all secrets/cli via env, example file committed, real `.env` gitignored | `backend/.env.example`, `.gitignore` |
| Defense in depth — prompt forbids writes *and* code allowlists read-only SQL | `app/nl2sql.py` (prompt), `app/db.py` (`_READ_ONLY_START`) |
| Typed API contracts with auto docs | `app/main.py` (FastAPI + Pydantic, `/docs`) |
| Pure, unit-tested helpers (SQL extraction, table guards) | `backend/tests/` (72 tests, fixtures in `tests/fixtures/`) |
| Structured logging of failures with SQL attached | `app/agent.py`, `app/main.py` |
| CI on every push/PR: lint (`ruff`) + tests (`pytest`) | `.github/workflows/ci.yml` |
| Single-command workflows (`install`, `dev`, `test`, `lint`, `smoke`) | `Makefile`, `scripts/smoke.sh` |
| Sanitized identifiers — filenames become safe table names | `app/main.py::_table_name_from_filename` |

## Quick start

```bash
git clone https://github.com/Ceo-customAIworks/datapilot.git
cd datapilot
make install          # creates backend/.venv, installs deps
cp backend/.env.example backend/.env
$EDITOR backend/.env  # add OPENAI_API_KEY (or ANTHROPIC_API_KEY, or point at Ollama)
make dev              # FastAPI on :8000 → try http://localhost:8000/docs
```

Frontend (second terminal):

```bash
cd frontend && npm install && npm run dev   # UI on :3000
```

Then follow the **[60-second demo](DEMO.md)**.

## API

| Method | Endpoint | What it does |
|---|---|---|
| `GET` | `/health`, `/version` | Liveness + version |
| `GET` | `/tables`, `/tables/{name}` | List tables / schema + sample rows |
| `POST` | `/upload` | Upload CSV → creates a sanitized table |
| `POST` | `/query` | Run SQL directly (`{"sql": …}`) |
| `POST` | `/ask` | **The agent**: `{"question": …}` → SQL + result + attempts |

Full interactive docs at `http://localhost:8000/docs` when the backend runs.

## Project structure

```
datapilot/
├── backend/
│   ├── app/
│   │   ├── main.py      # FastAPI routes: upload / query / ask / tables
│   │   ├── agent.py     # self-correcting ask loop (max 3 attempts)
│   │   ├── nl2sql.py    # schema context, system prompt, SQL extraction
│   │   ├── llm.py       # LiteLLM wrapper + metrics (model-agnostic)
│   │   └── db.py        # DuckDB layer + read-only guard
│   ├── tests/           # pytest: db layer + SQL extraction (72 tests)
│   └── requirements*.txt
├── frontend/            # Next.js 14 demo UI (upload → ask → SQL + table)
├── demo-data/tips.csv   # 244-row demo dataset (works offline for upload/query)
├── docs/ARCHITECTURE.md # design decisions, trade-offs, known limitations
├── DEMO.md              # 60-second killer demo script
└── scripts/smoke.sh     # end-to-end smoke test against a live server
```

## Tech stack

Backend: **Python 3.11+ · FastAPI · DuckDB · LiteLLM · Pydantic** — Frontend:
**Next.js 14 · React 18 · TypeScript** — Quality: **pytest · ruff · GitHub Actions**.

## Roadmap

- [x] CSV upload + schema inspection
- [x] NL → SQL with self-correction loop
- [x] Demo UI with examples + audit trail
- [ ] Postgres connector (DuckDB already speaks the Postgres wire protocol)
- [ ] Schema retrieval for large schemas (>10 tables won't fit the prompt)
- [ ] Subprocess sandbox (timeout + memory cap) replacing the regex guard
- [ ] Eval harness comparing retrieval / self-correction / fine-tuned models

## License

MIT — see [LICENSE](LICENSE).
