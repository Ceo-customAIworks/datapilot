import type { Attempt } from "./types";
import { fmtSecs } from "../lib/format";

type Props = { attempts: Attempt[]; finalAttempt?: number };

function colorFor(s?: string): string {
  return s === "ok"
    ? "var(--green)"
    : s === "error"
      ? "var(--red)"
      : s === "cannot_answer"
        ? "var(--amber)"
        : "var(--muted)";
}

/** Stepper showing every agent attempt: status, model, latency, error/SQL. */
export default function AttemptsTimeline({ attempts, finalAttempt }: Props) {
  return (
    <div style={{ marginTop: 16 }}>
      <p style={hint}>Agent attempts ({finalAttempt ?? attempts.length} total)</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {attempts.map((a, i) => (
          <div key={i} className="fade-up lift" style={{ ...row, animationDelay: `${i * 80}ms` }}>
            <span style={{ ...dot, background: colorFor(a.status) }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 700 }}>
                Attempt {i + 1} · {a.status ?? "done"}
                {a.model && <span style={dim}> · {a.model}</span>}
                {fmtSecs(a.latency_ms) && <span style={dim}> · {fmtSecs(a.latency_ms)}</span>}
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

const hint: React.CSSProperties = { color: "var(--muted)", fontSize: 14, lineHeight: 1.55 };

const dim: React.CSSProperties = { color: "var(--muted)", fontWeight: 400 };

const row: React.CSSProperties = {
  display: "flex",
  gap: 10,
  padding: "10px 12px",
  background: "var(--panel-2)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  alignItems: "flex-start",
};

const dot: React.CSSProperties = {
  width: 9,
  height: 9,
  borderRadius: "50%",
  marginTop: 5,
  flexShrink: 0,
};
