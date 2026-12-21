"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const EXAMPLE_QUESTIONS = [
  "Average tip per day, highest first.",
  "How many parties of 4 or more people are there?",
  "Show the 5 highest total bills with day and time.",
];

type Attempt = {
  sql?: string;
  model?: string;
  prompt_tokens?: number;
  completion_tokens?: number;
  latency_ms?: number;
  raw?: string;
  status?: string;
  error?: string;
};

type AskResponse = {
  question?: string;
  sql?: string | null;
  result?: { columns: string[]; rows: unknown[][]; truncated?: boolean } | null;
  error?: string | null;
  attempts?: Attempt[];
  final_attempt?: number;
  generation?: {
    model?: string;
    latency_ms?: number;
    prompt_tokens?: number;
    completion_tokens?: number;
  };
};

type Tab = "demo" | "pipeline" | "practices";

/* ---------------- static explainers ---------------- */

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
    desc: "SQL, result rows, attempts, model, latency, and token counts come back as one JSON payload. Nothing is a black box — the UI below renders all of it.",
  },
];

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

/* ---------------- helpers ---------------- */

function fmtCell(v: unknown): string {
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : v.toFixed(2);
  return String(v);
}

function isChartable(r: AskResponse["result"]): boolean {
  if (!r || r.columns.length !== 2 || r.rows.length === 0 || r.rows.length > 20) return false;
  return r.rows.every((row) => typeof row[1] === "number");
}

/* ---------------- small components ---------------- */

function BarChart({ columns, rows }: { columns: string[]; rows: unknown[][] }) {
  const values = rows.map((r) => Number(r[1]));
  const max = Math.max(...values, 0) || 1;
  return (
    <div style={{ marginTop: 8 }}>
      <p style={hint}>
        Auto-chart · {columns[1]} by {columns[0]}
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {rows.map((row, i) => (
          <div key={i} className="fade-up" style={{ animationDelay: `${i * 60}ms` }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              <span style={{ color: "var(--muted)" }}>{fmtCell(row[0])}</span>
              <strong>{fmtCell(row[1])}</strong>
            </div>
            <div
              style={{
                height: 10,
                borderRadius: 999,
                background: "#0f1420",
                border: "1px solid var(--border)",
                overflow: "hidden",
                marginTop: 4,
              }}
            >
              <div
                className="bar-fill"
                style={{
                  height: "100%",
                  width: `${(Number(row[1]) / max) * 100}%`,
                  borderRadius: 999,
                  background: "linear-gradient(90deg, var(--accent), var(--accent-2))",
                  animationDelay: `${i * 60}ms`,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AttemptsTimeline({ attempts, finalAttempt }: { attempts: Attempt[]; finalAttempt?: number }) {
  const colorFor = (s?: string) =>
    s === "ok" ? "var(--green)" : s === "error" ? "var(--red)" : s === "cannot_answer" ? "var(--amber)" : "var(--muted)";
  return (
    <div style={{ marginTop: 16 }}>
      <p style={hint}>Agent attempts ({finalAttempt ?? attempts.length} total)</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {attempts.map((a, i) => (
          <div
            key={i}
            className="fade-up lift"
            style={{ ...attemptRow, animationDelay: `${i * 80}ms` }}
          >
            <span style={{ ...attemptDot, background: colorFor(a.status) }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 700 }}>
                Attempt {i + 1} · {a.status ?? "done"}
                {a.model && <span style={{ color: "var(--muted)", fontWeight: 400 }}> · {a.model}</span>}
                {a.latency_ms != null && (
                  <span style={{ color: "var(--muted)", fontWeight: 400 }}> · {(a.latency_ms / 1000).toFixed(1)}s</span>
                )}
              </div>
              {a.status === "error" && a.error && (
                <div style={{ fontSize: 12, color: "var(--red)", marginTop: 4 }}>
                  <code>{a.error}</code>
                </div>
              )}
              {a.sql && (
                <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
                  <code>{a.sql.length > 110 ? a.sql.slice(0, 110) + "…" : a.sql}</code>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- page ---------------- */

export default function Home() {
  const [tab, setTab] = useState<Tab>("demo");
  const [backendOk, setBackendOk] = useState<boolean | null>(null);
  const [question, setQuestion] = useState(EXAMPLE_QUESTIONS[0]);
  const [result, setResult] = useState<AskResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [tables, setTables] = useState<string[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const refreshTables = useCallback(async () => {
    try {
      const r = await fetch(`${API}/tables`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      setTables(j.tables || []);
      setBackendOk(true);
    } catch {
      setBackendOk(false);
    }
  }, []);

  useEffect(() => {
    refreshTables();
  }, [refreshTables]);

  async function upload() {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    setUploading(true);
    setNotice(null);
    try {
      const r = await fetch(`${API}/upload`, { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.detail || "Upload failed");
      await refreshTables();
      setNotice(`Loaded table "${j.table}" (${j.row_count} rows).`);
    } catch (e: unknown) {
      setNotice(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function ask(q?: string) {
    const text = (q ?? question).trim();
    if (!text) return;
    setLoading(true);
    setResult(null);
    try {
      const r = await fetch(`${API}/ask`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: text }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.detail || "Ask failed");
      setResult(j);
    } catch (e: unknown) {
      setResult({ error: e instanceof Error ? e.message : "Ask failed" });
    } finally {
      setLoading(false);
    }
  }

  async function copySql() {
    if (!result?.sql) return;
    try {
      await navigator.clipboard.writeText(result.sql);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  const rows = useMemo(() => result?.result?.rows ?? [], [result]);
  const shownRows = rows.slice(0, 50);
  const chartable = isChartable(result?.result);

  return (
    <main style={page}>
      {/* ---------- hero ---------- */}
      <header style={{ position: "relative", marginBottom: 26, overflow: "visible" }}>
        <div className="orb" style={{ width: 300, height: 300, left: -90, top: -110, background: "#5b8cff" }} />
        <div className="orb" style={{ width: 260, height: 260, right: -60, top: -90, background: "#9d7bff", animationDelay: "2s" }} />
        <div className="fade-up" style={{ position: "relative" }}>
          <div style={statusRow}>
            <span style={logo}>
              Data<span style={gradientText}>Pilot</span>
            </span>
            <span
              style={{
                ...pill,
                background: backendOk === true ? "#12361f" : backendOk === false ? "#3d1a1a" : "#222633",
                color: backendOk === true ? "var(--green)" : backendOk === false ? "var(--red)" : "var(--muted)",
              }}
            >
              <span className="live-dot" />
              {backendOk === true
                ? "backend live"
                : backendOk === false
                  ? "backend offline — run `make dev`"
                  : "checking backend…"}
            </span>
          </div>
          <p style={subtitle}>
            Ask your CSVs anything. A self-correcting agent writes the SQL, runs it, fixes
            its own mistakes — and shows you every step.
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
            <button onClick={() => setTab("demo")} style={btnPrimary}>Run the 60-sec demo</button>
            <button onClick={() => setTab("pipeline")} style={btnGhostLarge}>See how it works</button>
            <a style={{ ...btnGhostLarge, textDecoration: "none" }} href={`${API}/docs`} target="_blank" rel="noreferrer">
              API docs
            </a>
          </div>
        </div>
      </header>

      {/* ---------- stats ---------- */}
      <div className="fade-up" style={{ ...statsGrid, animationDelay: "90ms" }}>
        {[
          { k: "Tables loaded", v: backendOk ? String(tables.length) : "—" },
          { k: "Tests passing", v: "14 / 14" },
          { k: "Self-repair", v: "≤ 3 attempts" },
          { k: "Write guard", v: "read-only" },
        ].map((s) => (
          <div key={s.k} className="lift" style={statCard}>
            <div style={statValue}>{s.v}</div>
            <div style={statLabel}>{s.k}</div>
          </div>
        ))}
      </div>

      {/* ---------- tabs ---------- */}
      <nav style={tabBar}>
        {(
          [
            ["demo", "1 · Demo"],
            ["pipeline", "2 · Pipeline"],
            ["practices", "3 · Best practices"],
          ] as [Tab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            style={tab === id ? tabActive : tabBtn}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === "demo" && (
        <div key="demo">
          <section className="fade-up lift" style={card}>
            <h2 style={h2}>Upload a CSV</h2>
            <p style={hint}>
              New here? Use <code>demo-data/tips.csv</code> (244 restaurant bills) — it pairs
              with the example questions.
            </p>
            <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <input
                type="file"
                accept=".csv"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
              <button onClick={upload} disabled={!file || uploading} style={btnPrimarySm}>
                {uploading ? "Uploading…" : "Upload"}
              </button>
            </div>
            <div style={{ marginTop: 12, ...hint }}>
              Tables: {tables.length ? tables.join(", ") : "(none — upload a CSV)"}
              <button onClick={refreshTables} style={{ ...btnGhost, marginLeft: 12 }}>
                Refresh
              </button>
            </div>
            {notice && <p style={noticeStyle}>{notice}</p>}
          </section>

          <section className="fade-up lift" style={{ ...card, animationDelay: "80ms" }}>
            <h2 style={h2}>Ask a question</h2>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
              {EXAMPLE_QUESTIONS.map((q) => (
                <button
                  key={q}
                  onClick={() => {
                    setQuestion(q);
                    ask(q);
                  }}
                  disabled={loading}
                  className="chip-btn"
                  style={chip}
                  title="Click to run this example"
                >
                  {q}
                </button>
              ))}
            </div>
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              rows={3}
              style={textarea}
            />
            <button onClick={() => ask()} disabled={loading || !question.trim()} style={{ ...btnPrimarySm, marginTop: 12 }}>
              {loading ? "Thinking…" : "Ask"}
            </button>
          </section>

          {loading && (
            <section className="fade-up" style={card}>
              <h2 style={h2}>Result</h2>
              <div className="loading-shimmer" style={skeleton} />
              <div className="loading-shimmer" style={{ ...skeleton, width: "70%" }} />
              <div className="loading-shimmer" style={{ ...skeleton, width: "45%" }} />
            </section>
          )}

          {result && !loading && (
            <section className="fade-up" style={card}>
              <h2 style={h2}>Result</h2>
              {result.error && <p style={errorStyle}>{result.error}</p>}
              {result.sql && (
                <>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span style={hint}>Generated SQL — audit everything</span>
                    <button onClick={copySql} style={btnGhost}>
                      {copied ? "Copied!" : "Copy SQL"}
                    </button>
                  </div>
                  <pre style={pre}>{result.sql}</pre>
                </>
              )}
              {result.result && chartable && (
                <BarChart columns={result.result.columns} rows={rows} />
              )}
              {result.result && (
                <div style={{ overflowX: "auto", marginTop: 12 }}>
                  <p style={hint}>
                    {rows.length} row{rows.length === 1 ? "" : "s"}
                    {rows.length > shownRows.length && ` (showing first ${shownRows.length})`}
                    {result.result.truncated && " · truncated at server limit"}
                  </p>
                  <table style={{ borderCollapse: "collapse", width: "100%" }}>
                    <thead>
                      <tr>
                        {result.result.columns.map((c: string) => (
                          <th key={c} style={th}>{c}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {shownRows.map((row, i: number) => (
                        <tr key={i}>
                          {row.map((cell, j: number) => (
                            <td key={j} style={td}>{fmtCell(cell)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {(result.attempts || result.generation) && (
                <p style={meta}>
                  Attempts: {result.final_attempt ?? result.attempts?.length ?? 1}
                  {result.generation?.model && ` · Model: ${result.generation.model}`}
                  {result.generation?.latency_ms != null &&
                    ` · ${(result.generation.latency_ms / 1000).toFixed(1)}s`}
                  {result.generation?.prompt_tokens != null &&
                    ` · ${result.generation.prompt_tokens + (result.generation.completion_tokens ?? 0)} tokens`}
                </p>
              )}
              {result.attempts && result.attempts.length > 0 && (
                <AttemptsTimeline attempts={result.attempts} finalAttempt={result.final_attempt} />
              )}
            </section>
          )}
        </div>
      )}

      {tab === "pipeline" && (
        <div key="pipeline">
          <section className="fade-up" style={card}>
            <h2 style={h2}>The pipeline — six stages, one auditable answer</h2>
            <p style={hint}>
              Every question travels the same path. Each stage is a small, named unit you can
              read, test, and swap — the file that owns it is on every card.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 0, marginTop: 8 }}>
              {STAGES.map((s, i) => {
                const touched =
                  !!result?.attempts && (s.n <= 4 || (s.n === 5 && (result.final_attempt ?? 1) > 1) || s.n === 6);
                return (
                  <div key={s.n} className="fade-up" style={{ animationDelay: `${i * 70}ms` }}>
                    <div className="lift" style={{ ...stageCard, borderColor: touched ? "#3f5da8" : "var(--border)" }}>
                      <div style={stageNum}>{s.n}</div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: 15 }}>
                          {s.title}
                          {touched && <span style={touchedBadge}> · ran in your last question</span>}
                        </div>
                        <div style={{ marginTop: 4 }}>
                          <code style={fileChip}>{s.file}</code>
                        </div>
                        <p style={{ ...hint, margin: "8px 0 0" }}>{s.desc}</p>
                      </div>
                    </div>
                    {i < STAGES.length - 1 && <div style={connector}>↓</div>}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="fade-up lift" style={{ ...card, animationDelay: "100ms" }}>
            <h2 style={h2}>Your last run, mapped to the pipeline</h2>
            {!result?.attempts ? (
              <p style={hint}>
                Run a question in the <strong>Demo</strong> tab — then come back here and this
                panel replays exactly which stages fired, including repairs.
              </p>
            ) : (
              <AttemptsTimeline attempts={result.attempts} finalAttempt={result.final_attempt} />
            )}
          </section>

          <section className="fade-up lift" style={{ ...card, animationDelay: "160ms" }}>
            <h2 style={h2}>Two designed behaviors worth knowing</h2>
            <div style={twoCol}>
              <div style={miniCard}>
                <strong>Honest “I can’t answer”</strong>
                <p style={hint}>
                  Ask about data that isn’t there (“What was the weather like?”) and the model
                  returns <code>-- CANNOT_ANSWER: …</code> instead of a hallucinated query.
                </p>
              </div>
              <div style={miniCard}>
                <strong>Writes never execute</strong>
                <p style={hint}>
                  Try <code>DROP TABLE tips</code> at <code>/docs → POST /query</code> with
                  read-only on: <code>400 · Read-only mode: DROP not allowed</code>.
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {tab === "practices" && (
        <div key="practices">
          <section className="fade-up" style={card}>
            <h2 style={h2}>Best practices — and where this repo proves each one</h2>
            <p style={hint}>
              Textbook habits, each traceable to a file. Recruiters: pick any card and ask to
              see the code — it’s all one click away on GitHub.
            </p>
            <div style={practiceGrid}>
              {PRACTICES.map((p, i) => (
                <div key={p.title} className="fade-up lift" style={{ ...practiceCard, animationDelay: `${i * 60}ms` }}>
                  <div style={practiceTitle}>{p.title}</div>
                  <div style={{ margin: "6px 0" }}>
                    <code style={fileChip}>{p.where}</code>
                  </div>
                  <p style={{ ...hint, margin: 0 }}>{p.why}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      <footer style={footer}>
        <span>
          API docs: <a style={link} href={`${API}/docs`} target="_blank" rel="noreferrer">{`${API}/docs`}</a>
        </span>
        <span>
          60-second demo: <code>DEMO.md</code> · method: <code>docs/ARCHITECTURE.md</code>
        </span>
      </footer>
    </main>
  );
}

/* ---------------- styles ---------------- */

const page: React.CSSProperties = {
  maxWidth: 980,
  margin: "0 auto",
  padding: "44px 20px 60px",
};

const statusRow: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 16,
  flexWrap: "wrap",
};

const logo: React.CSSProperties = { fontWeight: 800, fontSize: 44, letterSpacing: -1.5 };

const gradientText: React.CSSProperties = {
  background: "linear-gradient(90deg, #7ea6f8, #c4a7ff)",
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  color: "transparent",
};

const pill: React.CSSProperties = {
  fontSize: 13,
  padding: "5px 13px",
  borderRadius: 999,
  fontWeight: 600,
  display: "inline-flex",
  alignItems: "center",
};

const subtitle: React.CSSProperties = {
  opacity: 0.75,
  marginTop: 10,
  lineHeight: 1.6,
  fontSize: 17,
  maxWidth: 640,
};

const card: React.CSSProperties = {
  marginBottom: 22,
  padding: 22,
  background: "var(--panel)",
  borderRadius: 14,
  border: "1px solid var(--border)",
};

const h2: React.CSSProperties = { marginTop: 0, fontSize: 17, marginBottom: 8 };

const hint: React.CSSProperties = { opacity: 1, color: "var(--muted)", fontSize: 14, lineHeight: 1.55 };

const noticeStyle: React.CSSProperties = { color: "var(--green)", fontSize: 14, marginTop: 12 };

const errorStyle: React.CSSProperties = { color: "var(--red)", lineHeight: 1.5 };

const textarea: React.CSSProperties = {
  width: "100%",
  padding: 12,
  borderRadius: 10,
  border: "1px solid #333c56",
  background: "#0f1420",
  color: "var(--text)",
  resize: "vertical",
  fontSize: 15,
  boxSizing: "border-box",
};

const btnPrimary: React.CSSProperties = {
  padding: "10px 20px",
  borderRadius: 10,
  border: "none",
  background: "linear-gradient(90deg, var(--accent), var(--accent-2))",
  color: "#fff",
  cursor: "pointer",
  fontWeight: 700,
  fontSize: 14,
};

const btnPrimarySm: React.CSSProperties = {
  ...btnPrimary,
  padding: "8px 16px",
  marginLeft: 12,
};

const btnGhostLarge: React.CSSProperties = {
  padding: "10px 20px",
  borderRadius: 10,
  border: "1px solid #3b4a6e",
  background: "transparent",
  color: "#a9c2f5",
  cursor: "pointer",
  fontWeight: 600,
  fontSize: 14,
};

const btnGhost: React.CSSProperties = {
  padding: "4px 10px",
  borderRadius: 8,
  border: "1px solid var(--accent)",
  background: "transparent",
  color: "#7ea6f8",
  cursor: "pointer",
  fontWeight: 600,
  fontSize: 13,
};

const chip: React.CSSProperties = {
  padding: "7px 13px",
  borderRadius: 999,
  border: "1px solid #333c56",
  background: "#0f1420",
  color: "#c9d1e3",
  cursor: "pointer",
  fontSize: 13,
};

const pre: React.CSSProperties = {
  background: "#0b0f1a",
  padding: 14,
  borderRadius: 10,
  overflowX: "auto",
  fontSize: 13,
  border: "1px solid var(--border)",
  lineHeight: 1.6,
};

const th: React.CSSProperties = {
  textAlign: "left",
  padding: "8px 12px",
  borderBottom: "1px solid #333c56",
  color: "var(--muted)",
  fontSize: 13,
};

const td: React.CSSProperties = {
  padding: "8px 12px",
  borderBottom: "1px solid #1e2436",
  fontSize: 14,
};

const meta: React.CSSProperties = { color: "var(--muted)", fontSize: 13, marginTop: 16 };

const footer: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  gap: 12,
  flexWrap: "wrap",
  color: "var(--muted)",
  fontSize: 13,
  marginTop: 8,
};

const link: React.CSSProperties = { color: "#7ea6f8" };

const statsGrid: React.CSSProperties = {
  display: "flex",
  gap: 12,
  flexWrap: "wrap",
  marginBottom: 22,
};

const statCard: React.CSSProperties = {
  flex: "1 1 160px",
  background: "var(--panel)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  padding: "14px 16px",
};

const statValue: React.CSSProperties = { fontSize: 21, fontWeight: 800 };

const statLabel: React.CSSProperties = { fontSize: 12, color: "var(--muted)", marginTop: 4 };

const tabBar: React.CSSProperties = {
  display: "flex",
  gap: 6,
  marginBottom: 22,
  borderBottom: "1px solid var(--border)",
  paddingBottom: 0,
};

const tabBtn: React.CSSProperties = {
  padding: "10px 18px",
  background: "transparent",
  border: "none",
  borderBottom: "2px solid transparent",
  color: "var(--muted)",
  cursor: "pointer",
  fontWeight: 600,
  fontSize: 14,
};

const tabActive: React.CSSProperties = {
  ...tabBtn,
  color: "var(--text)",
  borderBottom: "2px solid var(--accent)",
};

const stageCard: React.CSSProperties = {
  display: "flex",
  gap: 14,
  padding: 16,
  background: "var(--panel-2)",
  border: "1px solid var(--border)",
  borderRadius: 12,
};

const stageNum: React.CSSProperties = {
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

const connector: React.CSSProperties = {
  textAlign: "center",
  color: "#3b4a6e",
  fontSize: 18,
  lineHeight: 1.4,
};

const touchedBadge: React.CSSProperties = {
  fontSize: 12,
  color: "var(--green)",
  fontWeight: 600,
};

const fileChip: React.CSSProperties = {
  background: "#0b0f1a",
  border: "1px solid var(--border)",
  borderRadius: 6,
  padding: "2px 8px",
  fontSize: 12,
  color: "#a9c2f5",
};

const attemptRow: React.CSSProperties = {
  display: "flex",
  gap: 10,
  padding: "10px 12px",
  background: "var(--panel-2)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  alignItems: "flex-start",
};

const attemptDot: React.CSSProperties = {
  width: 9,
  height: 9,
  borderRadius: "50%",
  marginTop: 5,
  flexShrink: 0,
};

const twoCol: React.CSSProperties = {
  display: "flex",
  gap: 12,
  flexWrap: "wrap",
};

const miniCard: React.CSSProperties = {
  flex: "1 1 260px",
  background: "var(--panel-2)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  padding: 14,
};

const practiceGrid: React.CSSProperties = {
  display: "flex",
  gap: 12,
  flexWrap: "wrap",
  marginTop: 12,
};

const practiceCard: React.CSSProperties = {
  flex: "1 1 280px",
  background: "var(--panel-2)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  padding: 16,
};

const practiceTitle: React.CSSProperties = { fontWeight: 800, fontSize: 15 };

const skeleton: React.CSSProperties = {
  height: 18,
  borderRadius: 8,
  marginTop: 10,
};
