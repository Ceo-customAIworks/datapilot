const BOXES = Array.from({ length: 16 }, (_, i) => ({
  x: 28 + (i % 4) * 34,
  y: 78 + Math.floor(i / 4) * 30,
  delay: 0.15 + i * 0.07,
}));

/**
 * The core argument, drawn: hardcoded templates multiply with every new
 * column, table, and phrasing — one schema briefing generalizes to all of them.
 */
export default function WhyNotHardcoded() {
  return (
    <section className="fade-up lift" style={card} aria-label="Why not just hardcode the answers">
      <h2 style={h2}>Why not just hardcode the answers?</h2>
      <p style={hint}>
        Five fixed questions? Hardcoding wins — cheaper, deterministic, no key needed.
        But question six always arrives, in phrasing you never predicted, against
        columns you have never seen. Templates multiply; a briefing generalizes.
      </p>
      <svg
        viewBox="0 0 600 300"
        role="img"
        aria-label="Diagram: hardcoded templates explode combinatorially while one schema briefing answers any question"
        style={{ width: "100%", marginTop: 12 }}
      >
        {/* left: template explosion */}
        <rect x="8" y="8" width="272" height="284" rx="12" fill="#1a1016" stroke="var(--red)" strokeOpacity="0.45" />
        <text x="144" y="34" textAnchor="middle" fill="var(--red)" fontSize="13" fontWeight="800">
          Hardcoded templates
        </text>
        {BOXES.map((b, i) => (
          <rect
            key={i}
            className="pop-in"
            x={b.x}
            y={b.y}
            width="26"
            height="20"
            rx="4"
            fill="#3d1a1a"
            stroke="var(--red)"
            strokeOpacity="0.5"
            style={{ animationDelay: `${b.delay}s` }}
          />
        ))}
        <text x="144" y="222" textAnchor="middle" fill="#9aa5b8" fontSize="12">
          5 questions × 7 columns × 3 tables
        </text>
        <text x="144" y="240" textAnchor="middle" fill="#9aa5b8" fontSize="12">
          × every phrasing (“top 5”, “highest first”…)
        </text>
        <text x="144" y="270" textAnchor="middle" fill="var(--red)" fontSize="15" fontWeight="800">
          = ∞ templates to maintain
        </text>

        {/* center: vs */}
        <text x="300" y="155" textAnchor="middle" fill="#9aa5b8" fontSize="15" fontWeight="800">
          vs
        </text>

        {/* right: one briefing */}
        <rect x="320" y="8" width="272" height="284" rx="12" fill="#0e1a17" stroke="var(--green)" strokeOpacity="0.45" />
        <text x="456" y="34" textAnchor="middle" fill="var(--green)" fontSize="13" fontWeight="800">
          DataPilot
        </text>
        <g className="pop-in" style={{ animationDelay: "0.3s" }}>
          <rect x="396" y="70" width="120" height="76" rx="8" fill="#12361f" stroke="var(--green)" />
          <text x="456" y="96" textAnchor="middle" fill="#eceef4" fontSize="12" fontWeight="700">
            schema briefing
          </text>
          <text x="456" y="114" textAnchor="middle" fill="#9aa5b8" fontSize="11">
            columns · types
          </text>
          <text x="456" y="130" textAnchor="middle" fill="#9aa5b8" fontSize="11">
            rows · samples
          </text>
        </g>
        <line className="flow-line" x1="456" y1="152" x2="456" y2="182" stroke="var(--green)" strokeWidth="2.5" />
        <polygon points="450,182 462,182 456,192" fill="var(--green)" />
        <g className="pop-in" style={{ animationDelay: "0.9s" }}>
          <rect x="376" y="196" width="160" height="40" rx="20" fill="var(--accent)" />
          <text x="456" y="221" textAnchor="middle" fill="#0c0f14" fontSize="13" fontWeight="800">
            ✓ any question
          </text>
        </g>
        <text x="456" y="270" textAnchor="middle" fill="var(--green)" fontSize="15" fontWeight="800">
          = zero code changes
        </text>
      </svg>
      <div style={takeaways}>
        <div style={takeaway}>
          <strong>Code handles everything predictable</strong>
          <span> — parsing, guarding, executing, auditing. Five of the six pipeline stages are deterministic.</span>
        </div>
        <div style={takeaway}>
          <strong>The AI handles the one thing code can&apos;t enumerate</strong>
          <span> — what the user will ask next. New CSV, new columns, new phrasing: just a new briefing.</span>
        </div>
      </div>
    </section>
  );
}

const card: React.CSSProperties = {
  marginBottom: 22,
  padding: 22,
  background: "var(--panel)",
  borderRadius: 14,
  border: "1px solid var(--border)",
};

const h2: React.CSSProperties = { marginTop: 0, fontSize: 17, marginBottom: 8 };

const hint: React.CSSProperties = { color: "var(--muted)", fontSize: 14, lineHeight: 1.6 };

const takeaways: React.CSSProperties = { display: "flex", gap: 12, flexWrap: "wrap", marginTop: 14 };

const takeaway: React.CSSProperties = {
  flex: "1 1 260px",
  background: "var(--panel-2)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  padding: "12px 14px",
  fontSize: 14,
  lineHeight: 1.55,
  color: "var(--muted)",
};
