"use client";

const PIECES = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: (i % 14) * 0.06,
  color: ["var(--accent)", "var(--amber)", "var(--green)", "#7ea6f8"][i % 4],
  size: 6 + ((i * 7) % 6),
}));

/** Zero-dependency confetti burst for the tour finale. */
export default function ConfettiBurst() {
  return (
    <div style={wrap} aria-hidden="true">
      {PIECES.map((p, i) => (
        <span
          key={i}
          className="confetti-fall"
          style={{
            left: `${p.left}%`,
            background: p.color,
            width: p.size,
            height: p.size * 0.6,
            animationDelay: `${p.delay}s`,
          }}
        />
      ))}
    </div>
  );
}

const wrap: React.CSSProperties = {
  position: "absolute",
  inset: 0,
  overflow: "hidden",
  pointerEvents: "none",
  borderRadius: 14,
};
