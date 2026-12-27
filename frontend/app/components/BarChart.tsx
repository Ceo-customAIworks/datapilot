import { fmtCell } from "../lib/format";

type Props = { columns: string[]; rows: unknown[][] };

/** Animated horizontal bars for two-column (label, numeric) results. */
export default function BarChart({ columns, rows }: Props) {
  const values = rows.map((r) => Number(r[1]));
  const max = Math.max(...values.map(Math.abs), 0) || 1;
  return (
    <div style={{ marginTop: 8 }}>
      <p style={hint}>
        Auto-chart · {columns[1]} by {columns[0]}
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {rows.map((row, i) => {
          const v = Number(row[1]);
          const width = Math.max(0, Math.min(100, (Math.abs(v) / max) * 100));
          return (
            <div key={i} className="fade-up" style={{ animationDelay: `${i * 60}ms` }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                <span style={{ color: "var(--muted)" }}>{fmtCell(row[0])}</span>
                <strong>{fmtCell(row[1])}</strong>
              </div>
              <div style={track}>
                <div
                  className="bar-fill"
                  style={{ ...fill, width: `${width}%`, animationDelay: `${i * 60}ms` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const hint: React.CSSProperties = { color: "var(--muted)", fontSize: 14, lineHeight: 1.55 };

const track: React.CSSProperties = {
  height: 10,
  borderRadius: 999,
  background: "#0f1420",
  border: "1px solid var(--border)",
  overflow: "hidden",
  marginTop: 4,
};

const fill: React.CSSProperties = {
  height: "100%",
  borderRadius: 999,
  background: "var(--accent)",
};
