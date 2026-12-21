# Architecture

See `architecture.svg` for the diagram. This doc explains the *why*.

## Flow

1. **User** uploads a CSV (or, later, connects Postgres).
2. **`/upload`** writes the file to a temp path, calls `duckdb.read_csv_auto`,
   creates a table, then deletes the temp file. Table names are sanitized
   to `[a-zA-Z_][a-zA-Z0-9_]*`.
3. **User** asks a natural-language question.
4. **`/ask`** calls `nl2sql.generate_sql`:
   - `build_schema_context` dumps every table's columns, types, row count,
     and 3 sample rows into a prompt.
   - `LiteLLM` routes to whatever provider is configured via `DATAPILOT_MODEL`.
   - `extract_sql` strips markdown fences and trailing semicolons.
   - `is_cannot_answer` detects the `-- CANNOT_ANSWER: ...` sentinel.
5. The SQL runs through **`db.query(read_only=True)`** which rejects DDL/DML
   via regex. This is defense in depth — the system prompt also forbids it,
   but prompts are not security boundaries.
6. Result rows, the SQL, and token/latency metrics come back as JSON.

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
| No self-correction when SQL fails | Part 3: agent loop |
| No streaming — full JSON at once | Part 4: SSE + frontend |
| Regex read-only guard is not a sandbox | Part 6: subprocess |
| No evals — can't compare approaches | Part 7 |
| No fine-tuning comparison | Part 8 |
