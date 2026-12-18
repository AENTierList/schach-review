/**
 * chess.com Published-Data API (öffentlich, CORS erlaubt, Cache 60 s).
 * Doku: https://www.chess.com/news/view/published-data-api
 *
 * Hinweis: chess.com aktualisiert die Monatsarchive teils erst einige Minuten
 * nach Partieende. Eine gerade beendete Partie kann daher kurz fehlen – das ist
 * kein Fehler dieser App.
 */
import { sleep } from "@/lib/helpers";
import { tx } from "@/lib/i18n";

const BASE = "https://api.chess.com/pub";

export type ChessComErrorCode =
  | "not_found"
  | "gone"
  | "rate_limited"
  | "network";

export class ChessComError extends Error {
  constructor(public code: ChessComErrorCode) {
    super(code);
  }
}

export interface ChessComPlayer {
  username: string;
  name?: string;
  avatar?: string;
  title?: string;
  url: string;
  country?: string;
  joined?: number;
  last_online?: number;
  followers?: number;
  status?: string;
  league?: string;
  is_streamer?: boolean;
  verified?: boolean;
}

export interface ChessComStatEntry {
  last?: { rating: number; date: number; rd?: number };
  best?: { rating: number; date: number; game?: string };
  record?: {
    win: number;
    loss: number;
    draw: number;
    time_per_move?: number;
    timeout_percent?: number;
  };
}

/** Eintrag eines Spielmodus aus den chess.com-Statistiken */
export const ccModeStats = (
  stats: ChessComStats | undefined,
  mode: string
): ChessComStatEntry | undefined => stats?.[`chess_${mode}` as "chess_bullet"];

export interface ChessComStats {
  chess_bullet?: ChessComStatEntry;
  chess_blitz?: ChessComStatEntry;
  chess_rapid?: ChessComStatEntry;
  chess_daily?: ChessComStatEntry;
  chess960_daily?: ChessComStatEntry;
  tactics?: {
    highest?: { rating: number; date: number };
    lowest?: { rating: number; date: number };
  };
  puzzle_rush?: { best?: { total_attempts: number; score: number } };
  fide?: number;
}

export interface ChessComRawPlayer {
  username: string;
  rating: number;
  result: string;
}

export interface ChessComRawGame {
  url: string;
  uuid?: string;
  pgn?: string;
  fen?: string;
  time_control: string;
  time_class: "bullet" | "blitz" | "rapid" | "daily";
  rules: string;
  end_time: number;
  rated?: boolean;
  white: ChessComRawPlayer;
  black: ChessComRawPlayer;
}

const fetchJson = async <T>(url: string, signal?: AbortSignal): Promise<T> => {
  let delay = 1000;
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, { signal });
    } catch (error) {
      if ((error as Error)?.name === "AbortError") throw error;
      throw new ChessComError("network");
    }
    if (res.ok) return (await res.json()) as T;
    if (res.status === 404) throw new ChessComError("not_found");
    if (res.status === 410) throw new ChessComError("gone");
    if (res.status === 429 && attempt < 3) {
      await sleep(delay);
      delay *= 2;
      continue;
    }
    throw new ChessComError(res.status === 429 ? "rate_limited" : "network");
  }
};

const user = (username: string) =>
  encodeURIComponent(username.trim().toLowerCase());

export const chesscomApi = {
  player: (username: string, signal?: AbortSignal) =>
    fetchJson<ChessComPlayer>(`${BASE}/player/${user(username)}`, signal),
  stats: (username: string, signal?: AbortSignal) =>
    fetchJson<ChessComStats>(`${BASE}/player/${user(username)}/stats`, signal),
  archives: (username: string, signal?: AbortSignal) =>
    fetchJson<{ archives: string[] }>(
      `${BASE}/player/${user(username)}/games/archives`,
      signal
    ).then((d) => d.archives ?? []),
  month: (archiveUrl: string, signal?: AbortSignal) =>
    fetchJson<{ games: ChessComRawGame[] }>(archiveUrl, signal).then(
      (d) => d.games ?? []
    ),
};

export const chesscomErrorText = (error: unknown): string => {
  const code = error instanceof ChessComError ? error.code : "network";
  switch (code) {
    case "not_found":
      return tx(
        "Diesen chess.com-Account gibt es nicht.",
        "This chess.com account doesn't exist."
      );
    case "gone":
      return tx(
        "Dieser chess.com-Account ist nicht mehr verfügbar.",
        "This chess.com account is no longer available."
      );
    case "rate_limited":
      return tx(
        "chess.com bremst gerade Anfragen. Bitte gleich nochmal versuchen.",
        "chess.com is limiting requests right now. Please try again in a moment."
      );
    default:
      return tx(
        "chess.com ist gerade nicht erreichbar. Prüfe deine Verbindung.",
        "chess.com can't be reached right now. Check your connection."
      );
  }
};
