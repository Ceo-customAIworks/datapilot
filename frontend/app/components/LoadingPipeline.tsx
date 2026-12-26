const STEPS = ["Reading schema", "Writing SQL", "Running guard", "Executing query"];

/**
 * What the agent is doing *right now*, staged for humans.
 * Steps reveal in sequence while the request is in flight —
 * a loading state that teaches the pipeline instead of hiding it.
 * Timed to the ~1-3s live /ask latency, not wall-clock accurate.
 */
export default function LoadingPipeline() {
  return (
    <div style={wrap} aria-label="Agent working">
      {STEPS.map((label, i) => (
        <div key={label} className="fade-up" style={{ ...step, animationDelay: `${i * 0.35}s` }}>
          <span
            className="live-dot"
            style={{ color: "var(--accent)", animationDelay: `${i * 0.35}s` }}
          />
          <span style={{ fontSize: 13 }}>{label}…</span>
        </div>
      ))}
    </div>
  );
}

const wrap: React.CSSProperties = {
  display: "flex",
  gap: 18,
  flexWrap: "wrap",
  padding: "14px 4px 2px",
};

const step: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  color: "var(--muted)",
};
