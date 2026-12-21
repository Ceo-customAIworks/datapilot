"use client";

import { useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const EXAMPLE_QUESTIONS = [
  "Which day of the week has the highest average tip?",
  "How many parties of 4 or more people are there?",
  "Show the 5 highest total bills with day and time.",
];

type AskResponse = {
  question?: string;
  sql?: string | null;
  result?: { columns: string[]; rows: unknown[][]; truncated?: boolean } | null;
  error?: string | null;
  attempts?: unknown[];
  final_attempt?: number;
  generation?: {
    model?: string;
    latency_ms?: number;
    prompt_tokens?: number;
    completion_tokens?: number;
  };
};

type UploadInfo = { table: string; row_count: number };

export default function Home() {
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
      const j: UploadInfo & { detail?: string } = await r.json();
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
      const j: AskResponse & { detail?: string } = await r.json();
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

  const rows = result?.result?.rows ?? [];
  const shownRows = rows.slice(0, 50);

  return (
    <main style={page}>
      <header style={{ marginBottom: 28 }}>
        <div style={statusRow}>
          <span style={logo}>DataPilot</span>
          <span
            style={{
              ...pill,
              background: backendOk === true ? "#12361f" : backendOk === false ? "#3d1a1a" : "#222633",
              color: backendOk === true ? "#4ade80" : backendOk === false ? "#ff6b6b" : "#9aa0b2",
            }}
          >
            {backendOk === true
              ? "● backend live"
              : backendOk === false
                ? "● backend offline — run `make dev`"
                : "● checking backend…"}
          </span>
        </div>
        <p style={subtitle}>
          Natural language → SQL for your CSVs. Ask a question, get the exact SQL plus the
          result — with a self-correcting agent loop behind every answer.
        </p>
      </header>

      <section style={card}>
        <h2 style={h2}>1 · Upload a CSV</h2>
        <p style={hint}>
          New here? Use <code>demo-data/tips.csv</code> (244 restaurant bills) — it pairs
          with the example questions below.
        </p>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <input
            type="file"
            accept=".csv"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
          <button onClick={upload} disabled={!file || uploading} style={btn}>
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

      <section style={card}>
        <h2 style={h2}>2 · Ask a question</h2>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          {EXAMPLE_QUESTIONS.map((q) => (
            <button
              key={q}
              onClick={() => {
                setQuestion(q);
                ask(q);
              }}
              disabled={loading}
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
        <button onClick={() => ask()} disabled={loading || !question.trim()} style={{ ...btn, marginTop: 12, marginLeft: 0 }}>
          {loading ? "Thinking…" : "Ask"}
        </button>
      </section>

      {result && (
        <section style={card}>
          <h2 style={h2}>Result</h2>
          {result.error && <p style={errorStyle}>{result.error}</p>}
          {result.sql && (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={hint}>Generated SQL</span>
                <button onClick={copySql} style={btnGhost}>
                  {copied ? "Copied!" : "Copy SQL"}
                </button>
              </div>
              <pre style={pre}>{result.sql}</pre>
            </>
          )}
          {result.result && (
            <div style={{ overflowX: "auto", marginTop: 12 }}>
              <p style={hint}>
                {rows.length} row{rows.length === 1 ? "" : "s"}
                {rows.length > shownRows.length &&
                  ` (showing first ${shownRows.length})`}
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
                        <td key={j} style={td}>{String(cell)}</td>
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
        </section>
      )}

      <footer style={footer}>
        <span>
          API docs: <a style={link} href={`${API}/docs`}>{`${API}/docs`}</a>
        </span>
        <span>
          How it works: <code>docs/ARCHITECTURE.md</code> · 60-second demo: <code>DEMO.md</code>
        </span>
      </footer>
    </main>
  );
}

const page: React.CSSProperties = {
  maxWidth: 920,
  margin: "40px auto",
  padding: "0 20px 60px",
  fontFamily: "system-ui, sans-serif",
  background: "#0f1117",
  color: "#e6e6e6",
};

const statusRow: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 16,
  flexWrap: "wrap",
};

const logo: React.CSSProperties = { fontWeight: 800, fontSize: 32, letterSpacing: -0.5 };

const pill: React.CSSProperties = {
  fontSize: 13,
  padding: "4px 12px",
  borderRadius: 999,
  fontWeight: 600,
};

const subtitle: React.CSSProperties = { opacity: 0.7, marginTop: 8, lineHeight: 1.5 };

const card: React.CSSProperties = {
  marginBottom: 24,
  padding: 20,
  background: "#1a1d27",
  borderRadius: 12,
  border: "1px solid #262b3a",
};

const h2: React.CSSProperties = { marginTop: 0, fontSize: 16, marginBottom: 8 };

const hint: React.CSSProperties = { opacity: 0.65, fontSize: 14, lineHeight: 1.5 };

const noticeStyle: React.CSSProperties = { color: "#4ade80", fontSize: 14, marginTop: 12 };

const errorStyle: React.CSSProperties = { color: "#ff6b6b", lineHeight: 1.5 };

const textarea: React.CSSProperties = {
  width: "100%",
  padding: 12,
  borderRadius: 8,
  border: "1px solid #333",
  background: "#0f1117",
  color: "#e6e6e6",
  resize: "vertical",
  fontSize: 15,
  boxSizing: "border-box",
};

const btn: React.CSSProperties = {
  marginLeft: 12,
  padding: "8px 16px",
  borderRadius: 8,
  border: "none",
  background: "#3b82f6",
  color: "#fff",
  cursor: "pointer",
  fontWeight: 600,
};

const btnGhost: React.CSSProperties = {
  padding: "4px 10px",
  borderRadius: 8,
  border: "1px solid #3b82f6",
  background: "transparent",
  color: "#7ea6f8",
  cursor: "pointer",
  fontWeight: 600,
  fontSize: 13,
};

const chip: React.CSSProperties = {
  padding: "6px 12px",
  borderRadius: 999,
  border: "1px solid #333",
  background: "#0f1117",
  color: "#c9d1e3",
  cursor: "pointer",
  fontSize: 13,
};

const pre: React.CSSProperties = {
  background: "#0f1117",
  padding: 12,
  borderRadius: 8,
  overflowX: "auto",
  fontSize: 13,
  border: "1px solid #262b3a",
};

const th: React.CSSProperties = {
  textAlign: "left",
  padding: "8px 12px",
  borderBottom: "1px solid #333",
  opacity: 0.7,
  fontSize: 13,
};

const td: React.CSSProperties = {
  padding: "8px 12px",
  borderBottom: "1px solid #222",
  fontSize: 14,
};

const meta: React.CSSProperties = { opacity: 0.5, fontSize: 13, marginTop: 16 };

const footer: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  gap: 12,
  flexWrap: "wrap",
  opacity: 0.55,
  fontSize: 13,
  marginTop: 8,
};

const link: React.CSSProperties = { color: "#7ea6f8" };
