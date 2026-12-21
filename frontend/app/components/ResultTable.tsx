import { fmtCell } from "../lib/format";

type Props = {
  columns: string[];
  rows: unknown[][];
  truncated?: boolean;
  limit?: number;
};

/** Scrollable result grid with row counts and server-truncation notes. */
export default function ResultTable({ columns, rows, truncated, limit = 50 }: Props) {
  const shown = rows.slice(0, limit);
  return (
    <div style={{ overflowX: "auto", marginTop: 12 }}>
      <p style={hint}>
        {rows.length} row{rows.length === 1 ? "" : "s"}
        {rows.length > shown.length && ` (showing first ${shown.length})`}
        {truncated && " · truncated at server limit"}
      </p>
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c} style={th}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j} style={td}>{fmtCell(cell)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const hint: React.CSSProperties = { color: "var(--muted)", fontSize: 14, lineHeight: 1.55 };

const th: React.CSSProperties = {
  textAlign: "left",
  padding: "8px 12px",
  borderBottom: "1px solid #333c56",
  color: "var(--muted)",
  fontSize: 13,
};

const td: React.CSSProperties = { padding: "8px 12px", borderBottom: "1px solid #1e2436", fontSize: 14 };
