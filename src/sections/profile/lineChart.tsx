import { COLORS } from "@/sections/appShell/theme";
import { Box, Typography } from "@mui/material";
import { useElementWidth } from "@/sections/review/useElementWidth";
import { useMemo, useRef, useState } from "react";
import { locale, tx } from "@/lib/i18n";

export interface ChartPoint {
  t: number;
  v: number;
}

const dateText = (t: number) =>
  new Date(t).toLocaleDateString(locale(), {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });

/**
 * Schlichtes Liniendiagramm (SVG) mit Fläche, Min/Max und Antippen für Einzelwerte.
 */
export default function LineChart({
  points,
  color = COLORS.green,
  height = 150,
  format = (v: number) => String(Math.round(v)),
  emptyText = tx("Noch keine Daten", "No data yet"),
  testId,
}: {
  points: ChartPoint[];
  color?: string;
  height?: number;
  format?: (v: number) => string;
  emptyText?: string;
  testId?: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const W = Math.max(200, useElementWidth(boxRef, 340));
  const H = height;
  const PAD = { l: 6, r: 6, t: 14, b: 16 };
  const [active, setActive] = useState<number | null>(null);

  const geo = useMemo(() => {
    if (points.length < 2) return null;
    const vs = points.map((p) => p.v);
    let min = Math.min(...vs);
    let max = Math.max(...vs);
    if (max - min < 10) {
      min -= 5;
      max += 5;
    }
    const t0 = points[0].t;
    const t1 = points[points.length - 1].t;
    const x = (i: number, t: number) =>
      PAD.l +
      (t1 > t0
        ? ((t - t0) / (t1 - t0)) * (W - PAD.l - PAD.r)
        : (i / (points.length - 1)) * (W - PAD.l - PAD.r));
    const y = (v: number) =>
      PAD.t + (1 - (v - min) / (max - min)) * (H - PAD.t - PAD.b);
    const xy = points.map((p, i) => [x(i, p.t), y(p.v)] as const);
    const line = xy
      .map(([a, b], i) => `${i ? "L" : "M"}${a.toFixed(1)} ${b.toFixed(1)}`)
      .join(" ");
    const area = `${line} L${xy[xy.length - 1][0].toFixed(1)} ${H - PAD.b} L${xy[0][0].toFixed(1)} ${H - PAD.b} Z`;
    const maxI = vs.indexOf(Math.max(...vs));
    const minI = vs.indexOf(Math.min(...vs));
    return { xy, line, area, maxI, minI };
  }, [points, W, H, PAD.b, PAD.l, PAD.r, PAD.t]);

  if (!geo) {
    return (
      <Box
        ref={boxRef}
        height={H}
        display="grid"
        sx={{ placeItems: "center" }}
        data-testid={testId}
      >
        <Typography variant="body2" color="text.secondary">
          {emptyText}
        </Typography>
      </Box>
    );
  }

  const pick = (clientX: number, rect: DOMRect) => {
    const rel = ((clientX - rect.left) / rect.width) * W;
    let best = 0;
    geo.xy.forEach(([px], i) => {
      if (Math.abs(px - rel) < Math.abs(geo.xy[best][0] - rel)) best = i;
    });
    setActive(best);
  };

  const shown = active ?? points.length - 1;
  const gradId = `grad-${color.replace("#", "")}`;

  return (
    <Box position="relative" data-testid={testId} ref={boxRef}>
      <Box
        display="flex"
        justifyContent="space-between"
        alignItems="baseline"
        mb={0.5}
      >
        <Typography fontWeight={800} fontSize={20}>
          {format(points[shown].v)}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {dateText(points[shown].t)}
        </Typography>
      </Box>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height={H}
        style={{ display: "block", touchAction: "pan-y" }}
        onPointerDown={(e) =>
          pick(e.clientX, e.currentTarget.getBoundingClientRect())
        }
        onPointerMove={(e) =>
          e.buttons && pick(e.clientX, e.currentTarget.getBoundingClientRect())
        }
        onPointerLeave={() => setActive(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.35} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <path d={geo.area} fill={`url(#${gradId})`} />
        <path
          d={geo.line}
          fill="none"
          stroke={color}
          strokeWidth={2.2}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          pathLength={1}
          style={{
            strokeDasharray: 1,
            strokeDashoffset: 1,
            animation: "drawLine 0.9s ease-out forwards",
          }}
        />
        {[geo.maxI, geo.minI].map((i, k) => (
          <text
            key={k}
            x={Math.min(Math.max(geo.xy[i][0], 18), W - 18)}
            y={k === 0 ? geo.xy[i][1] - 4 : Math.min(geo.xy[i][1] + 12, H - 2)}
            fill={COLORS.textMuted}
            fontSize={10}
            textAnchor="middle"
          >
            {format(points[i].v)}
          </text>
        ))}
        <circle
          cx={geo.xy[shown][0]}
          cy={geo.xy[shown][1]}
          r={4}
          fill="#fff"
          stroke={color}
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
        <style>{"@keyframes drawLine { to { stroke-dashoffset: 0; } }"}</style>
      </svg>
      <Box display="flex" justifyContent="space-between">
        <Typography fontSize={10.5} color="text.secondary">
          {dateText(points[0].t)}
        </Typography>
        <Typography fontSize={10.5} color="text.secondary">
          {dateText(points[points.length - 1].t)}
        </Typography>
      </Box>
    </Box>
  );
}
