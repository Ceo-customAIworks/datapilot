import type { AskResponse } from "./types";

const STAGES = [
  {
    n: 1,
    title: "Schema retrieval",
    file: "backend/app/nl2sql.py → build_schema_context()",
    desc: "Every table's columns, types, row counts, and 3 real sample rows are dumped into the prompt. Sample rows cut type errors (dates, enums, currency) for ~200 tokens per table.",
  },
  {
    n: 2,
    title: "Constrained generation",
    file: "backend/app/nl2sql.py → SYSTEM_PROMPT",
    desc: "A strict system prompt pins the DuckDB dialect, bans DDL/DML, demands LIMIT 1000 and explicit aliases. LiteLLM routes it to any provider via one env var.",
  },
  {
    n: 3,
    title: "SQL extraction",
    file: "backend/app/nl2sql.py → extract_sql()",
    desc: "Markdown fences stripped, trailing semicolons trimmed — so models that “explain anyway” still yield runnable SQL. Pure function, unit-tested.",
  },
  {
    n: 4,
    title: "Guarded execution",
    file: "backend/app/db.py → Database.query(read_only=True)",
    desc: "A regex rejects INSERT / UPDATE / DELETE / DROP / … before anything runs. The prompt forbids writes and the code rejects them anyway — defense in depth.",
  },
  {
    n: 5,
    title: "Self-correction loop",
    file: "backend/app/agent.py → ask_with_agent()",
    desc: "On failure the question, failed SQL, database error, and schema go back into a repair prompt — up to 3 attempts. Every attempt is logged and returned.",
  },
  {
    n: 6,
    title: "Auditable answer",
    file: "backend/app/main.py → POST /ask",
    desc: "SQL, result rows, attempts, model, latency, and token counts come back as one JSON payload. Nothing is a black box — this UI renders all of it.",
  },
];

type Props = { lastRun?: AskResponse | null };

/** The six pipeline stages, each traced to its owning file — with live highlighting. */
export default function PipelineStages({ lastRun }: Props) {
  return (
    <div style={{ display: "flex", flexDirection: "column", marginTop: 8 }}>
      {STAGES.map((s, i) => {
        const touched =
          !!lastRun?.attempts && (s.n <= 4 || (s.n === 5 && (lastRun.final_attempt ?? 1) > 1) || s.n === 6);
        return (
          <div key={s.n} className="fade-up" style={{ animationDelay: `${i * 70}ms` }}>
            <div className="lift" style={{ ...card, borderColor: touched ? "#3f5da8" : "var(--border)" }}>
              <div style={num}>{s.n}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>
                  {s.title}
                  {touched && <span style={badge}> · ran in your last question</span>}
                </div>
                <div style={{ marginTop: 4 }}>
                  <code style={file}>{s.file}</code>
                </div>
                <p style={desc}>{s.desc}</p>
              </div>
            </div>
            {i < STAGES.length - 1 && <div style={connector}>↓</div>}
          </div>
        );
      })}
    </div>
  );
}

const card: React.CSSProperties = {
  display: "flex",
  gap: 14,
  padding: 16,
  background: "var(--panel-2)",
  border: "1px solid var(--border)",
  borderRadius: 12,
};

const num: React.CSSProperties = {
  minWidth: 34,
  height: 34,
  borderRadius: "50%",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontWeight: 800,
  background: "linear-gradient(135deg, var(--accent), var(--accent-2))",
  color: "#fff",
  fontSize: 15,
};

const connector: React.CSSProperties = { textAlign: "center", color: "#3b4a6e", fontSize: 18, lineHeight: 1.4 };

const badge: React.CSSProperties = { fontSize: 12, color: "var(--green)", fontWeight: 600 };

const file: React.CSSProperties = {
  background: "#0b0f1a",
  border: "1px solid var(--border)",
  borderRadius: 6,
  padding: "2px 8px",
  fontSize: 12,
  color: "#a9c2f5",
};

const desc: React.CSSProperties = { color: "var(--muted)", fontSize: 14, lineHeight: 1.55, margin: "8px 0 0" };
