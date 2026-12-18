/**
 * Lichess-Konto: Profil, Wertungen, Wertungsverlauf und Partien (öffentliche API, CORS erlaubt).
 * Doku: https://lichess.org/api
 */
import { sleep } from "@/lib/helpers";
import { withPreciseClocks } from "@/lib/review/clock";
import {
  formatTimeControl,
  GameSummary,
  Outcome,
  TimeClass,
} from "@/lib/chesscom/games";
import { tx } from "@/lib/i18n";

const BASE = "https://lichess.org/api";

export type LichessErrorCode = "not_found" | "rate_limited" | "network";

export class LichessUserError extends Error {
  constructor(public code: LichessErrorCode) {
    super(code);
  }
}

export interface LichessPerf {
  games: number;
  rating: number;
  rd: number;
  prog: number;
  prov?: boolean;
}

export interface LichessUser {
  id: string;
  username: string;
  title?: string;
  createdAt?: number;
  seenAt?: number;
  disabled?: boolean;
  tosViolation?: boolean;
  patron?: boolean;
  verified?: boolean;
  url?: string;
  playTime?: { total: number; tv: number };
  profile?: {
    flag?: string;
    location?: string;
    bio?: string;
    realName?: string;
  };
  count?: {
    all: number;
    rated: number;
    win: number;
    loss: number;
    draw: number;
  };
  perfs?: Partial<
    Record<
      | "ultraBullet"
      | "bullet"
      | "blitz"
      | "rapid"
      | "classical"
      | "correspondence"
      | "puzzle",
      LichessPerf
    > & {
      storm: { runs: number; score: number };
      racer: { runs: number; score: number };
      streak: { runs: number; score: number };
    }
  >;
}

export interface LichessRatingHistory {
  name: string;
  /** [Jahr, Monat (0-basiert), Tag, Wertung] */
  points: [number, number, number, number][];
}

interface LichessRawPlayer {
  user?: { name: string; id: string; title?: string };
  rating?: number;
  ratingDiff?: number;
  aiLevel?: number;
}

export interface LichessRawGame {
  id: string;
  rated: boolean;
  variant: string;
  speed: string;
  perf: string;
  createdAt: number;
  lastMoveAt: number;
  status: string;
  players: { white: LichessRawPlayer; black: LichessRawPlayer };
  winner?: "white" | "black";
  pgn?: string;
  /** Restzeit je Halbzug in Hundertstelsekunden (clocks=true) */
  clocks?: number[];
  clock?: { initial: number; increment: number };
  daysPerTurn?: number;
}

const request = async (url: string, signal?: AbortSignal, accept?: string) => {
  let delay = 1500;
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, {
        signal,
        headers: accept ? { Accept: accept } : undefined,
      });
    } catch (error) {
      if ((error as Error)?.name === "AbortError") throw error;
      throw new LichessUserError("network");
    }
    if (res.ok) return res;
    if (res.status === 404) throw new LichessUserError("not_found");
    if (res.status === 429 && attempt < 2) {
      await sleep(delay);
      delay *= 2;
      continue;
    }
    throw new LichessUserError(res.status === 429 ? "rate_limited" : "network");
  }
};

const user = (username: string) =>
  encodeURIComponent(username.trim().toLowerCase());

export const LICHESS_PAGE_SIZE = 40;

export const lichessApi = {
  user: async (username: string, signal?: AbortSignal) => {
    const data = (await (
      await request(`${BASE}/user/${user(username)}`, signal)
    ).json()) as LichessUser;
    if (data.disabled) throw new LichessUserError("not_found");
    return data;
  },
  ratingHistory: async (username: string, signal?: AbortSignal) =>
    (await (
      await request(`${BASE}/user/${user(username)}/rating-history`, signal)
    ).json()) as LichessRatingHistory[],
  /** Standard-Partien, neueste zuerst; `until` (ms) für ältere Seiten */
  games: async (
    username: string,
    until?: number,
    signal?: AbortSignal
  ): Promise<LichessRawGame[]> => {
    const params = new URLSearchParams({
      max: String(LICHESS_PAGE_SIZE),
      pgnInJson: "true",
      opening: "true",
      clocks: "true",
      sort: "dateDesc",
      perfType: "ultraBullet,bullet,blitz,rapid,classical,correspondence",
    });
    if (until) params.set("until", String(until));
    const text = await (
      await request(
        `${BASE}/games/user/${user(username)}?${params}`,
        signal,
        "application/x-ndjson"
      )
    ).text();
    return text
      .split("\n")
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l) as LichessRawGame);
  },
};

export const lichessErrorText = (error: unknown): string => {
  const code = error instanceof LichessUserError ? error.code : "network";
  switch (code) {
    case "not_found":
      return tx(
        "Diesen Lichess-Account gibt es nicht.",
        "This Lichess account doesn't exist."
      );
    case "rate_limited":
      return tx(
        "Lichess bremst gerade Anfragen. Bitte gleich nochmal versuchen.",
        "Lichess is limiting requests right now. Please try again in a moment."
      );
    default:
      return tx(
        "Lichess ist gerade nicht erreichbar. Prüfe deine Verbindung.",
        "Lichess can't be reached right now. Check your connection."
      );
  }
};

const SPEED_TO_CLASS: Record<string, TimeClass> = {
  ultraBullet: "bullet",
  bullet: "bullet",
  blitz: "blitz",
  rapid: "rapid",
  classical: "classical",
  correspondence: "daily",
};

const REASON_TEXT: Record<string, string> = {
  mate: tx("Schachmatt", "Checkmate"),
  resign: tx("Aufgabe", "Resignation"),
  outoftime: tx("Zeit", "Timeout"),
  timeout: tx("Abbruch", "Abandoned"),
  draw: tx("Remis", "Draw"),
  stalemate: tx("Patt", "Stalemate"),
  cheat: tx("Regelverstoß", "Cheat detected"),
  noStart: tx("Nicht begonnen", "Not started"),
  unknownFinish: tx("Unbekannt", "Unknown"),
};

const countMoves = (pgn: string): number => {
  const movetext = pgn
    .split(/\r?\n\r?\n/)
    .slice(1)
    .join(" ");
  const numbers = movetext.replace(/\{[^}]*\}/g, "").match(/(\d+)\.(?!\.)/g);
  if (!numbers?.length) return 0;
  return parseInt(numbers[numbers.length - 1], 10);
};

/** Lichess-Partie → Eintrag der Partieliste (null bei Varianten, abgebrochenen Partien …) */
export const lichessToGameSummary = (
  raw: LichessRawGame,
  username: string
): GameSummary | null => {
  if (!raw.pgn || raw.variant !== "standard") return null;
  if (["aborted", "created", "started", "noStart"].includes(raw.status))
    return null;
  const name = username.toLowerCase();
  const whiteName =
    raw.players.white.user?.name ?? tx("Lichess KI", "Lichess AI");
  const blackName =
    raw.players.black.user?.name ?? tx("Lichess KI", "Lichess AI");
  const isWhite = raw.players.white.user?.id === name;
  if (!isWhite && raw.players.black.user?.id !== name) return null;
  const myColor = isWhite ? "white" : "black";

  // ohne Sieger ist es Remis (auch „Zeit gegen ungenügendes Material“)
  const outcome: Outcome = raw.winner
    ? raw.winner === myColor
      ? "win"
      : "loss"
    : "draw";

  const tc = raw.clock
    ? `${raw.clock.initial}+${raw.clock.increment}`
    : raw.daysPerTurn
      ? `1/${raw.daysPerTurn * 86400}`
      : "-";

  return {
    id: `li-${raw.id}`,
    source: "lichess",
    url: `https://lichess.org/${raw.id}`,
    pgn: withPreciseClocks(raw.pgn, raw.clocks),
    endTime: raw.lastMoveAt,
    timeClass: SPEED_TO_CLASS[raw.speed] ?? "rapid",
    timeControl: tc === "-" ? "–" : formatTimeControl(tc),
    rules: "chess",
    rated: raw.rated,
    white: { username: whiteName, rating: raw.players.white.rating ?? 0 },
    black: { username: blackName, rating: raw.players.black.rating ?? 0 },
    userColor: myColor,
    outcome,
    reason:
      outcome === "draw" && raw.status === "outoftime"
        ? "Zeit/Material"
        : (REASON_TEXT[raw.status] ?? raw.status),
    moves: countMoves(raw.pgn),
  };
};

/** Lichess-Wertungen in der Einteilung der App */
export const lichessPerfFor = (
  u: LichessUser | undefined,
  tc: TimeClass
): LichessPerf | undefined => {
  const perfs = u?.perfs;
  if (!perfs) return undefined;
  switch (tc) {
    case "bullet":
      return perfs.bullet;
    case "blitz":
      return perfs.blitz;
    case "rapid":
      return perfs.rapid;
    case "classical":
      return perfs.classical;
    case "daily":
      return perfs.correspondence;
  }
};
