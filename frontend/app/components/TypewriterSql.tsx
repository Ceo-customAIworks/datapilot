"use client";

import { useEffect, useState } from "react";

type Props = { sql: string; speedMs?: number };

/** Typewriter for generated SQL — instant when reduced motion is on. */
export default function TypewriterSql({ sql, speedMs = 12 }: Props) {
  const [n, setN] = useState(sql.length);

  useEffect(() => {
    setN(0);
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setN(sql.length);
      return;
    }
    if (!sql) return;
    let i = 0;
    const id = window.setInterval(() => {
      i += 3;
      if (i >= sql.length) {
        setN(sql.length);
        window.clearInterval(id);
      } else {
        setN(i);
      }
    }, speedMs);
    return () => window.clearInterval(id);
  }, [sql, speedMs]);

  return (
    <pre style={pre} aria-label="Generated SQL">
      {sql.slice(0, n)}
      {n < sql.length && <span style={caret} aria-hidden="true">▍</span>}
    </pre>
  );
}

const pre: React.CSSProperties = {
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

const caret: React.CSSProperties = {
  color: "var(--accent)",
  animation: "pulseDot 1s ease-in-out infinite",
};
