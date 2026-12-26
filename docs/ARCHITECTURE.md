# Architecture

See `architecture.svg` for the hand-drawn diagram. The Mermaid diagrams below are the source of truth for the runtime flow, the self-correction loop, the read-only guard, and the component map. They are version-controlled as text so anyone can read, diff, and extend them.

## System overview

```mermaid
flowchart LR
    subgraph User[User / Recruiter]
        U[Upload CSV · ask question · view SQL + chart]
    end

    subgraph Frontend[Next.js 14 • :3000]
        UI[Demo tab: upload CSV + ask question]
        PT[Pipeline tab: stage-by-stage replay]
        AT[Attempts timeline: every repair]
    end

    subgraph API[FastAPI • :8000]
        H[GET /health • /version]
        U2[POST /upload → sanitized table]
        Q[POST /query → read-only default]
        A[POST /ask → agent loop]
    end

    subgraph Agent[backend/app/agent.py]
        GEN[Generate SQL]
        RUN[Execute via db.query(read_only=True)]
        REP[Self-correct on error • max 3 attempts]
    end

    subgraph NL2SQL[backend/app/nl2sql.py]
        SC[Schema context: columns + 3 sample rows]
        SP[System prompt: DuckDB + read-only rules]
        EX[extract_sql(): strip markdown fences]
        CA[CANNOT_ANSWER sentinel]
    end

    subgraph DB[(DuckDB • datapilot.duckdb)]
        T[Uploaded CSV tables]
    end

    U --> UI
    UI --> Q
    UI --> A
    A --> GEN
    GEN --> SC
    GEN --> SP
    GEN --> EX
    GEN --> CA
    RUN --> T
    REP -.->|error + failed SQL + schema| GEN
    Q -.->|defense in depth| GUARD[(Read-only guard<br/>no DDL/DML/multi-stmt)]
    
    style User fill:#0b0f1a,stroke:#7ea6f8,color:#fff
    style API fill:#161b22,stroke:#3b4a6e,color:#a9c2f5
    style DB fill:#0f1420,stroke:#1e2436,color:#c9d1e3
```

## Self-correction loop

DataPilot's differentiator vs. one-shot text-to-SQL tools: failed SQL plus the database error is fed back to the model for repair, up to 3 attempts.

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

## Design decisions

- **DuckDB over Postgres** for Part 1: zero infrastructure, single file,
  `read_csv_auto` handles CSV quirks well, and it supports Postgres wire
  protocol if we want to add Postgres later without changing the SQL layer.
- **LiteLLM over provider SDKs**: one env var swaps providers. Critical for
  Part 8 (fine-tuned local model comparison).
- **Sample rows in schema context**: LLMs make fewer type errors (dates,
  enums, currency) when they see real values. Costs ~200 tokens per table.
- **Read-only regex**: fast, obvious, blocks the common case. Part 6 replaces
  it with a real sandbox (subprocess + timeout + memory cap).

## Known limitations (fix in later parts)

| Limitation | Fix in |
|---|---|
| Full schema in prompt — breaks at ~10 tables | Part 5: retrieval |
| Self-correction on SQL failure (up to 3 attempts, see `agent.py`) | Shipped |
| No streaming — full JSON at once | Part 4: SSE + frontend |
| Regex read-only guard is not a sandbox | Part 6: subprocess |
| No evals — can't compare approaches | Part 7 |
| No fine-tuning comparison | Part 8 |

## Read-only guard — defense in depth

`POST /query` is read-only by default. Writes require an explicit `read_only: false` opt-in. The guard strips comments before checking, so `-- c\nDROP TABLE t` and `SELECT 1; DROP TABLE t` cannot smuggle a write past the regex.

```mermaid
flowchart TD
    SQL[Incoming SQL] --> Strip[Strip -- and /* */ comments]
    Strip --> Split[Split on top-level ;]
    Split --> One[Exactly one statement?]
    
    One -->|No| Block1[400: multiple statements not allowed]
    One -->|Yes| Guard[Keyword regex:<br/>INSERT/UPDATE/DELETE/DROP/<br/>ALTER/CREATE/TRUNCATE/MERGE/<br/>REPLACE/ATTACH/DETACH/COPY/<br/>EXPORT/INSTALL/LOAD]
    
    Guard -->|Match| Block2[400: Read-only mode: KEYWORD not allowed]
    Guard -->|No match| Execute[Execute original SQL<br/>against DuckDB read-only]
    
    Execute --> Result[Return JSON: columns, rows, truncated]
    
    style Block1 fill:#3d1a1a,stroke:#ef4444,color:#fff
    style Block2 fill:#3d1a1a,stroke:#ef4444,color:#fff
    style Execute fill:#12361f,stroke:#22c55e,color:#fff
```

## Component map

Each practice traces to a file — useful for code review and onboarding.

```mermaid
graph TD
    subgraph Frontend[Frontend — Next.js 14, React 18, TypeScript]
        Page[page.tsx — tour + demo + ask]
        Chart[BarChart.tsx — auto chart]
        Table[ResultTable.tsx — scrollable grid]
        Timeline[AttemptsTimeline.tsx — per-attempt status]
    end
    
    subgraph API[Backend — FastAPI + Pydantic]
        Upload[POST /upload]
        Query[POST /query — read_only=True default]
        Ask[POST /ask — agent loop]
        Tables[GET /tables — schema inspection]
    end
    
    subgraph Core[backend/app/]
        Agent[agent.py — self-correction loop]
        NL2SQL[nl2sql.py — schema + prompt + extraction]
        DB[db.py — DuckDB layer + guard + lock]
        LLM[llm.py — LiteLLM wrapper + metrics]
    end
    
    Frontend -.->|fetch /ask| API
    API --> Core
    
    style Frontend fill:#0b0f1a,stroke:#7ea6f8
    style API fill:#161b22,stroke:#3b4a6e
    style Core fill:#0f1420,stroke:#1e2436
```

## Security notes

- `POST /query` defaults to `read_only: true`. Opt-in writes via `read_only: false`.
- Table names from uploads are sanitized to `[a-zA-Z_][a-zA-Z0-9_]*` and double-quoted at execution time, so reserved-word filenames (e.g. `order.csv`) work safely.
- NaN/Infinity/Decimal/date values are normalized to JSON-safe types before serialization, so results never 500 the API.
