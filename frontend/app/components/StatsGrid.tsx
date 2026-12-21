type Props = { tablesCount: number | null };

/** Four headline numbers: live table count plus project proof points. */
export default function StatsGrid({ tablesCount }: Props) {
  const stats = [
    { k: "Tables loaded", v: tablesCount == null ? "—" : String(tablesCount) },
    { k: "Tests passing", v: "14 / 14" },
    { k: "Self-repair", v: "≤ 3 attempts" },
    { k: "Write guard", v: "read-only" },
  ];
  return (
    <div className="fade-up" style={{ ...grid, animationDelay: "90ms" }}>
      {stats.map((s) => (
        <div key={s.k} className="lift" style={card}>
          <div style={value}>{s.v}</div>
          <div style={label}>{s.k}</div>
        </div>
      ))}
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
