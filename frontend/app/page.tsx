"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import BarChart from "./components/BarChart";
import AttemptsTimeline from "./components/AttemptsTimeline";
import Hero from "./components/Hero";
import StatsGrid from "./components/StatsGrid";
import LoadingPipeline from "./components/LoadingPipeline";
import PipelineReplay from "./components/PipelineReplay";
import PracticesGrid from "./components/PracticesGrid";
import ResultTable from "./components/ResultTable";
import type { AskResponse, Tab } from "./components/types";
import { fmtSecs } from "./lib/format";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const EXAMPLE_QUESTIONS = [
  "Average tip per day, highest first.",
  "How many parties of 4 or more people are there?",
  "Show the 5 highest total bills with day and time.",
];

const TOUR_STEPS = [
  {
    caption:
      "Step 1 of 4 — the data. This loads 244 real restaurant bills into a database table called “tips”. Everything you’ll see runs against this table.",
    action: "sample" as const,
  },
  {
    caption:
      "Step 2 of 4 — the money question, in plain English. Look at the “Generated SQL” box below: that GROUP BY is what the agent wrote — you typed zero SQL. The bars draw themselves because the answer came back as name-plus-number.",
    action: "q1" as const,
  },
  {
    caption:
      "Step 3 of 4 — same trick, harder filter: only parties of 4+. See “Attempts: 1”? When SQL breaks, the agent feeds the database error back to itself and retries — the Pipeline tab replays exactly how.",
    action: "q2" as const,
  },
  {
    caption:
      "Step 4 of 4 — top-5 with details. SQL, table, model name, latency, token count: one auditable answer, no black box. Click Finish for the payoff.",
    action: "q3" as const,
  },
];

const TOUR_DONE =
  "That’s the whole product: English in, audited SQL out. Open the Pipeline tab to see the six stages that just ran — or ask your own question above.";

function isChartable(r: AskResponse["result"]): boolean {
  if (!r || r.columns.length !== 2 || r.rows.length === 0 || r.rows.length > 20) return false;
  return r.rows.every((row) => typeof row[1] === "number");
}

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
  const [tourActive, setTourActive] = useState(false);
  const [tourIdx, setTourIdx] = useState(-1);
  const [tourCaption, setTourCaption] = useState<string | null>(null);
  const actionRunning = useRef(false);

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

  async function uploadFile(f: File): Promise<boolean> {
    const fd = new FormData();
    fd.append("file", f);
    setUploading(true);
    setNotice(null);
    try {
      const r = await fetch(`${API}/upload`, { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.detail || "Upload failed");
      await refreshTables();
      setNotice(`Loaded table "${j.table}" (${j.row_count} rows).`);
      return true;
    } catch (e: unknown) {
      setNotice(e instanceof Error ? e.message : "Upload failed");
      return false;
    } finally {
      setUploading(false);
    }
  }

  async function loadSampleData(): Promise<boolean> {
    try {
      const r = await fetch("/tips.csv");
      if (!r.ok) throw new Error("sample data not found");
      const blob = await r.blob();
      return uploadFile(new File([blob], "tips.csv", { type: "text/csv" }));
    } catch (e: unknown) {
      setNotice(e instanceof Error ? e.message : "Could not load sample data");
      return false;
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

  function startTour() {
    if (tourActive || loading || uploading) return;
    setTourActive(true);
    setTourIdx(-1);
    setTab("demo");
    setTourCaption(
      "DataPilot turns plain English into audited SQL. This tour is 4 steps and YOU set the pace — read each card, click Next when ready. Nothing is hidden: every answer shows the SQL it ran."
    );
  }

  function exitTour() {
    setTourActive(false);
    setTourIdx(-1);
    setTourCaption(null);
  }

  async function tourNext() {
    if (actionRunning.current || loading || uploading) return;
    const next = tourIdx + 1;
    if (next >= TOUR_STEPS.length) {
      setTourIdx(next);
      setTourCaption(TOUR_DONE);
      return;
    }
    actionRunning.current = true;
    try {
      setTourIdx(next);
      setTourCaption(TOUR_STEPS[next].caption);
      const action = TOUR_STEPS[next].action;
      if (action === "sample") {
        await loadSampleData();
      } else {
        const q = EXAMPLE_QUESTIONS[action === "q1" ? 0 : action === "q2" ? 1 : 2];
        setQuestion(q);
        await ask(q);
      }
    } finally {
      actionRunning.current = false;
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

  const chartable = isChartable(result?.result ?? null);
  const busy = loading || uploading;
  const tourFinished = tourActive && tourIdx >= TOUR_STEPS.length;

  return (
    <main style={page}>
      <Hero backendOk={backendOk} onDemo={() => setTab("demo")} onHow={() => setTab("pipeline")} apiUrl={API} />
      <StatsGrid tablesCount={backendOk ? tables.length : null} />

      <nav style={tabBar} role="tablist" aria-label="DataPilot sections">
        {(
          [
            ["demo", "1 · Demo"],
            ["pipeline", "2 · Pipeline"],
            ["practices", "3 · Best practices"],
          ] as [Tab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            style={tab === id ? tabActive : tabBtn}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === "demo" && (
        <div key="demo">
          <section className="fade-up lift" style={card} aria-label="Upload CSV">
            <h2 style={h2}>Upload a CSV — or skip it, the sample is built in</h2>
            <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <input
                type="file"
                accept=".csv"
                aria-label="CSV file to upload"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
              <button onClick={() => file && uploadFile(file)} disabled={!file || uploading} style={btnPrimarySm}>
                {uploading ? "Uploading…" : "Upload"}
              </button>
              <button onClick={loadSampleData} disabled={busy} style={btnGhost}>
                Load sample data (1 click)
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

          <section className="fade-up lift" style={{ ...card, animationDelay: "80ms" }} aria-label="Ask a question">
            <h2 style={h2}>Ask a question — or take the guided tour</h2>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
              {!tourActive ? (
                <button onClick={startTour} disabled={busy} style={btnTour} title="4 steps, you set the pace">
                  Take the guided tour (4 steps, your pace)
                </button>
              ) : (
                <>
                  <button onClick={tourNext} disabled={busy} style={btnTour}>
                    {tourFinished ? "Tour finished ✓" : tourIdx === -1 ? "Start step 1 →" : tourIdx >= TOUR_STEPS.length - 1 ? "Finish →" : `Next: step ${tourIdx + 2} →`}
                  </button>
                  <button onClick={exitTour} style={btnStop}>
                    Exit tour
                  </button>
                </>
              )}
            </div>
            {tourCaption && (
              <div style={tourBox} aria-live="polite">
                <div style={dots}>
                  {TOUR_STEPS.map((_, n) => (
                    <span key={n} style={{ ...dot, background: tourIdx >= n ? "var(--accent)" : "#2a3350" }} />
                  ))}
                </div>
                <p style={{ ...hint, margin: "8px 0 0", color: "var(--text)" }}>{tourCaption}</p>
              </div>
            )}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
              {EXAMPLE_QUESTIONS.map((q) => (
                <button
                  key={q}
                  onClick={() => {
                    setQuestion(q);
                    ask(q);
                  }}
                  disabled={busy}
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
              aria-label="Your question in plain English"
              style={textarea}
            />
            <button onClick={() => ask()} disabled={busy || !question.trim()} style={{ ...btnPrimarySm, marginTop: 12 }}>
              {loading ? "Thinking…" : "Ask"}
            </button>
          </section>

          {loading && (
            <section className="fade-up" style={card} aria-label="Working">
              <h2 style={h2}>Result</h2>
              <LoadingPipeline />
              <div className="loading-shimmer" style={skeleton} />
              <div className="loading-shimmer" style={{ ...skeleton, width: "70%" }} />
            </section>
          )}

          {result && !loading && (
            <section className="fade-up" style={card} aria-live="polite" aria-label="Answer">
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
                <BarChart columns={result.result.columns} rows={result.result.rows} />
              )}
              {result.result && (
                <ResultTable
                  columns={result.result.columns}
                  rows={result.result.rows}
                  truncated={result.result.truncated}
                />
              )}
              {(result.attempts || result.generation) && (
                <p style={meta}>
                  Attempts: {result.final_attempt ?? result.attempts?.length ?? 1}
                  {result.generation?.model && ` · Model: ${result.generation.model}`}
                  {fmtSecs(result.generation?.latency_ms) && ` · ${fmtSecs(result.generation?.latency_ms)}`}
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
            <PipelineReplay lastRun={result} />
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
            <PracticesGrid />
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

/* ---------------- page-level styles ---------------- */

const page: React.CSSProperties = {
  maxWidth: 980,
  margin: "0 auto",
  padding: "44px 20px 60px",
};

const card: React.CSSProperties = {
  marginBottom: 22,
  padding: 22,
  background: "var(--panel)",
  borderRadius: 14,
  border: "1px solid var(--border)",
};

const h2: React.CSSProperties = { marginTop: 0, fontSize: 17, marginBottom: 8 };

const hint: React.CSSProperties = { color: "var(--muted)", fontSize: 14, lineHeight: 1.55 };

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

const btnPrimarySm: React.CSSProperties = {
  padding: "8px 16px",
  marginLeft: 12,
  borderRadius: 10,
  border: "none",
  background: "linear-gradient(90deg, var(--accent), var(--accent-2))",
  color: "#fff",
  cursor: "pointer",
  fontWeight: 700,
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

const btnTour: React.CSSProperties = {
  padding: "10px 18px",
  borderRadius: 10,
  border: "none",
  background: "linear-gradient(90deg, #10b981, var(--accent))",
  color: "#fff",
  cursor: "pointer",
  fontWeight: 700,
  fontSize: 14,
};

const btnStop: React.CSSProperties = {
  ...btnTour,
  background: "#3d1a1a",
  border: "1px solid var(--red)",
  color: "var(--red)",
};

const tourBox: React.CSSProperties = {
  background: "#0b0f1a",
  border: "1px solid #3f5da8",
  borderRadius: 10,
  padding: "12px 14px",
  marginBottom: 12,
};

const dots: React.CSSProperties = { display: "flex", gap: 8 };

const dot: React.CSSProperties = { width: 10, height: 10, borderRadius: "50%" };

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

const tabBar: React.CSSProperties = {
  display: "flex",
  gap: 6,
  marginBottom: 22,
  borderBottom: "1px solid var(--border)",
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

const twoCol: React.CSSProperties = { display: "flex", gap: 12, flexWrap: "wrap" };

const miniCard: React.CSSProperties = {
  flex: "1 1 260px",
  background: "var(--panel-2)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  padding: 14,
};

const skeleton: React.CSSProperties = { height: 18, borderRadius: 8, marginTop: 10 };
