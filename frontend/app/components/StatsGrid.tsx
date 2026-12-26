import CountUp from "./CountUp";

type Props = { tablesCount: number | null };

/** Four headline numbers: live table count plus project proof points. */
export default function StatsGrid({ tablesCount }: Props) {
  return (
    <div className="fade-up" style={{ ...grid, animationDelay: "90ms" }}>
      <div className="lift" style={card}>
        <div style={value}>{tablesCount == null ? "—" : <CountUp value={tablesCount} />}</div>
        <div style={label}>Tables loaded</div>
      </div>
      <div className="lift" style={card}>
        <div style={value}>62</div>
        <div style={label}>Backend tests · pytest + CI</div>
      </div>
      <div className="lift" style={card}>
        <div style={value}>≤ 3</div>
        <div style={label}>Self-repair attempts</div>
      </div>
      <div className="lift" style={card}>
        <div style={value}>read-only</div>
        <div style={label}>Write guard</div>
      </div>
    </div>
  );
}

const grid: React.CSSProperties = { display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 22 };

const card: React.CSSProperties = {
  flex: "1 1 160px",
  background: "var(--panel)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  padding: "14px 16px",
};

const value: React.CSSProperties = { fontSize: 21, fontWeight: 800 };

const label: React.CSSProperties = { fontSize: 12, color: "var(--muted)", marginTop: 4 };
