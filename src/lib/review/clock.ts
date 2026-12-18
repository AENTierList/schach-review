import { decSep } from "@/lib/i18n";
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
    return Math.max(0, Math.round(s * 100) / 100);
  });
  return { base, inc, spent, remaining };
};

/** Zahl mit deutschem Komma und höchstens `digits` Nachkommastellen */
const de = (x: number, digits: number): string =>
  x
    .toFixed(digits)
    .replace(/\.?0+$/, "")
    .replace(".", decSep()) || "0";

/**
 * Bedenkzeit genau anzeigen (Bullet: 0,4 s statt „0 s“).
 * 0.43 → „0,43 s“, 3.4 → „3,4 s“, 12.3 → „12,3 s“, 75 → „1:15 min“
 */
export const formatSeconds = (s: number): string => {
  if (s < 1) return `${de(s, 2)} s`;
  if (s < 60) return `${de(s, 1)} s`;
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  return `${m}:${String(r).padStart(2, "0")} min`;
};

/**
 * Lichess schreibt %clk nur sekundengenau in die PGN, liefert aber per API
 * (clocks=true) die Restzeit je Halbzug in Hundertstelsekunden. Damit
 * ersetzen wir die %clk-Werte, damit Bullet-Zugzeiten exakt sind.
 */
export const withPreciseClocks = (pgn: string, centis?: number[]): string => {
  if (!centis?.length) return pgn;
  const found = [...pgn.matchAll(CLK_RE)].map(
    (m) => Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
  );
  // Lichess hängt bei Zeitüberschreitung manchmal einen Wert an
  if (centis.length < found.length || centis.length > found.length + 1)
    return pgn;
  // Sicherheitsprüfung: die Werte müssen zur sekundengenauen Uhr passen
  if (found.some((sec, k) => Math.abs(sec - centis[k] / 100) > 1.01))
    return pgn;
  let i = 0;
  return pgn.replace(CLK_RE, () => {
    const cs = Math.max(0, Math.round(centis[i++]));
    const h = Math.floor(cs / 360000);
    const m = Math.floor((cs % 360000) / 6000);
    const sec = (cs % 6000) / 100;
    const ss = sec.toFixed(2).padStart(5, "0");
    return `[%clk ${h}:${String(m).padStart(2, "0")}:${ss}]`;
  });
};

export const median = (xs: number[]): number => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};
