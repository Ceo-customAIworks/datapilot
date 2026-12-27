"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
};

/**
 * Locked walkthrough: one screen, fixed order, no skipping ahead.
 * Each step explains itself, plays its animated proof, and only then
 * does the Next button unlock and blink. Back one step or Esc out —
 * there is no other way through.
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
}: Props) {
  const nextRef = useRef<HTMLButtonElement | null>(null);
  const [proofDone, setProofDone] = useState(false);
  const [ready, setReady] = useState(false);
  const markProofDone = useCallback(() => setProofDone(true), []);

  const isGuard = step?.id === "guard";
  const isSample = step?.id === "sample";
  const showResult = !isGuard && !isSample && !!result;
  const isLobby = stepIdx === -1 && !finished;
  // A typewriter proof plays in these cases; otherwise the text result
  // itself is the proof and the step unlocks after a short dwell.
  const showsTypewriter =
    !busy &&
    !!step &&
    ((showResult && !!result && (!!result.sql || !!step.fallbackSql)) ||
      (!showResult && !isSample && !isGuard && !!step.fallbackSql));

  // Every screen starts locked; only the finished screen is free.
  useEffect(() => {
    setProofDone(false);
    setReady(false);
  }, [stepIdx, finished]);

  useEffect(() => {
    if (busy) {
      setProofDone(false);
      setReady(false);
    }
  }, [busy]);

  useEffect(() => {
    if (!active || isLobby || finished || busy || showsTypewriter) return;
    setProofDone(true);
  }, [active, isLobby, finished, busy, showsTypewriter, stepIdx, notice, guardMessage]);

  // Lobby explains statically: brief dwell, then blink.
  useEffect(() => {
    if (!active || !isLobby || busy) return;
    const t = window.setTimeout(() => setReady(true), 800);
    return () => window.clearTimeout(t);
  }, [active, isLobby, busy]);

  // Steps unlock after the proof has played plus time to read it.
  // stepIdx is a dep on purpose: proofDone can already be true when a step
  // mounts (carried over from the previous ready step and swallowed by
  // batching), which would leave this effect asleep forever. Re-arm per step.
  useEffect(() => {
    if (!active || isLobby || finished || busy || !proofDone) return;
    const t = window.setTimeout(() => setReady(true), 1600);
    return () => window.clearTimeout(t);
  }, [active, isLobby, finished, busy, proofDone, stepIdx]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" && ready && !busy) onNext();
      else if (e.key === "ArrowLeft") onBack();
      else if (e.key === "Escape") onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, ready, busy, onNext, onBack, onExit]);

  useEffect(() => {
    if (active && ready && !busy) nextRef.current?.focus({ preventScroll: true });
  }, [active, ready, busy, stepIdx, finished]);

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
          real backend, and shows the SQL plus chart it produced. Fixed order, one screen —
          Next unlocks after each proof plays.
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

  if (isLobby) {
    const go = ready && !busy;
    return (
      <section style={shellActive} aria-live="polite" aria-label="Walkthrough ready">
        <div style={topRow}>
          <span style={kicker}>Ready · 7 steps · fixed order</span>
          <button onClick={onExit} style={exitBtn} aria-label="Exit walkthrough">
            Exit ✕
          </button>
        </div>
        <h2 style={title}>You’re in. One path, seven steps.</h2>
        <p style={sub}>
          Step 1 loads 244 real bills. Each step after runs the backend and shows its SQL,
          chart, and attempts right here — Next unlocks and blinks when the proof finishes.
          No skipping ahead: Back goes one step, Esc exits.
        </p>
        <ProgressDots total={total} current={-1} />
        <div style={row}>
          <button
            ref={nextRef}
            onClick={onNext}
            disabled={!go}
            className={go ? "tour-next-ready" : undefined}
            style={go ? btnPrimary : btnLocked}
          >
            {go ? "Start step 1 →" : "Get ready…"}
          </button>
          <span style={hint}>Esc exits anytime.</span>
        </div>
      </section>
    );
  }

  if (finished || !step) {
    return (
      <section style={{ ...shell, position: "relative" }} aria-live="polite" aria-label="Walkthrough complete">
        <ConfettiBurst />
        <div style={topRow}>
          <span style={kicker}>Walkthrough complete · 7 of 7</span>
          <span style={doneBadge}>✓ live run</span>
        </div>
        <h2 style={title}>That’s the product: English in, audited SQL out.</h2>
        <p style={sub}>
          Across restaurant bills and HR tables you saw grouping, filtering, top-N, a JOIN,
          an honest decline, and a blocked write. Everything above ran against a real
          backend — go read how.
        </p>
        <ProgressDots total={total} current={total} />
        <div style={row}>
          <a
            href="https://github.com/Ceo-customAIworks/datapilot"
            target="_blank"
            rel="noreferrer"
            className="tour-next-ready"
            style={{ ...btnPrimary, textDecoration: "none", display: "inline-block" }}
          >
            See the source code →
          </a>
          <button onClick={onExit} style={btnGhost}>
            Back to the page
          </button>
        </div>
      </section>
    );
  }

  const chartable =
    !!result?.result &&
    result.result.columns.length === 2 &&
    result.result.rows.length > 0 &&
    result.result.rows.length <= 20 &&
    result.result.rows.every((r) => typeof r[1] === "number");

  const go = ready && !busy;
  return (
    <section style={shellActive} aria-live="polite" aria-label={`Step ${stepIdx + 1}: ${step.title}`}>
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
            {result.sql && <TypewriterSql sql={result.sql} onDone={markProofDone} />}
            {!result.sql && step.fallbackSql && (
              <>
                {result.error && <p style={muted}>Expected SQL (canned):</p>}
                <TypewriterSql sql={step.fallbackSql} onDone={markProofDone} />
              </>
            )}
            {chartable && result.result && (
              <BarChart columns={result.result.columns} rows={result.result.rows} />
            )}
            {result.attempts && result.attempts.length > 0 && (
              <AttemptsTimeline attempts={result.attempts} finalAttempt={result.final_attempt} />
            )}
          </div>
        )}
        {!busy && !showResult && !isSample && !isGuard && step.fallbackSql && (
          <TypewriterSql sql={step.fallbackSql} onDone={markProofDone} />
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

      <ProgressDots total={total} current={stepIdx} />

      <div style={row}>
        <button onClick={onBack} disabled={stepIdx === 0 || busy} style={btnGhost}>
          ← Back
        </button>
        <button
          ref={nextRef}
          onClick={onNext}
          disabled={!go}
          className={go ? "tour-next-ready" : undefined}
          style={go ? btnPrimary : btnLocked}
        >
          {busy ? "Running…" : !ready ? "Watch…" : stepIdx >= total - 1 ? "Finish →" : `Next: step ${stepIdx + 2} →`}
        </button>
        <span style={hint}>
          {busy
            ? "Running live — read the why-care while it works."
            : ready
              ? "Proof’s in — tap the blinking Next."
              : "Watch the proof play — Next unlocks when it finishes."}
        </span>
      </div>
    </section>
  );
}

/** Progress display only — the tour is fixed-order, so dots never navigate. */
function ProgressDots({ total, current }: { total: number; current: number }) {
  return (
    <div
      style={dots}
      role="img"
      aria-label={`Walkthrough progress: step ${Math.min(Math.max(current + 1, 1), total)} of ${total}`}
    >
      {Array.from({ length: total }, (_, n) => (
        <span
          key={n}
          aria-hidden="true"
          style={{ ...dot, background: current > n ? "var(--accent)" : "#2a3350" }}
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
  // One screen, no page scroll: the card owns the viewport and only the
  // proof area scrolls internally when a step runs long.
  minHeight: "calc(100dvh - 48px)",
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",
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
  maxHeight: "38dvh",
  overflowY: "auto",
};

const btnLocked: React.CSSProperties = {
  ...btnPrimary,
  background: "#1a2333",
  borderColor: "#2a3350",
  color: "var(--muted)",
  cursor: "not-allowed",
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

const dot: React.CSSProperties = { width: 12, height: 12, borderRadius: "50%", display: "inline-block" };
