type Props = {
  backendOk: boolean | null;
  onDemo: () => void;
  onHow: () => void;
  apiUrl: string;
};

const STORY = [
  {
    tag: "What it is",
    color: "var(--accent)",
    text: "Plain English in, audited SQL out. The agent writes the query, runs it against your CSVs, and shows you the SQL, the result, and every step it took.",
  },
  {
    tag: "Why it matters",
    color: "var(--amber)",
    text: "Ad-hoc questions can't be hardcoded. Every new column, table, and phrasing would need a new template — so instead of enumerating answers, this briefs the model on your schema and lets it generalize.",
  },
  {
    tag: "What's innovative",
    color: "var(--green)",
    text: "A hybrid, not AI-everything. The model does only the fuzzy part — language to SQL — while deterministic code parses, guards, executes, repairs, and audits. One fuzzy step, five verifiable ones.",
  },
];

/** Brand, status pill, the 10-second story, and entry-point actions. */
export default function Hero({ backendOk, onDemo, onHow, apiUrl }: Props) {
  return (
    <header style={{ position: "relative", marginBottom: 26 }}>
      <div style={{ position: "relative" }}>
        <div style={row}>
          <span style={logo}>
            DataPilot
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
                ? "backend offline — run `./run.sh` or `make dev`"
                : "checking backend…"}
          </span>
        </div>
        <p style={sub}>
          Ask your CSVs anything. A self-correcting agent writes the SQL, runs it, fixes
          its own mistakes — and shows you every step.
        </p>
        <div style={story}>
          {STORY.map((s, i) => (
            <div key={s.tag} className="fade-up" style={{ ...storyCard, animationDelay: `${i * 90}ms` }}>
              <div style={{ ...storyTag, color: s.color }}>{s.tag}</div>
              <p style={storyText}>{s.text}</p>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
          <button onClick={onDemo} style={btnPrimary}>Start the guided tour</button>
          <button onClick={onHow} style={btnGhost}>See how it works</button>
          <a style={{ ...btnGhost, textDecoration: "none" }} href={`${apiUrl}/docs`} target="_blank" rel="noreferrer">
            API docs
          </a>
        </div>
      </div>
    </header>
  );
}

const row: React.CSSProperties = { display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" };

const logo: React.CSSProperties = {
  fontWeight: 800,
  fontSize: 44,
  letterSpacing: -1.5,
  background: "linear-gradient(120deg, var(--text) 30%, var(--accent) 100%)",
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

const sub: React.CSSProperties = {
  opacity: 0.85,
  marginTop: 10,
  lineHeight: 1.6,
  fontSize: 17,
  maxWidth: 680,
};

const story: React.CSSProperties = {
  display: "flex",
  gap: 12,
  flexWrap: "wrap",
  marginTop: 16,
};

const storyCard: React.CSSProperties = {
  flex: "1 1 240px",
  background: "var(--panel)",
  border: "1px solid var(--border)",
  borderLeft: "3px solid var(--accent)",
  borderRadius: 12,
  padding: "12px 14px",
};

const storyTag: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 800,
  letterSpacing: 1.2,
  textTransform: "uppercase",
};

const storyText: React.CSSProperties = {
  color: "var(--text)",
  fontSize: 14,
  lineHeight: 1.6,
  margin: "6px 0 0",
};

const btnPrimary: React.CSSProperties = {
  padding: "10px 20px",
  borderRadius: 10,
  border: "1px solid var(--accent)",
  background: "var(--accent)",
  color: "#0c0f14",
  cursor: "pointer",
  fontWeight: 700,
  fontSize: 14,
};

const btnGhost: React.CSSProperties = {
  padding: "10px 20px",
  borderRadius: 10,
  border: "1px solid var(--border)",
  background: "transparent",
  color: "var(--text)",
  cursor: "pointer",
  fontWeight: 600,
  fontSize: 14,
};
