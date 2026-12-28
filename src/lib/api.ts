import type { ImportedRow } from "./importedGames";
/** Client für die eigene API unter /api/* (Worker + D1). */
import { GameEval } from "@/types/eval";
import { tx } from "@/lib/i18n";

export interface AppUser {
  id: string;
  username: string;
  chesscomUsername: string | null;
  lichessUsername: string | null;
  /** Pro-Konto (per Lizenzcode freigeschaltet) */
  pro: boolean;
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
  pro?: boolean;
  since: number;
}

export interface FriendFeedItem {
  friendId: string;
  username: string;
  pro?: boolean;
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

export interface Race {
  id: string;
  seed: number;
  isPublic: boolean;
  isOwner: boolean;
  startsAt: number | null;
  nextId: string | null;
  players: { name: string; score: number; me: boolean }[];
}

export interface RaceAnswer {
  race: Race;
  /** Serverzeit, damit alle gleichzeitig starten */
  now: number;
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
  activatePro: (code: string) =>
    request<{ user: AppUser }>("/api/me/pro", {
      method: "POST",
      json: { code },
    }).then((d) => d.user),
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
  puzzleState: () =>
    request<{ state: unknown }>("/api/puzzles").then((d) => d.state),
  putPuzzleState: (state: unknown) =>
    request("/api/puzzles", { method: "PUT", json: state }),
  userData: () =>
    request<{ data: unknown }>("/api/user-data").then((d) => d.data),
  putUserData: (data: unknown) =>
    request("/api/user-data", { method: "PUT", json: data }),
  newRace: (opts: { public?: boolean; rematchOf?: string }) =>
    request<RaceAnswer>("/api/races", { method: "POST", json: opts }),
  race: (id: string) => request<RaceAnswer>(`/api/races/${id}`),
  joinRace: (id: string) =>
    request<RaceAnswer>(`/api/races/${id}/join`, { method: "POST", json: {} }),
  startRace: (id: string) =>
    request<RaceAnswer>(`/api/races/${id}/start`, {
      method: "POST",
      json: {},
    }),
  raceScore: (id: string, score: number) =>
    request<RaceAnswer>(`/api/races/${id}/score`, {
      method: "POST",
      json: { score },
    }),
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
  invalid_username: tx(
    "Benutzername: 3–24 Zeichen, nur Buchstaben, Zahlen, _ und -.",
    "Username: 3–24 characters, only letters, numbers, _ and -."
  ),
  invalid_password: tx(
    "Das Passwort muss mindestens 8 Zeichen lang sein.",
    "The password must be at least 8 characters long."
  ),
  username_taken: tx(
    "Dieser Benutzername ist schon vergeben.",
    "This username is already taken."
  ),
  wrong_credentials: tx(
    "Benutzername oder Passwort ist falsch.",
    "Wrong username or password."
  ),
  too_many_attempts: tx(
    "Zu viele Fehlversuche. Bitte warte 5 Minuten und versuche es erneut.",
    "Too many failed attempts. Please wait 5 minutes and try again."
  ),
  invalid_chesscom_username: tx(
    "Ungültiger chess.com-Benutzername.",
    "Invalid chess.com username."
  ),
  invalid_lichess_username: tx(
    "Ungültiger Lichess-Benutzername.",
    "Invalid Lichess username."
  ),
  user_not_found: tx(
    "Diesen Benutzer gibt es bei ChessCheck nicht.",
    "There is no ChessCheck user with this name."
  ),
  friend_self: tx(
    "Du kannst dich nicht selbst hinzufügen.",
    "You can't add yourself."
  ),
  already_friends: tx("Ihr seid schon befreundet.", "You are already friends."),
  too_many_friends: tx(
    "Du hast die maximale Anzahl an Freunden erreicht.",
    "You have reached the maximum number of friends."
  ),
  race_not_found: tx(
    "Dieses Rennen gibt es nicht mehr.",
    "This race no longer exists."
  ),
  race_closed: tx(
    "Dieses Rennen läuft schon oder ist voll.",
    "This race has already started or is full."
  ),
  invalid_license_code: tx(
    "Dieser Lizenzcode ist ungültig oder wurde schon benutzt.",
    "This licence code is invalid or has already been used."
  ),
};

export const errorText = (error: unknown): string => {
  if (error instanceof ApiError) {
    return (
      ERROR_TEXTS[error.code] ??
      tx(
        `Fehler (${error.status}). Bitte erneut versuchen.`,
        `Error (${error.status}). Please try again.`
      )
    );
  }
  return tx(
    "Keine Verbindung. Bitte prüfe dein Internet.",
    "No connection. Please check your internet."
  );
};
