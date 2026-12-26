export type FlowStage = {
  n: number;
  short: string;
  title: string;
  kind: "ai" | "code";
};

type Props = {
  stages: FlowStage[];
  active: number;
  touched: boolean[];
  onSelect: (idx: number) => void;
};

const W = 660;
const nodeX = (i: number) => 55 + i * 110;

/**
 * Animated, clickable map of the six pipeline stages. Amber nodes are the
 * fuzzy AI steps; teal nodes are deterministic code. Clicking a node opens
 * its detail card below — the diagram and the detail stay in sync.
 */
export default function FlowDiagram({ stages, active, touched, onSelect }: Props) {
  return (
    <svg
      viewBox={`0 0 ${W} 168`}
      role="group"
      aria-label="Pipeline flow diagram, click a stage to inspect it"
      style={{ width: "100%", marginBottom: 4 }}
    >
      {stages.slice(0, -1).map((_, i) => (
        <g key={`edge-${i}`}>
          <line
            className="flow-line"
            x1={nodeX(i) + 24}
            y1="62"
            x2={nodeX(i + 1) - 24}
            y2="62"
            stroke={i < active ? "var(--accent)" : "#3b4a6e"}
            strokeWidth="2.5"
          />
          <polygon
            points={`${nodeX(i + 1) - 26},56 ${nodeX(i + 1) - 26},68 ${nodeX(i + 1) - 18},62`}
            fill={i < active ? "var(--accent)" : "#3b4a6e"}
          />
        </g>
      ))}
      {stages.map((s, i) => {
        const isActive = i === active;
        const ring = s.kind === "ai" ? "var(--amber)" : "var(--accent)";
        return (
          <g
            key={s.n}
            className="pop-in flow-node"
            role="button"
            tabIndex={0}
            aria-label={`Stage ${s.n}: ${s.title}${touched[i] ? " (ran in your last question)" : ""}`}
            onClick={() => onSelect(i)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(i); } }}
            style={{ animationDelay: `${i * 0.08}s`, cursor: "pointer" }}
          >
            <title>{`Stage ${s.n}: ${s.title}`}</title>
            {isActive && (
              <circle className="node-pulse" cx={nodeX(i)} cy="62" r="26" fill="none" stroke={ring} strokeWidth="2" />
            )}
            <circle
              cx={nodeX(i)}
              cy="62"
              r="22"
              fill={isActive ? "#0b0f1a" : "var(--panel-2)"}
              stroke={ring}
              strokeWidth={isActive ? 3 : 1.5}
            />
            <text x={nodeX(i)} y="67" textAnchor="middle" fill="var(--text)" fontSize="13" fontWeight="800">
              {s.n}
            </text>
            {touched[i] && (
              <circle cx={nodeX(i) + 16} cy="44" r="8" fill="var(--green)" />
            )}
            {touched[i] && (
              <text x={nodeX(i) + 16} y="48" textAnchor="middle" fill="#0c0f14" fontSize="10" fontWeight="800">
                ✓
              </text>
            )}
            <text
              x={nodeX(i)}
              y="102"
              textAnchor="middle"
              fill={isActive ? "var(--text)" : "var(--muted)"}
              fontSize="11.5"
              fontWeight={isActive ? 800 : 600}
            >
              {s.short}
            </text>
            <text x={nodeX(i)} y="118" textAnchor="middle" fill={s.kind === "ai" ? "var(--amber)" : "var(--accent)"} fontSize="10">
              {s.kind === "ai" ? "AI step" : "code"}
            </text>
          </g>
        );
      })}
      <text x="14" y="152" fill="var(--muted)" fontSize="11">
        <tspan fill="var(--amber)">●</tspan> fuzzy AI step
        <tspan dx="12" fill="var(--accent)">●</tspan> deterministic code
        <tspan dx="12" fill="var(--green)">●</tspan> ran in your last question
      </text>
    </svg>
  );
}
