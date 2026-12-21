type Props = {
  backendOk: boolean | null;
  onDemo: () => void;
  onHow: () => void;
  apiUrl: string;
};

/** Animated hero: brand, status pill, and entry-point actions. */
export default function Hero({ backendOk, onDemo, onHow, apiUrl }: Props) {
  return (
    <header style={{ position: "relative", marginBottom: 26 }}>
      <div className="orb" style={{ width: 300, height: 300, left: -90, top: -110, background: "#5b8cff" }} />
      <div className="orb" style={{ width: 260, height: 260, right: -60, top: -90, background: "#9d7bff", animationDelay: "2s" }} />
      <div className="fade-up" style={{ position: "relative" }}>
        <div style={row}>
          <span style={logo}>
            Data<span style={gradient}>Pilot</span>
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
                ? "backend offline — run `make dev`"
                : "checking backend…"}
          </span>
        </div>
        <p style={sub}>
          Ask your CSVs anything. A self-correcting agent writes the SQL, runs it, fixes
          its own mistakes — and shows you every step.
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
          <button onClick={onDemo} style={btnPrimary}>Run the 60-sec demo</button>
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

const logo: React.CSSProperties = { fontWeight: 800, fontSize: 44, letterSpacing: -1.5 };

const gradient: React.CSSProperties = {
  background: "linear-gradient(90deg, #7ea6f8, #c4a7ff)",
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
  opacity: 0.75,
  marginTop: 10,
  lineHeight: 1.6,
  fontSize: 17,
  maxWidth: 640,
};

const btnPrimary: React.CSSProperties = {
  padding: "10px 20px",
  borderRadius: 10,
  border: "none",
  background: "linear-gradient(90deg, var(--accent), var(--accent-2))",
  color: "#fff",
  cursor: "pointer",
  fontWeight: 700,
  fontSize: 14,
};

const btnGhost: React.CSSProperties = {
  padding: "10px 20px",
  borderRadius: 10,
  border: "1px solid #3b4a6e",
  background: "transparent",
  color: "#a9c2f5",
  cursor: "pointer",
  fontWeight: 600,
  fontSize: 14,
};
