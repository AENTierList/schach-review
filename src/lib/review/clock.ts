/** Uhrzeiten aus der PGN ([%clk h:mm:ss]) → Bedenkzeit je Halbzug. */

export interface ClockData {
  /** Grundzeit in Sekunden (null bei Fernschach/unbekannt) */
  base: number | null;
  inc: number;
  /** Bedenkzeit je Halbzug in Sekunden (Index = Halbzug - 1) */
  spent: (number | null)[];
  /** Restzeit nach dem Halbzug in Sekunden */
  remaining: (number | null)[];
}

const CLK_RE = /\[%clk\s+(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)\]/g;

export const parseTimeControl = (
  tc?: string
): { base: number | null; inc: number } => {
  if (!tc || tc === "-" || tc.includes("/")) return { base: null, inc: 0 };
  const [b, i] = tc.split("+").map(Number);
  return Number.isFinite(b) && b > 0
    ? { base: b, inc: Number.isFinite(i) ? i : 0 }
    : { base: null, inc: 0 };
};

export const extractClocks = (
  pgn: string,
  plies: number,
  timeControl?: string
): ClockData | null => {
  const { base, inc } = parseTimeControl(timeControl);
  // nur der Zugteil (Header können keine %clk enthalten, aber sicher ist sicher)
  const body = pgn.replace(/^\s*(\[[^\]]*\]\s*)+/, "");
  const clocks = [...body.matchAll(CLK_RE)].map(
    (m) => Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
  );
  if (clocks.length < plies || plies === 0 || base === null) return null;
  const remaining = clocks.slice(0, plies);
  const spent = remaining.map((r, i) => {
    const prev = i >= 2 ? remaining[i - 2] : base;
    const s = prev - r + (i >= 2 || inc ? inc : 0);
    return Math.max(0, Math.round(s * 10) / 10);
  });
  return { base, inc, spent, remaining };
};

/** 75 → „1:15 min“, 8.4 → „8 s“ */
export const formatSeconds = (s: number): string => {
  if (s < 60) return `${s < 10 ? Math.round(s * 10) / 10 : Math.round(s)} s`;
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  return `${m}:${String(r).padStart(2, "0")} min`;
};

export const median = (xs: number[]): number => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};
