/** Umwandlung der chess.com-Partien in das Format der Partieliste + Statistiken. */
import { ChessComRawGame } from "./api";
import { locale, tx } from "@/lib/i18n";

export type TimeClass = "bullet" | "blitz" | "rapid" | "classical" | "daily";
export type GameSource = "chesscom" | "lichess" | "pgn";
export type Outcome = "win" | "loss" | "draw";

export interface GamePlayer {
  username: string;
  rating: number;
}

export interface GameSummary {
  id: string;
  source: GameSource;
  url: string;
  pgn: string;
  fen?: string;
  endTime: number; // ms
  timeClass: TimeClass;
  timeControl: string;
  rules: string;
  rated: boolean;
  white: GamePlayer;
  black: GamePlayer;
  userColor: "white" | "black";
  outcome: Outcome;
  reason: string;
  moves: number;
}

const DRAW_RESULTS = new Set([
  "agreed",
  "repetition",
  "stalemate",
  "insufficient",
  "50move",
  "timevsinsufficient",
]);

const REASON_TEXT: Record<string, string> = {
  checkmated: tx("Schachmatt", "Checkmate"),
  resigned: tx("Aufgabe", "Resignation"),
  timeout: tx("Zeit", "Timeout"),
  abandoned: tx("Abbruch", "Abandoned"),
  agreed: tx("Einigung", "Agreement"),
  repetition: tx("Wiederholung", "Repetition"),
  stalemate: tx("Patt", "Stalemate"),
  insufficient: tx("Material", "Insufficient material"),
  "50move": tx("50 Züge", "50-move rule"),
  timevsinsufficient: tx("Zeit/Material", "Timeout vs. material"),
};

/** "600" → "10 min", "180+2" → "3|2", "1/86400" → "1 Tag" */
export const formatTimeControl = (tc: string): string => {
  if (tc.includes("/")) {
    const days = Math.round(Number(tc.split("/")[1]) / 86400);
    return days === 1
      ? tx("1 Tag", "1 day")
      : tx(`${days} Tage`, `${days} days`);
  }
  const [base, inc] = tc.split("+").map(Number);
  if (!base) return tc;
  const minutes = base / 60;
  const baseText =
    base < 60
      ? `${base} s`
      : Number.isInteger(minutes)
        ? `${minutes}`
        : minutes.toFixed(1);
  if (inc) return `${baseText}|${inc}`;
  return base < 60 ? baseText : `${baseText} min`;
};

const countMoves = (pgn: string): number => {
  const movetext = pgn.split(/\n\n/).slice(1).join(" ");
  const numbers = movetext.match(/(\d+)\.(?!\.)/g);
  if (!numbers?.length) return 0;
  return parseInt(numbers[numbers.length - 1], 10);
};

export const toGameSummary = (
  raw: ChessComRawGame,
  username: string
): GameSummary | null => {
  if (!raw.pgn) return null;
  const isWhite = raw.white.username.toLowerCase() === username.toLowerCase();
  const me = isWhite ? raw.white : raw.black;
  const opp = isWhite ? raw.black : raw.white;

  let outcome: Outcome;
  let reasonKey: string;
  if (me.result === "win") {
    outcome = "win";
    reasonKey = opp.result;
  } else if (DRAW_RESULTS.has(me.result)) {
    outcome = "draw";
    reasonKey = me.result;
  } else {
    outcome = "loss";
    reasonKey = me.result;
  }

  return {
    id: raw.uuid || raw.url.split("/").pop() || String(raw.end_time),
    source: "chesscom",
    url: raw.url,
    pgn: raw.pgn,
    fen: raw.fen,
    endTime: raw.end_time * 1000,
    timeClass: raw.time_class,
    timeControl: formatTimeControl(raw.time_control),
    rules: raw.rules,
    rated: raw.rated ?? true,
    white: { username: raw.white.username, rating: raw.white.rating },
    black: { username: raw.black.username, rating: raw.black.rating },
    userColor: isWhite ? "white" : "black",
    outcome,
    reason: REASON_TEXT[reasonKey] ?? reasonKey,
    moves: countMoves(raw.pgn),
  };
};

export const userRating = (g: GameSummary) =>
  g.userColor === "white" ? g.white.rating : g.black.rating;

/** Rating-Veränderung je Zeitklasse seit der ersten gewerteten Partie der letzten `days` Tage. */
export const ratingDelta = (
  games: GameSummary[],
  timeClass: TimeClass,
  currentRating: number | undefined,
  days = 30
): number | null => {
  if (currentRating === undefined) return null;
  const since = Date.now() - days * 86400_000;
  const relevant = games
    .filter((g) => g.timeClass === timeClass && g.rated && g.endTime >= since)
    .sort((a, b) => a.endTime - b.endTime);
  if (!relevant.length) return null;
  // Veränderung seit der ersten gewerteten Partie im Zeitraum
  return currentRating - userRating(relevant[0]);
};

export interface FormSummary {
  wins: number;
  losses: number;
  draws: number;
  last: Outcome[];
}

export const formSummary = (games: GameSummary[], count = 20): FormSummary => {
  const recent = [...games]
    .sort((a, b) => b.endTime - a.endTime)
    .slice(0, count);
  return {
    wins: recent.filter((g) => g.outcome === "win").length,
    losses: recent.filter((g) => g.outcome === "loss").length,
    draws: recent.filter((g) => g.outcome === "draw").length,
    last: recent.slice(0, 10).map((g) => g.outcome),
  };
};

const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: "auto" });

export const relativeDate = (ms: number, nowMs = Date.now()): string => {
  const diffMin = Math.round((ms - nowMs) / 60_000);
  if (Math.abs(diffMin) < 1) return tx("gerade eben", "just now");
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, "minute");
  const diffH = Math.round(diffMin / 60);
  if (Math.abs(diffH) < 24) return rtf.format(diffH, "hour");
  const diffD = Math.round(diffH / 24);
  if (Math.abs(diffD) < 7) return rtf.format(diffD, "day");
  return new Date(ms).toLocaleDateString(locale(), {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });
};
