"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import BarChart from "./components/BarChart";
import AttemptsTimeline from "./components/AttemptsTimeline";
import GuidedWalkthrough, { TOUR_STEPS_V2 } from "./components/GuidedWalkthrough";
import Hero from "./components/Hero";
import StatsGrid from "./components/StatsGrid";
import LoadingPipeline from "./components/LoadingPipeline";
import PipelineReplay from "./components/PipelineReplay";
import PracticesGrid from "./components/PracticesGrid";
import ResultTable from "./components/ResultTable";
import WhyNotHardcoded from "./components/WhyNotHardcoded";
import type { AskResponse, Tab } from "./components/types";
import { fmtSecs } from "./lib/format";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const EXAMPLE_QUESTIONS = [
  "Average tip per day, highest first.",
  "How many parties of 4 or more people are there?",
  "Show the 5 highest total bills with day and time.",
  "Which department has the highest average salary?",
];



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
  const [apiKey, setApiKey] = useState(() => {
    try {
      return typeof window === "undefined" ? "" : localStorage.getItem("datapilot-api-key") || "";
    } catch {
      return "";
    }
  });
  const [apiModel, setApiModel] = useState("");
  const [serverModel, setServerModel] = useState<string | null>(null);
  const [serverLlm, setServerLlm] = useState<boolean | null>(null);
  const [tourActive, setTourActive] = useState(false);
  const [tourIdx, setTourIdx] = useState(-1);
  const [guardMessage, setGuardMessage] = useState<string | null>(null);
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
    try {
      const s = await fetch(`${API}/status`);
      if (s.ok) {
        const sj = await s.json();
        setServerLlm(!!sj.llm_configured);
        if (typeof sj.model === "string" && sj.model) setServerModel(sj.model);
      }
    } catch {
      /* mode badge is best-effort only */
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

  async function loadJoinSample(): Promise<boolean> {
    for (const name of ["staff.csv", "departments.csv"]) {
      try {
        const r = await fetch(`/${name}`);
        if (!r.ok) throw new Error("sample data not found");
        const blob = await r.blob();
        const ok = await uploadFile(new File([blob], name, { type: "text/csv" }));
        if (!ok) return false;
      } catch (e: unknown) {
        setNotice(e instanceof Error ? e.message : `Could not load ${name}`);
        return false;
      }
    }
    return true;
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

  const modeLabel = apiKey.trim()
    ? "live model · browser key"
    : serverLlm === true
      ? "live model · server key"
      : serverLlm === false
        ? "demo mode · tour runs keyless"
        : "checking mode…";

  function saveApiKey(v: string) {
    setApiKey(v);
    try {
      if (v) localStorage.setItem("datapilot-api-key", v);
      else localStorage.removeItem("datapilot-api-key");
    } catch {
      /* private-mode browsers: key still works for this page load */
    }
  }

  async function ask(q?: string) {
    const text = (q ?? question).trim();
    if (!text) return;
    setLoading(true);
    setResult(null);
    try {
      const key = apiKey.trim();
      const mdl = apiModel.trim();
      const r = await fetch(`${API}/ask`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          question: text,
          ...(mdl ? { model: mdl } : {}),
          ...(key ? { api_key: key } : {}),
        }),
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

  function persistTour(active: boolean, idx: number) {
    try {
      if (typeof window === "undefined") return;
      localStorage.setItem("datapilot-tour", JSON.stringify({ active, idx }));
      const url = new URL(window.location.href);
      if (active && idx >= 0) url.searchParams.set("tour", `step-${idx + 1}`);
      else if (active) url.searchParams.set("tour", "auto");
      else url.searchParams.delete("tour");
      window.history.replaceState(null, "", url.toString());
    } catch {
      /* storage/URL best-effort only */
    }
  }

  function startTour() {
    if (tourActive || loading || uploading) return;
    setTourActive(true);
    setTourIdx(-1);
    setGuardMessage(null);
    setTab("demo");
    persistTour(true, -1);
  }

  function exitTour() {
    setTourActive(false);
    setTourIdx(-1);
    setGuardMessage(null);
    persistTour(false, -1);
  }

  async function runTourStep(idx: number) {
    const id = TOUR_STEPS_V2[idx]?.id;
    if (!id) return;
    if (id === "sample") {
      setResult(null);
      setGuardMessage(null);
      await loadSampleData();
    } else if (id === "join") {
      setGuardMessage(null);
      const ok = await loadJoinSample();
      if (ok) {
        const q = EXAMPLE_QUESTIONS[3];
        setQuestion(q);
        await ask(q);
      }
    } else if (id === "honest") {
      setGuardMessage(null);
      const q = "What was the weather like on Sunday?";
      setQuestion(q);
      await ask(q);
    } else if (id === "guard") {
      setGuardMessage(null);
      try {
        const r = await fetch(`${API}/query`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sql: "DROP TABLE tips", read_only: true }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) {
          setGuardMessage(`Blocked live: ${j.detail || `HTTP ${r.status}`} — writes never execute`);
        } else {
          setGuardMessage("Unexpectedly allowed — guard may be off");
        }
      } catch (e: unknown) {
        setGuardMessage(e instanceof Error ? `Offline demo: 400 · Read-only mode: DROP not allowed (${e.message})` : "Offline demo: 400 · Read-only mode: DROP not allowed");
      }
    } else {
      setGuardMessage(null);
      const q = EXAMPLE_QUESTIONS[id === "q1" ? 0 : id === "q2" ? 1 : 2];
      setQuestion(q);
      await ask(q);
    }
  }

  async function tourNext() {
    if (actionRunning.current || loading || uploading) return;
    const next = tourIdx + 1;
    if (next >= TOUR_STEPS_V2.length) {
      setTourIdx(next);
      persistTour(true, next);
      return;
    }
    actionRunning.current = true;
    try {
      setTourIdx(next);
      persistTour(true, next);
      await runTourStep(next);
    } finally {
      actionRunning.current = false;
    }
  }

  async function tourBack() {
    if (actionRunning.current || loading || uploading) return;
    if (tourIdx <= 0) return;
    const prev = tourIdx - 1;
    actionRunning.current = true;
    try {
      setTourIdx(prev);
      persistTour(true, prev);
      await runTourStep(prev);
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
  const tourFinished = tourActive && tourIdx >= TOUR_STEPS_V2.length;
  const tourStep = tourActive && tourIdx >= 0 && tourIdx < TOUR_STEPS_V2.length ? TOUR_STEPS_V2[tourIdx] : null;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    // Any tour deep-link starts at the beginning: the tour is fixed-order,
    // so jumping to a middle step is not allowed.
    if (!params.get("tour") || tourActive) return;
    startTour();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tourCard = (
    <GuidedWalkthrough
      active={tourActive}
      stepIdx={tourIdx}
      total={TOUR_STEPS_V2.length}
      step={tourStep}
      finished={tourFinished}
      busy={busy}
      backendOk={backendOk}
      notice={notice}
      result={result}
      guardMessage={guardMessage}
      onNext={tourFinished ? exitTour : tourNext}
      onBack={tourBack}
      onExit={exitTour}
      onStart={startTour}
    />
  );

  // Locked tour owns the whole screen: no scrolling past it, no free-play
  // sections to get lost in. Exiting returns to the full page.
  if (tourActive) {
    return (
      <main id="main-content" style={tourPage}>
        {tourCard}
      </main>
    );
  }

  return (
    <main id="main-content" style={page}>
      <Hero
        backendOk={backendOk}
        onDemo={() => {
          setTab("demo");
          if (!tourActive) startTour();
        }}
        onHow={() => setTab("pipeline")}
        apiUrl={API}
      />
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
          <section style={card} aria-label="What this does">
            <h2 style={h2}>What this does, in 10 seconds</h2>
            <p style={hint}>
              You ask a plain-English question about a CSV. The agent writes SQL, runs it, and
              shows the SQL next to the answer. Real example from the sample data:
            </p>
            <p style={{ ...hint, color: "var(--text)", fontWeight: 700 }}>
              “Average tip per day, highest first.”
            </p>
            <pre style={pre}>{`SELECT day, AVG(tip) AS avg_tip
FROM tips
GROUP BY day
ORDER BY avg_tip DESC;`}</pre>
            <p style={meta}>→ bar chart: Sun 3.26 · Sat 2.99 · Thur 2.77 · Fri 2.73 · Attempts: 1, audited</p>
            <p style={hint}>
              No server needed to read this — start one above to run it live, or take the guided tour below.
            </p>
          </section>
          <WhyNotHardcoded />
          <section id="tour-upload" className="fade-up lift" style={card} aria-label="Upload CSV">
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

          {tourCard}
          <section id="tour-ask" className="fade-up lift" style={{ ...card, animationDelay: "80ms" }} aria-label="Ask a question">
            <h2 style={h2}>Ask your own question</h2>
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
            <div style={keyBox}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <strong style={{ fontSize: 13 }}>Model key (optional)</strong>
                <span style={modeBadge}>{modeLabel}</span>
              </div>
              <p style={hint}>
                No key? The guided tour runs keyless on the built-in demo. Paste one to ask
                anything with a live model — it stays in this browser and rides along with
                your questions only, never stored on the server.
              </p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => saveApiKey(e.target.value)}
                  placeholder="sk-… / xai-…"
                  aria-label="Optional model API key (stored only in this browser)"
                  autoComplete="off"
                  spellCheck={false}
                  style={keyInput}
                />
                <input
                  value={apiModel}
                  onChange={(e) => setApiModel(e.target.value)}
                  placeholder={serverModel ? `model (server: ${serverModel})` : "model override (optional)"}
                  aria-label="Optional model override"
                  autoComplete="off"
                  spellCheck={false}
                  style={{ ...keyInput, maxWidth: 260 }}
                />
                {(apiKey || apiModel) && (
                  <button
                    onClick={() => {
                      saveApiKey("");
                      setApiModel("");
                    }}
                    style={btnGhost}
                  >
                    Clear
                  </button>
                )}
              </div>
              <p style={hint}>
                Match the key to the model: an OpenAI key needs an OpenAI model (e.g.
                gpt-4o-mini), an xAI key needs an xAI model (e.g. xai/grok-3-mini).
              </p>
            </div>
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
            <section id="tour-result" className="fade-up" style={card} aria-live="polite" aria-label="Answer">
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
            <img
              src="/architecture.svg"
              alt="DataPilot architecture: question to UI to FastAPI to agent loop to DuckDB, with LiteLLM routing"
              style={{ width: "100%", borderRadius: 10, border: "1px solid var(--border)", marginBottom: 16 }}
            />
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

          <section style={card}>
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

          <section style={card}>
            <h2 style={h2}>Where this pattern fits</h2>
            <p style={hint}>
              The same loop works anywhere people ask questions of tabular data and need receipts.
            </p>
            <div style={twoCol}>
              <div style={miniCard}>
                <strong>CSV analytics for non-technical teams</strong>
                <p style={hint}>
                  Upload exports, ask in plain English, share the SQL and chart together.
                </p>
              </div>
              <div style={miniCard}>
                <strong>Support and ops checks</strong>
                <p style={hint}>
                  Read-only queries with an audit trail: what ran, what failed, what it cost.
                </p>
              </div>
            </div>
            <p style={hint}>
              Honest limit: the full schema goes in the prompt, so very wide schemas need retrieval first.
            </p>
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

const tourPage: React.CSSProperties = {
  maxWidth: 880,
  margin: "0 auto",
  padding: "24px 20px",
  minHeight: "100dvh",
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",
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

const keyBox: React.CSSProperties = {
  marginTop: 12,
  padding: "12px 14px",
  background: "var(--panel-2)",
  border: "1px solid var(--border)",
  borderRadius: 10,
};

const modeBadge: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 700,
  color: "var(--accent)",
  background: "#0f1420",
  border: "1px solid var(--border)",
  borderRadius: 999,
  padding: "2px 10px",
};

const keyInput: React.CSSProperties = {
  flex: "1 1 220px",
  padding: "8px 12px",
  borderRadius: 10,
  border: "1px solid #333c56",
  background: "#0f1420",
  color: "var(--text)",
  fontSize: 14,
  boxSizing: "border-box",
};

const btnPrimarySm: React.CSSProperties = {
  padding: "8px 16px",
  marginLeft: 12,
  borderRadius: 10,
  border: "1px solid var(--accent)",
  background: "var(--accent)",
  color: "#0c0f14",
  cursor: "pointer",
  fontWeight: 700,
  fontSize: 14,
};

const btnGhost: React.CSSProperties = {
  padding: "4px 10px",
  borderRadius: 8,
  border: "1px solid var(--border)",
  background: "transparent",
  color: "var(--text)",
  cursor: "pointer",
  fontWeight: 600,
  fontSize: 13,
};

const btnTour: React.CSSProperties = {
  padding: "10px 18px",
  borderRadius: 10,
  border: "1px solid var(--accent)",
  background: "var(--accent)",
  color: "#0c0f14",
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
  border: "1px solid var(--border)",
  borderTop: "2px solid var(--accent)",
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
