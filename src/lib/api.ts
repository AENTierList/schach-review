import type { ImportedRow } from "./importedGames";
/** Client für die eigene API unter /api/* (Worker + D1). */
import { GameEval } from "@/types/eval";

export interface AppUser {
  id: string;
  username: string;
  chesscomUsername: string | null;
  lichessUsername: string | null;
}

export interface AnalysisSummary {
  gameId: string;
  accuracyWhite: number | null;
  accuracyBlack: number | null;
}

/** Kurzform einer Analyse aus Sicht des Nutzers – Grundlage der Profil-Statistik */
/** Stellung zum Nachspielen (eigener Fehler aus einer analysierten Partie) */
export interface TrainingItem {
  /** gameId:ply */
  id: string;
  gameId: string;
  ply: number;
  fen: string;
  color: "w" | "b";
  played: string;
  playedSan: string;
  best: string;
  bestSan: string;
  /** alle Züge, die als richtig zählen (UCI) */
  good: string[];
  cls: string;
  missed: string[];
}

export interface SummaryExt {
  phases: {
    opening: number | null;
    middlegame: number | null;
    endgame: number | null;
  };
  opening?: string;
  lastBookPly: number;
  motifs: {
    played: Record<string, number>;
    missed: Record<string, number>;
    allowed: Record<string, number>;
  };
  time: {
    avg: number;
    median: number;
    rushedErrors: number;
    troubleErrors: number;
    fast: number | null;
    normal: number | null;
    slow: number | null;
  } | null;
  mistakes: TrainingItem[];
  brilliants: { ply: number; san: string }[];
  pgn?: string;
  url?: string;
  timeControl?: string;
}

export interface GameStatSummary {
  v: 1;
  source: "chesscom" | "lichess" | "pgn";
  color: "w" | "b";
  timeClass: string;
  endTime: number;
  outcome: "win" | "loss" | "draw";
  opponent: string;
  rating?: number;
  opponentRating?: number;
  accuracy: number;
  opponentAccuracy: number;
  estimatedElo?: number;
  moves: number;
  counts: Record<string, number>;
  /** Zusatzdaten ab Version 2 der Auswertung */
  ext?: SummaryExt;
  extV?: number;
}

export interface Friend {
  id: string;
  username: string;
  chesscomUsername: string | null;
  lichessUsername: string | null;
  since: number;
}

export interface FriendFeedItem {
  friendId: string;
  username: string;
  gameId: string;
  summary: GameStatSummary | null;
}

export interface StatsEntry {
  gameId: string;
  accuracyWhite: number | null;
  accuracyBlack: number | null;
  analyzedAt: number;
  summary: GameStatSummary | null;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string
  ) {
    super(code);
  }
}

const request = async <T>(
  path: string,
  init: RequestInit & { json?: unknown } = {}
): Promise<T> => {
  const { json, ...rest } = init;
  const res = await fetch(path, {
    credentials: "same-origin",
    ...rest,
    headers: {
      ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
      ...rest.headers,
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data?.error ?? "unknown");
  return data as T;
};

export const api = {
  me: () => request<{ user: AppUser }>("/api/me").then((d) => d.user),
  register: (username: string, password: string) =>
    request<{ user: AppUser }>("/api/auth/register", {
      method: "POST",
      json: { username, password },
    }).then((d) => d.user),
  login: (username: string, password: string) =>
    request<{ user: AppUser }>("/api/auth/login", {
      method: "POST",
      json: { username, password },
    }).then((d) => d.user),
  logout: () => request("/api/auth/logout", { method: "POST", json: {} }),
  deleteAccount: () => request("/api/me", { method: "DELETE", json: {} }),
  setChesscom: (username: string) =>
    request<{ user: AppUser }>("/api/me/chesscom", {
      method: "PUT",
      json: { username },
    }).then((d) => d.user),
  setLichess: (username: string) =>
    request<{ user: AppUser }>("/api/me/lichess", {
      method: "PUT",
      json: { username },
    }).then((d) => d.user),
  stats: () =>
    request<{ analyses: StatsEntry[] }>("/api/stats").then((d) => d.analyses),
  putSummary: (gameId: string, summary: GameStatSummary) =>
    request(`/api/analyses/${encodeURIComponent(gameId)}/summary`, {
      method: "PUT",
      json: summary,
    }),
  getSummary: (gameId: string) =>
    request<GameStatSummary>(
      `/api/analyses/${encodeURIComponent(gameId)}/summary`
    ),
  imported: () =>
    request<{ games: ImportedRow[] }>("/api/imported").then((d) => d.games),
  addImported: (games: ImportedRow[]) =>
    request<{ added: number }>("/api/imported", {
      method: "POST",
      json: { games },
    }).then((d) => d.added),
  removeImported: (id: string) =>
    request(`/api/imported/${encodeURIComponent(id)}`, {
      method: "DELETE",
      json: {},
    }),
  friends: () =>
    request<{ friends: Friend[]; incoming: Friend[]; outgoing: Friend[] }>(
      "/api/friends"
    ),
  addFriend: (username: string) =>
    request<{ status: "pending" | "accepted" }>("/api/friends", {
      method: "POST",
      json: { username },
    }),
  acceptFriend: (id: string) =>
    request(`/api/friends/${id}/accept`, { method: "POST", json: {} }),
  removeFriend: (id: string) =>
    request(`/api/friends/${id}`, { method: "DELETE", json: {} }),
  friendStats: (id: string) =>
    request<{ analyses: StatsEntry[] }>(`/api/friends/${id}/stats`).then(
      (d) => d.analyses
    ),
  friendFeed: () =>
    request<{ feed: FriendFeedItem[] }>("/api/friends/feed").then(
      (d) => d.feed
    ),
  analysisSummaries: (ids: string[]) =>
    ids.length
      ? request<{ analyses: AnalysisSummary[] }>(
          `/api/analyses?ids=${ids.map(encodeURIComponent).join(",")}`
        ).then((d) => d.analyses)
      : Promise.resolve([]),
  getAnalysis: (gameId: string) =>
    request<GameEval>(`/api/analyses/${encodeURIComponent(gameId)}`),
  putAnalysis: (gameId: string, gameEval: GameEval) =>
    request(`/api/analyses/${encodeURIComponent(gameId)}`, {
      method: "PUT",
      json: gameEval,
    }),
};

const ERROR_TEXTS: Record<string, string> = {
  invalid_username:
    "Benutzername: 3–24 Zeichen, nur Buchstaben, Zahlen, _ und -.",
  invalid_password: "Das Passwort muss mindestens 8 Zeichen lang sein.",
  username_taken: "Dieser Benutzername ist schon vergeben.",
  wrong_credentials: "Benutzername oder Passwort ist falsch.",
  too_many_attempts:
    "Zu viele Fehlversuche. Bitte warte 5 Minuten und versuche es erneut.",
  invalid_chesscom_username: "Ungültiger chess.com-Benutzername.",
  invalid_lichess_username: "Ungültiger Lichess-Benutzername.",
  user_not_found: "Diesen Benutzer gibt es bei drachiianalysis nicht.",
  friend_self: "Du kannst dich nicht selbst hinzufügen.",
  already_friends: "Ihr seid schon befreundet.",
  too_many_friends: "Du hast die maximale Anzahl an Freunden erreicht.",
};

export const errorText = (error: unknown): string => {
  if (error instanceof ApiError) {
    return (
      ERROR_TEXTS[error.code] ??
      `Fehler (${error.status}). Bitte erneut versuchen.`
    );
  }
  return "Keine Verbindung. Bitte prüfe dein Internet.";
};
