const PRACTICES = [
  {
    title: "12-factor config",
    where: "backend/.env.example + .gitignore",
    why: "Secrets come from the environment, an example file is committed, and the real .env is gitignored. This repo has never contained a live key.",
  },
  {
    title: "Defense in depth",
    where: "nl2sql.py (prompt) + db.py (_FORBIDDEN)",
    why: "The prompt forbids writes and a regex rejects them anyway. Prompts are not security boundaries, so the boundary lives in code.",
  },
  {
    title: "Typed API contracts",
    where: "main.py (FastAPI + Pydantic)",
    why: "Request/response shapes are validated at the edge and interactive docs fall out for free at /docs.",
  },
  {
    title: "Pure, tested helpers",
    where: "backend/tests/ — 14 tests",
    why: "SQL extraction, table-name sanitizing, and the read-only guard are pure functions with fixtures — fast, deterministic, CI-gated.",
  },
  {
    title: "Honest failure modes",
    where: "agent.py (CANNOT_ANSWER sentinel)",
    why: "Unanswerable questions return -- CANNOT_ANSWER instead of a hallucinated query. Declining is a designed behavior, not an accident.",
  },
  {
    title: "Structured observability",
    where: "agent.py + main.py (logging)",
    why: "Failures log the SQL alongside the error, and every attempt returns model, latency, and tokens — comparison beats vibes.",
  },
  {
    title: "Sanitized identifiers",
    where: "main.py::_table_name_from_filename",
    why: "Uploaded filenames become [a-zA-Z_][a-zA-Z0-9_]* table names. User input never reaches SQL unescaped.",
  },
  {
    title: "Boring automation",
    where: "Makefile + CI + scripts/",
    why: "install / dev / test / lint / smoke are one command each and CI runs lint + tests on every push. Reusable setup scripts live outside the repo.",
  },
];

/** Textbook habits, each traced to the file that proves it. */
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

const why: React.CSSProperties = { color: "var(--muted)", fontSize: 14, lineHeight: 1.55, margin: 0 };
