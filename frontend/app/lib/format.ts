/** Shared formatting helpers for result display. */
export function fmtCell(v: unknown): string {
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : v.toFixed(2);
  return String(v);
}

export function fmtSecs(ms?: number): string | null {
  return ms == null ? null : `${(ms / 1000).toFixed(1)}s`;
}
