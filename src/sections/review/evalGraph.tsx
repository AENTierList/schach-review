import { CLASSIFICATION_COLORS } from "@/constants";
import { MoveClassification } from "@/types/enums";
import { Box } from "@mui/material";
import { useMemo, useRef } from "react";
import { ReviewMove } from "@/lib/review/types";
import { tx } from "@/lib/i18n";

const MARKED = new Set([
  MoveClassification.Brilliant,
  MoveClassification.Great,
  MoveClassification.Miss,
  MoveClassification.Mistake,
  MoveClassification.Blunder,
]);

interface Props {
  winCurve: number[];
  moves: ReviewMove[];
  height?: number;
  /** aktueller Halbzug (0 = Start) */
  current?: number;
  onSelect?: (ply: number) => void;
}

/** Verlauf der Gewinnchance über die Partie, mit Markierungen für besondere Züge. */
export default function EvalGraph({
  winCurve,
  moves,
  height = 72,
  current,
  onSelect,
}: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const W = 1000;
  const n = Math.max(1, winCurve.length - 1);
  const x = (i: number) => (i / n) * W;
  const y = (w: number) =>
    height - (Math.max(0, Math.min(100, w)) / 100) * height;

  const path = useMemo(() => {
    const pts = winCurve.map((w, i) => `${x(i).toFixed(1)},${y(w).toFixed(1)}`);
    return `M0,${height} L${pts.join(" L")} L${W},${height} Z`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [winCurve, height]);

  const pick = (clientX: number) => {
    if (!onSelect || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const ply = Math.round(((clientX - r.left) / r.width) * n);
    onSelect(Math.max(0, Math.min(n, ply)));
  };

  return (
    <Box
      sx={{
        borderRadius: 1.5,
        overflow: "hidden",
        backgroundColor: "#3c3a37",
        cursor: onSelect ? "pointer" : "default",
      }}
      onPointerDown={(e) => pick(e.clientX)}
      onPointerMove={(e) => e.buttons && pick(e.clientX)}
    >
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${height}`}
        preserveAspectRatio="none"
        width="100%"
        height={height}
        style={{ display: "block" }}
        role="img"
        aria-label={tx("Bewertungsverlauf", "Evaluation graph")}
      >
        <path d={path} fill="#f1f1f1" />
        <line
          x1={0}
          x2={W}
          y1={height / 2}
          y2={height / 2}
          stroke="#8a8784"
          strokeWidth={1}
          strokeDasharray="6 6"
          vectorEffect="non-scaling-stroke"
        />
        {current !== undefined && (
          <line
            x1={x(current)}
            x2={x(current)}
            y1={0}
            y2={height}
            stroke="#5596f2"
            strokeWidth={2.5}
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      {/* Punkte als HTML, damit sie bei preserveAspectRatio=none rund bleiben */}
      <Box position="relative" height={0}>
        {moves.map((m) =>
          m.classification && MARKED.has(m.classification) ? (
            <Box
              key={m.ply}
              sx={{
                position: "absolute",
                left: `${(m.ply / n) * 100}%`,
                top: -height + y(m.winAfter) - 4,
                width: 8,
                height: 8,
                ml: "-4px",
                borderRadius: "50%",
                backgroundColor: CLASSIFICATION_COLORS[m.classification],
                border: "1.5px solid #262421",
                pointerEvents: "none",
              }}
            />
          ) : null
        )}
      </Box>
    </Box>
  );
}
