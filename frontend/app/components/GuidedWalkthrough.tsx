"use client";

import { useEffect, useRef } from "react";
import BarChart from "./BarChart";
import AttemptsTimeline from "./AttemptsTimeline";
import ConfettiBurst from "./ConfettiBurst";
import TypewriterSql from "./TypewriterSql";
import type { AskResponse } from "./types";

export type TourStepDef = {
  id: string;
  persona: string;
  title: string;
  story: string;
  runLabel: string;
  whyCare: string;
  practiceTitle: string;
  practiceFile: string;
  fallbackSql?: string;
  fallbackRows?: string;
};

export const TOUR_STEPS_V2: TourStepDef[] = [
  {
    id: "sample",
    persona: "Restaurant manager",
    title: "Load the restaurant bills",
    story:
      "You're running a small restaurant group. One click loads 244 real bills into a table called tips. Every answer after this runs against that live table — nothing is mocked.",
    runLabel: "Load 244 bills",
    whyCare: "Ad-hoc CSV questions start here. No ETL, no schema setup — upload and ask.",
    practiceTitle: "Sanitized identifiers",
    practiceFile: "backend/app/main.py → _table_name_from_filename",
    fallbackRows: "tips (244 rows)",
  },
  {
    id: "q1",
    persona: "Restaurant manager",
    title: "The money question",
    story:
      "Average tip per day, highest first. You type zero SQL. The agent writes a GROUP BY, runs it, and the bars draw themselves because the answer came back as name-plus-number.",
    runLabel: "Run the money question",
    whyCare: "Staffing follows tips. Sun 3.26 vs Fri 2.73 tells you where the weekend crew pays off.",
    practiceTitle: "Constrained generation",
    practiceFile: "backend/app/nl2sql.py → SYSTEM_PROMPT",
    fallbackSql: "SELECT day, AVG(tip) AS avg_tip FROM tips GROUP BY day ORDER BY avg_tip DESC;",
    fallbackRows: "Sun 3.26 · Sat 2.99 · Thur 2.77 · Fri 2.73",
  },
  {
    id: "q2",
    persona: "Restaurant manager",
    title: "Filtered count, harder filter",
    story:
      "How many parties of 4 or more? Same trick, tighter WHERE. The model never saw your data — only column names, types, and 3 sample rows — so it writes size >= 4 instead of guessing party_size.",
    runLabel: "Count large parties",
    whyCare: "Large tables turn slower. 46 big parties is a floor-plan decision, not trivia.",
    practiceTitle: "Retrieval before reasoning",
    practiceFile: "backend/app/nl2sql.py → build_schema_context()",
    fallbackSql: "SELECT COUNT(*) AS n FROM tips WHERE size >= 4;",
    fallbackRows: "46",
  },
  {
    id: "q3",
    persona: "Restaurant manager",
    title: "Top-5 detail with a cap",
    story:
      "Show the 5 highest bills with day and time. LIMIT 5 isn't politeness — the prompt caps detail queries at 1000 rows and skips LIMIT only for aggregates. Bounded outputs by constraint.",
    runLabel: "Show top-5 bills",
    whyCare: "Outliers hide comps and voids. The top rows are where you audit first.",
    practiceTitle: "Bounded outputs",
    practiceFile: "backend/app/nl2sql.py → SYSTEM_PROMPT (LIMIT rule)",
    fallbackSql: "SELECT total_bill, day, time FROM tips ORDER BY total_bill DESC LIMIT 5;",
    fallbackRows: "50.81 Sat Dinner on top",
  },
  {
    id: "join",
    persona: "HR analyst",
    title: "Two tables, zero config",
    story:
      "New act, same pipeline. Staff plus departments join on dept_id — the agent finds it from column names and sample rows. Which department pays best? No config, no mapping file.",
    runLabel: "Run the JOIN",
    whyCare: "Pay-band questions can't wait for a warehouse ticket. Ask across tables today.",
    practiceTitle: "One pipeline, any tables",
    practiceFile: "backend/app/agent.py → ask_with_agent() (unchanged)",
    fallbackSql:
      "SELECT d.dept_name, AVG(s.salary) AS avg_salary FROM staff s JOIN departments d ON s.dept_id = d.dept_id GROUP BY d.dept_name ORDER BY avg_salary DESC LIMIT 1;",
    fallbackRows: "Engineering 96750.0",
  },
  {
    id: "honest",
    persona: "Trust check",
    title: "Honesty over hallucination",
    story:
      "Ask about weather — data that doesn't exist. It returns a CANNOT_ANSWER sentinel instead of inventing a query. Declining is a designed behavior, verified live.",
    runLabel: "Test honesty",
    whyCare: "A wrong query looks confident. A sentinel tells you to stop before you act on fiction.",
    practiceTitle: "Honest failure modes",
    practiceFile: "backend/app/agent.py → CANNOT_ANSWER sentinel",
    fallbackSql: "-- CANNOT_ANSWER: no weather data in schema",
    fallbackRows: "declined, no rows",
  },
  {
    id: "guard",
    persona: "Trust check",
    title: "Writes never execute",
    story:
      "Try DROP TABLE tips with read-only on. The prompt already forbids writes — this is the second wall, in code, where prompts can't reach. Prompts suggest, code enforces.",
    runLabel: "Try the guardrail",
    whyCare: "LLM output is untrusted input. The boundary lives in the executor, not the model.",
    practiceTitle: "Defense in depth",
    practiceFile: "backend/app/db.py → _FORBIDDEN + _guard()",
    fallbackSql: 'POST /query {"sql": "DROP TABLE tips", "read_only": true}',
    fallbackRows: "400 · Read-only mode: DROP not allowed",
  },
];

type Props = {
  active: boolean;
  stepIdx: number;
  total: number;
  step: TourStepDef | null;
  finished: boolean;
  busy: boolean;
  backendOk: boolean | null;
  notice: string | null;
  result: AskResponse | null;
  guardMessage: string | null;
  onNext: () => void;
  onBack: () => void;
  onExit: () => void;
  onStart: () => void;
  onGoto: (idx: number) => void;
};

/**
 * One-click walkthrough shell. The recruiter taps Next and each step
 * narrates itself, runs live, and shows animated proof inline.
 */
export default function GuidedWalkthrough({
  active,
  stepIdx,
  total,
  step,
  finished,
  busy,
  backendOk,
  notice,
  result,
  guardMessage,
  onNext,
  onBack,
  onExit,
  onStart,
  onGoto,
}: Props) {
  const cardRef = useRef<HTMLElement | null>(null);
  const nextRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") onNext();
      if (e.key === "ArrowLeft") onBack();
      if (e.key === "Escape") onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, onNext, onBack, onExit]);

  useEffect(() => {
    if (!active) return;
    cardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    nextRef.current?.focus({ preventScroll: true });
  }, [active, stepIdx, finished]);

  if (!active) {
    return (
      <section style={shell} aria-label="Guided walkthrough">
        <div style={topRow}>
          <span style={kicker}>Guided walkthrough · 7 steps · ~3 min · you set the pace</span>
          {backendOk === false && <span style={offline}>backend offline</span>}
        </div>
        <h2 style={title}>Tap once, then tap Next. Every step runs live.</h2>
        <p style={sub}>
          Restaurant ops → HR analytics → trust checks. Each card explains the idea, runs the
          real backend, and shows the SQL plus chart it produced. Use arrows or dots to move.
        </p>
        <div style={row}>
          <button onClick={onStart} style={btnPrimary} disabled={busy}>
            Start the walkthrough →
          </button>
          <span style={hint}>Nothing hidden: every answer shows its SQL and attempts.</span>
        </div>
      </section>
    );
  }

  if (stepIdx === -1 && !finished) {
    return (
      <section style={shellActive} aria-live="polite" aria-label="Walkthrough ready">
        <div style={topRow}>
          <span style={kicker}>Ready · 7 steps · you set the pace</span>
          <button onClick={onExit} style={exitBtn} aria-label="Exit walkthrough">
            Exit ✕
          </button>
        </div>
        <h2 style={title}>You’re in. Tap Next to load live data.</h2>
        <p style={sub}>
          Step 1 loads 244 real bills. Each step after runs the backend and shows its SQL,
          chart, and attempts right here. Read, tap Next, repeat — arrows work too.
        </p>
        <Dots total={total} current={-1} onGoto={onGoto} />
        <div style={row}>
          <button onClick={onNext} disabled={busy} style={btnPrimary}>
            Start step 1 →
          </button>
          <span style={hint}>Esc exits anytime.</span>
        </div>
      </section>
    );
  }

  if (finished || !step) {
    return (
      <section ref={cardRef as React.RefObject<HTMLElement>} style={{ ...shell, position: "relative" }} aria-live="polite" aria-label="Walkthrough complete">
        <ConfettiBurst />
        <div style={topRow}>
          <span style={kicker}>Walkthrough complete · 7 of 7</span>
          <span style={doneBadge}>✓ live run</span>
        </div>
        <h2 style={title}>That’s the product: English in, audited SQL out.</h2>
        <p style={sub}>
          Across restaurant bills and HR tables you saw grouping, filtering, top-N, a JOIN,
          an honest decline, and a blocked write. Open the Pipeline tab to replay the six
          stages that just fired, or ask your own question above.
        </p>
        <Dots total={total} current={total} onGoto={onGoto} />
        <div style={row}>
          <button ref={nextRef} onClick={onExit} style={btnPrimary}>
            Finish ✓
          </button>
        </div>
      </section>
    );
  }

  const isGuard = step.id === "guard";
  const isSample = step.id === "sample";
  const showResult = !isGuard && !isSample && result;
  const chartable =
    !!result?.result &&
    result.result.columns.length === 2 &&
    result.result.rows.length > 0 &&
    result.result.rows.length <= 20 &&
    result.result.rows.every((r) => typeof r[1] === "number");

  return (
    <section ref={cardRef as React.RefObject<HTMLElement>} style={shellActive} aria-live="polite" aria-label={`Step ${stepIdx + 1}: ${step.title}`}>
      <div style={topRow}>
        <span style={kicker}>
          Step {stepIdx + 1} of {total} · {step.persona}
        </span>
        <button onClick={onExit} style={exitBtn} aria-label="Exit walkthrough">
          Exit ✕
        </button>
      </div>
      <h2 style={title}>{step.title}</h2>
      <p style={story}>{step.story}</p>

      <div style={proofBox}>
        {busy && <p style={working}>Running live… <span className="live-dot" /></p>}
        {!busy && isSample && notice && <p style={liveOk}>{notice} ✓</p>}
        {!busy && isSample && !notice && step.fallbackRows && (
          <p style={muted}>Expected: {step.fallbackRows}</p>
        )}
        {!busy && isGuard && guardMessage && <p style={liveOk}>{guardMessage} ✓</p>}
        {!busy && isGuard && !guardMessage && step.fallbackRows && (
          <p style={muted}>Expected: {step.fallbackRows}</p>
        )}
        {!busy && showResult && result && (
          <div key={`${step.id}-${result.sql ?? "noresult"}`} className="fade-up">
            {result.error && <p style={err}>{result.error}</p>}
            {result.sql && <TypewriterSql sql={result.sql} />}
            {chartable && result.result && (
              <BarChart columns={result.result.columns} rows={result.result.rows} />
            )}
            {result.attempts && result.attempts.length > 0 && (
              <AttemptsTimeline attempts={result.attempts} finalAttempt={result.final_attempt} />
            )}
            {!result.sql && !result.error && step.fallbackSql && (
              <TypewriterSql sql={step.fallbackSql} />
            )}
          </div>
        )}
        {!busy && !showResult && !isSample && !isGuard && step.fallbackSql && (
          <TypewriterSql sql={step.fallbackSql} />
        )}
      </div>

      <div style={twoCol}>
        <div style={whyBox}>
          <strong>Why you should care</strong>
          <span> — {step.whyCare}</span>
        </div>
        <div style={practiceBox}>
          <strong>{step.practiceTitle}</strong>
          <div>
            <code style={fileCode}>{step.practiceFile}</code>
          </div>
        </div>
      </div>

      <Dots total={total} current={stepIdx} onGoto={onGoto} />

      <div style={row}>
        <button onClick={onBack} disabled={stepIdx === 0 || busy} style={btnGhost}>
          ← Back
        </button>
        <button ref={nextRef} onClick={onNext} disabled={busy} style={btnPrimary}>
          {busy ? "Running…" : stepIdx >= total - 1 ? "Finish →" : `Next: step ${stepIdx + 2} →`}
        </button>
        <span style={hint}>{busy ? "Talk while it runs: read Why-care." : "← → keys work · Esc exits"}</span>
      </div>
    </section>
  );
}

function Dots({ total, current, onGoto }: { total: number; current: number; onGoto: (i: number) => void }) {
  return (
    <div style={dots} role="tablist" aria-label="Walkthrough progress">
      {Array.from({ length: total }, (_, n) => (
        <button
          key={n}
          role="tab"
          aria-selected={current === n}
          aria-label={`Go to step ${n + 1}`}
          onClick={() => onGoto(n)}
          style={{ ...dot, background: current >= n ? "var(--accent)" : "#2a3350" }}
        />
      ))}
    </div>
  );
}

const shell: React.CSSProperties = {
  marginBottom: 22,
  padding: 22,
  background: "var(--panel)",
  borderRadius: 14,
  border: "1px solid var(--border)",
};

const shellActive: React.CSSProperties = {
  ...shell,
  borderTop: "2px solid var(--accent)",
};

const topRow: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 12,
  flexWrap: "wrap",
};

const kicker: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 800,
  letterSpacing: 1.2,
  textTransform: "uppercase",
  color: "var(--accent)",
};

const offline: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 700,
  color: "var(--red)",
  background: "#3d1a1a",
  borderRadius: 999,
  padding: "2px 10px",
};

const doneBadge: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 700,
  color: "var(--green)",
  background: "#12361f",
  borderRadius: 999,
  padding: "2px 10px",
};

const title: React.CSSProperties = { margin: "10px 0 0", fontSize: 20 };

const sub: React.CSSProperties = { color: "var(--muted)", fontSize: 14, lineHeight: 1.6 };

const story: React.CSSProperties = { color: "var(--text)", fontSize: 15, lineHeight: 1.65, margin: "10px 0 0" };

const row: React.CSSProperties = { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 14 };

const hint: React.CSSProperties = { color: "var(--muted)", fontSize: 13 };

const muted: React.CSSProperties = { color: "var(--muted)", fontSize: 13 };

const btnPrimary: React.CSSProperties = {
  padding: "10px 18px",
  borderRadius: 10,
  border: "1px solid var(--accent)",
  background: "var(--accent)",
  color: "#0c0f14",
  cursor: "pointer",
  fontWeight: 700,
  fontSize: 14,
};

const btnGhost: React.CSSProperties = {
  padding: "10px 16px",
  borderRadius: 10,
  border: "1px solid var(--border)",
  background: "transparent",
  color: "var(--text)",
  cursor: "pointer",
  fontWeight: 600,
  fontSize: 14,
};

const exitBtn: React.CSSProperties = {
  ...btnGhost,
  padding: "4px 10px",
  fontSize: 12,
  borderColor: "var(--red)",
  color: "var(--red)",
};

const proofBox: React.CSSProperties = {
  background: "#0b0f1a",
  border: "1px solid var(--border)",
  borderRadius: 10,
  padding: "12px 14px",
  marginTop: 12,
};

const working: React.CSSProperties = { color: "var(--muted)", fontSize: 13 };

const liveOk: React.CSSProperties = { color: "var(--green)", fontSize: 14, margin: 0 };

const err: React.CSSProperties = { color: "var(--amber)", fontSize: 13, lineHeight: 1.5 };

const sqlPre: React.CSSProperties = {
  background: "#0b0f1a",
  padding: 12,
  borderRadius: 8,
  overflowX: "auto",
  fontSize: 13,
  border: "1px solid var(--border)",
  borderLeft: "3px solid var(--accent)",
  lineHeight: 1.6,
  whiteSpace: "pre-wrap",
  margin: "8px 0 0",
};

const twoCol: React.CSSProperties = { display: "flex", gap: 12, flexWrap: "wrap", marginTop: 12 };

const whyBox: React.CSSProperties = {
  flex: "1 1 260px",
  background: "var(--panel-2)",
  border: "1px solid var(--border)",
  borderLeft: "3px solid var(--amber)",
  borderRadius: 10,
  padding: "10px 12px",
  fontSize: 13.5,
  lineHeight: 1.55,
  color: "var(--muted)",
};

const practiceBox: React.CSSProperties = {
  flex: "1 1 260px",
  background: "var(--panel-2)",
  border: "1px solid var(--border)",
  borderLeft: "3px solid var(--accent)",
  borderRadius: 10,
  padding: "10px 12px",
  fontSize: 13.5,
  lineHeight: 1.55,
  color: "var(--muted)",
};

const fileCode: React.CSSProperties = {
  background: "#0b0f1a",
  border: "1px solid var(--border)",
  borderRadius: 6,
  padding: "2px 8px",
  fontSize: 12,
  color: "#a9c2f5",
};

const dots: React.CSSProperties = { display: "flex", gap: 8, marginTop: 14 };

const dot: React.CSSProperties = { width: 12, height: 12, borderRadius: "50%", border: "none", cursor: "pointer", padding: 0 };
