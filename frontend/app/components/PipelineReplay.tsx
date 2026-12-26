import { useEffect, useRef, useState } from "react";
import FlowDiagram from "./FlowDiagram";
import type { AskResponse } from "./types";

type Stage = {
  n: number;
  short: string;
  title: string;
  kind: "ai" | "code";
  file: string;
  what: string;
  technique: string;
  exampleLabel: string;
  example: string;
};

const STAGES: Stage[] = [
  {
    n: 1,
    short: "Schema",
    title: "Schema retrieval",
    kind: "code",
    file: "backend/app/nl2sql.py → build_schema_context()",
    what: "Before the model sees your question, it gets a briefing: every table's columns, types, row counts, and 3 real sample rows. Models guess column types far less when they've seen real values.",
    technique: "Technique: retrieval before reasoning — never ask the model to guess what it can read.",
    exampleLabel: "Real briefing built from tips.csv (excerpt):",
    example: `Table: tips
  Rows: 244
  Columns: total_bill (DOUBLE), tip (DOUBLE), sex (VARCHAR), smoker (BOOLEAN), day (VARCHAR), time (VARCHAR), size (BIGINT)
  Sample: [{'total_bill': 16.99, 'tip': 1.01, 'sex': 'Female', 'smoker': False, 'day': 'Sun', ...}]`,
  },
  {
    n: 2,
    short: "Generate",
    title: "Constrained generation",
    kind: "ai",
    file: "backend/app/nl2sql.py → SYSTEM_PROMPT",
    what: "The model isn't asked nicely — it's given strict orders: DuckDB dialect, no data changes, capped result sizes, and a fixed escape hatch for unanswerable questions.",
    technique: "Technique: constraints in the prompt — the smaller the output space, the fewer the surprises.",
    exampleLabel: "Real lines from the system prompt:",
    example: `Return ONLY the SQL query. No explanation, no markdown fences, no commentary.
Never invent tables or columns. Use only what is in the schema.
Do not modify data (no INSERT/UPDATE/DELETE/DROP/ALTER/CREATE).
If the question cannot be answered from the schema, return exactly:
  -- CANNOT_ANSWER: <short reason>`,
  },
  {
    n: 3,
    short: "Extract",
    title: "SQL extraction",
    kind: "code",
    file: "backend/app/nl2sql.py → extract_sql()",
    what: "Models often wrap SQL in chatty fences and explanations anyway. This pure function strips all that away so only runnable SQL survives — and it's unit-tested with 8 cases.",
    technique: "Technique: parse, don't trust — clean model output with code, not hope.",
    exampleLabel: "Real run — messy model output in, clean SQL out:",
    example: `IN:  \`\`\`sql\nSELECT day FROM tips;\n\`\`\`\nHere is your query!
OUT: SELECT day FROM tips`,
  },
  {
    n: 4,
    short: "Guard",
    title: "Guarded execution",
    kind: "code",
    file: "backend/app/db.py → Database.query(read_only=True)",
    what: "Before anything runs, a guard rejects every write or schema-change keyword. The prompt already forbids writes — this is the second wall, in code, where prompts can't reach.",
    technique: "Technique: defense in depth — prompts are suggestions; code is the boundary.",
    exampleLabel: "Real run — DROP TABLE stopped cold:",
    example: `IN:  DROP TABLE tips   (read_only=True)
OUT: ValueError: Read-only mode: DROP not allowed`,
  },
  {
    n: 5,
    short: "Repair",
    title: "Self-correction loop",
    kind: "ai",
    file: "backend/app/agent.py → ask_with_agent()",
    what: "When SQL fails, the agent doesn't give up: the question, the failed SQL, the database's own error message, and the schema go back to the model for another try — up to 3 attempts, all logged.",
    technique: "Technique: errors are fuel — feed the failure back in instead of hiding it.",
    exampleLabel: "Real database error the loop repairs from:",
    example: `Failed SQL: SELECT day, AVG(tipp) FROM tips GROUP BY day
DuckDB says: Binder Error: Referenced column "tipp" not found in FROM clause!
             Candidate bindings: "tips.tip", "tips.time", "tips.size"
Repair prompt: question + this SQL + this error + schema → try again.`,
  },
  {
    n: 6,
    short: "Audit",
    title: "Auditable answer",
    kind: "code",
    file: "backend/app/main.py → POST /ask",
    what: "One JSON payload comes back: the SQL, the rows, every attempt, the model, latency, and token counts. The UI on the Demo tab renders all of it — that's why you can audit everything.",
    technique: "Technique: observability by default — return the receipts, not just the result.",
    exampleLabel: "Real answer to “Average tip per day, highest first.” (excerpt):",
    example: `sql:      SELECT day, AVG(tip) AS avg_tip FROM tips ...
result:   Sun 3.26 | Sat 2.99 | Thur 2.77 | Fri 2.73
attempts: 1 · model: xai/grok-3-mini · ~1.4s · ~500 tokens · error: null`,
  },
];

type Props = { lastRun?: AskResponse | null };

const AUTO_MS = 7000;

/**
 * Animated, user-paced walkthrough of the six stages.
 * Starts paused on stage 1 — press play to auto-advance (7s each),
 * or step manually. Green checks light up for stages your last
 * live run actually touched, including the repair loop.
 */
export default function PipelineReplay({ lastRun }: Props) {
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (playing) {
      timer.current = setInterval(() => {
        setIdx((i) => {
          if (i >= STAGES.length - 1) {
            setPlaying(false);
            return i;
          }
          return i + 1;
        });
      }, AUTO_MS);
    }
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [playing]);

  const stage = STAGES[idx];
  const touchedFor = (n: number) =>
    !!lastRun?.attempts &&
    (n <= 4 || (n === 5 && (lastRun.final_attempt ?? 1) > 1) || n === 6);
  const touched = touchedFor(stage.n);
  const touchedStages = STAGES.map((s) => touchedFor(s.n));

  const repaired = (lastRun?.final_attempt ?? 1) > 1;

  return (
    <div>
      {repaired && (
        <p style={repairBanner}>
          Repaired live in {lastRun?.final_attempt} attempts — the DB error was fed back, not hidden. Open stage 5.
        </p>
      )}
      <FlowDiagram
        stages={STAGES.map((s) => ({ n: s.n, short: s.short, title: s.title, kind: s.kind }))}
        active={idx}
        touched={touchedStages}
        onSelect={(i) => { setIdx(i); setPlaying(false); }}
      />
      <div style={playerBar}>
        <button onClick={() => { setIdx((i) => Math.max(0, i - 1)); setPlaying(false); }} disabled={idx === 0} style={btn}>
          ← Prev
        </button>
        <button onClick={() => setPlaying((p) => !p)} style={btnPrimary}>
          {playing ? "❚❚ Pause (you set the pace)" : "▶ Play the pipeline"}
        </button>
        <button
          onClick={() => { setIdx((i) => Math.min(STAGES.length - 1, i + 1)); setPlaying(false); }}
          disabled={idx === STAGES.length - 1}
          style={btn}
        >
          Next →
        </button>
        <div style={dots} aria-label={`Stage ${idx + 1} of ${STAGES.length}`}>
          {STAGES.map((s) => (
            <button
              key={s.n}
              onClick={() => { setIdx(s.n - 1); setPlaying(false); }}
              aria-label={`Go to stage ${s.n}: ${s.title}`}
              style={{ ...dot, background: idx >= s.n - 1 ? "var(--accent)" : "#2a3350" }}
            />
          ))}
        </div>
      </div>

      <div key={stage.n} className="fade-up">
        <div className={playing ? "stage-active" : ""} style={stageCard}>
          <div style={num}>{stage.n}</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 800, fontSize: 17 }}>
              {stage.title}
              {touched && <span style={badge}> · ran in your last question</span>}
            </div>
            <div style={{ marginTop: 6 }}>
              {stage.kind === "ai" ? (
                <span style={aiBadge}>fuzzy AI step — the only part a template couldn&apos;t do</span>
              ) : (
                <span style={codeBadge}>deterministic code — no model involved</span>
              )}
            </div>
            <div style={{ margin: "6px 0" }}>
              <code style={file}>{stage.file}</code>
            </div>
            <p style={desc}>{stage.what}</p>
            <p style={tech}>{stage.technique}</p>
            <p style={exLabel}>{stage.exampleLabel}</p>
            <pre style={exPre}>{stage.example}</pre>
          </div>
        </div>
      </div>
      <p style={hint}>Stages: {STAGES.map((s) => s.title).join(" → ")}</p>
    </div>
  );
}

const playerBar: React.CSSProperties = {
  display: "flex",
  gap: 10,
  alignItems: "center",
  flexWrap: "wrap",
  margin: "12px 0 16px",
};

const btn: React.CSSProperties = {
  padding: "8px 14px",
  borderRadius: 10,
  border: "1px solid #3b4a6e",
  background: "transparent",
  color: "#a9c2f5",
  cursor: "pointer",
  fontWeight: 600,
  fontSize: 13,
};

const btnPrimary: React.CSSProperties = {
  ...btn,
  border: "1px solid var(--accent)",
  background: "var(--accent)",
  color: "#0c0f14",
  fontWeight: 700,
};

const dots: React.CSSProperties = { display: "flex", gap: 8, marginLeft: 4 };

const dot: React.CSSProperties = {
  width: 12,
  height: 12,
  borderRadius: "50%",
  border: "none",
  cursor: "pointer",
  padding: 0,
};

const stageCard: React.CSSProperties = {
  display: "flex",
  gap: 14,
  padding: 18,
  background: "var(--panel-2)",
  border: "2px solid var(--border)",
  borderRadius: 12,
};

const num: React.CSSProperties = {
  minWidth: 38,
  height: 38,
  borderRadius: "50%",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontWeight: 800,
  background: "linear-gradient(135deg, var(--accent), var(--accent-2))",
  color: "#fff",
  fontSize: 16,
};

const badge: React.CSSProperties = { fontSize: 12, color: "var(--green)", fontWeight: 600 };

const repairBanner: React.CSSProperties = {
  background: "#241c08",
  border: "1px solid var(--amber)",
  borderLeft: "3px solid var(--amber)",
  borderRadius: 10,
  padding: "10px 12px",
  fontSize: 13,
  color: "var(--amber)",
  margin: "0 0 12px",
};

const aiBadge: React.CSSProperties = {
  display: "inline-block",
  fontSize: 12,
  fontWeight: 700,
  color: "var(--amber)",
  background: "#241c08",
  border: "1px solid var(--amber)",
  borderRadius: 999,
  padding: "2px 10px",
};

const codeBadge: React.CSSProperties = {
  display: "inline-block",
  fontSize: 12,
  fontWeight: 700,
  color: "var(--accent)",
  background: "#0e1a17",
  border: "1px solid var(--accent)",
  borderRadius: 999,
  padding: "2px 10px",
};

const file: React.CSSProperties = {
  background: "#0b0f1a",
  border: "1px solid var(--border)",
  borderRadius: 6,
  padding: "2px 8px",
  fontSize: 12,
  color: "#a9c2f5",
};

const desc: React.CSSProperties = { color: "var(--text)", fontSize: 15, lineHeight: 1.6, margin: "10px 0 0" };

const tech: React.CSSProperties = { color: "var(--amber)", fontSize: 13, lineHeight: 1.55, margin: "8px 0 0" };

const exLabel: React.CSSProperties = { color: "var(--muted)", fontSize: 13, margin: "12px 0 6px", fontWeight: 700 };

const exPre: React.CSSProperties = {
  background: "#0b0f1a",
  padding: 14,
  borderRadius: 10,
  overflowX: "auto",
  fontSize: 12.5,
  border: "1px solid #3f5da8",
  borderLeft: "3px solid var(--accent)",
  lineHeight: 1.65,
  margin: 0,
  whiteSpace: "pre-wrap",
};

const hint: React.CSSProperties = { color: "var(--muted)", fontSize: 13, marginTop: 14 };
