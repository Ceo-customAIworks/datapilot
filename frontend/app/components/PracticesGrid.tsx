const PRACTICES = [
  {
    title: "12-factor config",
    where: "backend/.env.example + .gitignore",
    why: "Secrets come from the environment, an example file is committed, and the real .env is gitignored. This repo has never contained a live key.",
    example: "backend/.env.example:\nDATAPILOT_MODEL=gpt-4o-mini\nOPENAI_API_KEY=sk-...   # placeholder — real key lives only in backend/.env (gitignored)",
  },
  {
    title: "Defense in depth",
    where: "nl2sql.py (prompt) + db.py (_FORBIDDEN)",
    why: "The prompt forbids writes and read-only SQL uses an allowlist in code. Quoted values are masked before keyword scanning, so prompts and regexes are not security boundaries.",
    example: 'db.py excerpt:\n_READ_ONLY_START = re.compile(r"^(SELECT|WITH|VALUES|TABLE|SHOW|...)\\b", re.IGNORECASE)',
  },
  {
    title: "Typed API contracts",
    where: "main.py (FastAPI + Pydantic)",
    why: "Request/response shapes are validated at the edge and interactive docs fall out for free at /docs. Try the guardrail there yourself.",
    example: "main.py excerpt:\nclass AskRequest(BaseModel):\n    question: str\n    model: str | None = None",
  },
  {
    title: "Pure, tested helpers",
    where: "backend/tests/ — 58 tests",
    why: "SQL extraction, table-name sanitizing, and the read-only guard are pure functions with fixtures — fast, deterministic, CI-gated on every push.",
    example: 'test_extract_sql.py excerpt:\nassert extract_sql("```sql\\nSELECT 1\\n```") == "SELECT 1"',
  },
  {
    title: "Honest failure modes",
    where: "agent.py (CANNOT_ANSWER sentinel)",
    why: "Unanswerable questions return a sentinel instead of a hallucinated query. Declining is a designed behavior — verified live against this system.",
    example: "Real answer to “What was the weather like?”:\n-- CANNOT_ANSWER: no weather data in schema",
  },
  {
    title: "Structured observability",
    where: "agent.py + main.py (logging)",
    why: "Failures log the SQL alongside the error, and every attempt returns model, latency, and tokens — comparison beats vibes.",
    example: 'agent.py excerpt:\nlog.warning("SQL failed (attempt %d): %s | SQL: %s", attempt, err, sql)',
  },
  {
    title: "Sanitized identifiers",
    where: "main.py::_table_name_from_filename",
    why: "Uploaded filenames become safe table names. User input never reaches SQL unescaped — “tips.csv” can only ever become the table tips.",
    example: 'main.py excerpt:\n_TABLE_RE = re.compile(r"^[a-zA-Z_][a-zA-Z0-9_]*$")',
  },
  {
    title: "Boring automation",
    where: "Makefile + CI + scripts/",
    why: "install / dev / test / lint / smoke are one command each, CI runs lint + tests on every push, and reusable setup scripts live outside the repo.",
    example: "Makefile excerpt:\ntest:\n\tcd backend && .venv/bin/pytest -v",
  },
];

/** Textbook habits, each traced to the file that proves it — with real code. */
export default function PracticesGrid() {
  return (
    <div style={grid}>
      {PRACTICES.map((p, i) => (
        <div key={p.title} className="fade-up lift" style={{ ...card, animationDelay: `${i * 60}ms` }}>
          <div style={title}>{p.title}</div>
          <div style={{ margin: "6px 0" }}>
            <code style={file}>{p.where}</code>
          </div>
          <p style={why}>{p.why}</p>
          <pre style={ex}>{p.example}</pre>
        </div>
      ))}
    </div>
  );
}

const grid: React.CSSProperties = { display: "flex", gap: 12, flexWrap: "wrap", marginTop: 12 };

const card: React.CSSProperties = {
  flex: "1 1 280px",
  background: "var(--panel-2)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  padding: 16,
};

const title: React.CSSProperties = { fontWeight: 800, fontSize: 15 };

const file: React.CSSProperties = {
  background: "#0b0f1a",
  border: "1px solid var(--border)",
  borderRadius: 6,
  padding: "2px 8px",
  fontSize: 12,
  color: "#a9c2f5",
};

const why: React.CSSProperties = { color: "var(--muted)", fontSize: 14, lineHeight: 1.55, margin: "8px 0 0" };

const ex: React.CSSProperties = {
  background: "#0b0f1a",
  padding: 10,
  borderRadius: 8,
  overflowX: "auto",
  fontSize: 12,
  border: "1px solid var(--border)",
  borderTop: "2px solid var(--accent)",
  lineHeight: 1.6,
  margin: "10px 0 0",
  whiteSpace: "pre-wrap",
};
