/**
 * API unter /api/*: Konto (Benutzername + Passwort), Profil mit chess.com- und
 * Lichess-Name, gespeicherte Analysen samt Kurz-Zusammenfassung. Speicher: D1 (Binding DB).
 */
import {
  PBKDF2_ITERATIONS,
  hashPassword,
  hashToken,
  newSessionToken,
  randomBytes,
  toBase64,
  verifyPassword,
} from "./crypto";
import { handlePuzzles } from "./puzzles";
import { getUserData, putUserData } from "./userData";

export interface ApiEnv {
  DB: D1Database;
}

const SESSION_COOKIE = "da_session";
const SESSION_DAYS = 90;
const MAX_FAILURES = 5;
const LOCK_MINUTES = 5;
const MAX_ANALYSIS_BYTES = 1_500_000;
const MAX_SUMMARY_BYTES = 24_000;
const MAX_FRIENDS = 100;
const MAX_IMPORTED = 3000;
const MAX_IMPORT_BATCH = 100;
const MAX_PGN_BYTES = 20_000;
const IMPORT_ID_RE = /^pgn-[0-9a-f]{4,32}$/;

const USERNAME_RE = /^[A-Za-z0-9_-]{3,24}$/;
const CHESSCOM_RE = /^[A-Za-z0-9_-]{3,25}$/;
const LICHESS_RE = /^[A-Za-z0-9_-]{2,30}$/;
const GAME_ID_RE = /^[A-Za-z0-9-]{1,64}$/;

interface UserRow {
  id: string;
  username: string;
  password_hash: string;
  password_salt: string;
  password_iterations: number;
  chesscom_username: string | null;
  lichess_username?: string | null;
  pro_since?: number | null;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string
  ) {
    super(code);
  }
}

export const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });

const publicUser = (u: UserRow) => ({
  id: u.id,
  username: u.username,
  chesscomUsername: u.chesscom_username,
  lichessUsername: u.lichess_username ?? null,
  pro: Boolean(u.pro_since),
});

/** Lizenzcodes: Groß/Klein und Leerzeichen egal, Bindestriche optional */
const normalizeCode = (raw: string) => {
  const c = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^PRO[A-Z0-9]{12}$/.test(c)
    ? `PRO-${c.slice(3, 7)}-${c.slice(7, 11)}-${c.slice(11, 15)}`
    : null;
};

const activatePro = async (env: ApiEnv, request: Request) => {
  const { user } = await requireUser(env, request);
  if (user.pro_since) return json({ user: publicUser(user) });
  const body = await readJson<{ code?: unknown }>(request);
  const code = typeof body.code === "string" ? normalizeCode(body.code) : null;
  if (!code) throw new HttpError(400, "invalid_license_code");
  const at = now();
  // Nur ein noch nie benutzter Code wird eingelöst (atomar über used_at IS NULL)
  const res = await env.DB.prepare(
    "UPDATE license_codes SET used_by = ?, used_at = ? WHERE code_hash = ? AND used_at IS NULL"
  )
    .bind(user.id, at, await hashToken(code))
    .run();
  if (!res.meta.changes) throw new HttpError(400, "invalid_license_code");
  await env.DB.prepare("UPDATE users SET pro_since = ? WHERE id = ?")
    .bind(at, user.id)
    .run();
  return json({ user: publicUser({ ...user, pro_since: at }) });
};

const now = () => Date.now();

const sessionCookie = (token: string, request: Request) => {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`;
};

const clearCookie = (request: Request) => {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
};

const readCookie = (request: Request, name: string): string | undefined => {
  const header = request.headers.get("Cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return undefined;
};

export const readJson = async <T>(request: Request): Promise<T> => {
  if (!request.headers.get("Content-Type")?.includes("application/json")) {
    throw new HttpError(415, "json_required");
  }
  try {
    return (await request.json()) as T;
  } catch {
    throw new HttpError(400, "invalid_json");
  }
};

/** Schutz gegen CSRF: schreibende Anfragen nur von der eigenen Origin. */
const assertSameOrigin = (request: Request) => {
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) {
    throw new HttpError(403, "bad_origin");
  }
};

const createSession = async (env: ApiEnv, userId: string) => {
  const token = newSessionToken();
  const t = now();
  await env.DB.prepare(
    "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)"
  )
    .bind(await hashToken(token), userId, t + SESSION_DAYS * 86400_000, t)
    .run();
  return token;
};

const getSessionUser = async (
  env: ApiEnv,
  request: Request
): Promise<{ user: UserRow; tokenHash: string } | null> => {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await hashToken(token);
  const user = await env.DB.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`
  )
    .bind(tokenHash, now())
    .first<UserRow>();
  return user ? { user, tokenHash } : null;
};

export const requireUser = async (env: ApiEnv, request: Request) => {
  const session = await getSessionUser(env, request);
  if (!session) throw new HttpError(401, "not_logged_in");
  return session;
};

const validateCredentials = (body: { username?: unknown; password?: unknown }) => {
  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!USERNAME_RE.test(username)) throw new HttpError(400, "invalid_username");
  if (password.length < 8 || password.length > 200) {
    throw new HttpError(400, "invalid_password");
  }
  return { username, password };
};

const register = async (env: ApiEnv, request: Request) => {
  const { username, password } = validateCredentials(await readJson(request));
  const exists = await env.DB.prepare("SELECT 1 FROM users WHERE username = ?")
    .bind(username)
    .first();
  if (exists) throw new HttpError(409, "username_taken");

  const salt = randomBytes(16);
  const user: UserRow = {
    id: crypto.randomUUID(),
    username,
    password_hash: await hashPassword(password, salt),
    password_salt: toBase64(salt),
    password_iterations: PBKDF2_ITERATIONS,
    chesscom_username: null,
  };
  await env.DB.prepare(
    `INSERT INTO users (id, username, password_hash, password_salt, password_iterations, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(
      user.id,
      user.username,
      user.password_hash,
      user.password_salt,
      user.password_iterations,
      now()
    )
    .run();

  const token = await createSession(env, user.id);
  return json({ user: publicUser(user) }, 201, {
    "Set-Cookie": sessionCookie(token, request),
  });
};

const login = async (env: ApiEnv, request: Request) => {
  const { username, password } = validateCredentials(await readJson(request));

  const attempt = await env.DB.prepare(
    "SELECT failures, locked_until FROM login_attempts WHERE username = ?"
  )
    .bind(username)
    .first<{ failures: number; locked_until: number }>();
  if (attempt && attempt.locked_until > now()) {
    throw new HttpError(429, "too_many_attempts");
  }

  const user = await env.DB.prepare("SELECT * FROM users WHERE username = ?")
    .bind(username)
    .first<UserRow>();
  const ok =
    !!user &&
    (await verifyPassword(
      password,
      user.password_salt,
      user.password_iterations,
      user.password_hash
    ));

  if (!ok || !user) {
    const failures = (attempt?.failures ?? 0) + 1;
    const lockedUntil = failures >= MAX_FAILURES ? now() + LOCK_MINUTES * 60_000 : 0;
    await env.DB.prepare(
      `INSERT INTO login_attempts (username, failures, locked_until) VALUES (?, ?, ?)
       ON CONFLICT(username) DO UPDATE SET failures = excluded.failures, locked_until = excluded.locked_until`
    )
      .bind(username, failures >= MAX_FAILURES ? 0 : failures, lockedUntil)
      .run();
    throw new HttpError(401, "wrong_credentials");
  }

  await env.DB.prepare("DELETE FROM login_attempts WHERE username = ?")
    .bind(username)
    .run();
  const token = await createSession(env, user.id);
  return json({ user: publicUser(user) }, 200, {
    "Set-Cookie": sessionCookie(token, request),
  });
};

const logout = async (env: ApiEnv, request: Request) => {
  const session = await getSessionUser(env, request);
  if (session) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?")
      .bind(session.tokenHash)
      .run();
  }
  return json({ ok: true }, 200, { "Set-Cookie": clearCookie(request) });
};

const setChesscom = async (env: ApiEnv, request: Request) => {
  const { user } = await requireUser(env, request);
  const body = await readJson<{ username?: unknown }>(request);
  const name = typeof body.username === "string" ? body.username.trim() : "";
  if (!CHESSCOM_RE.test(name)) throw new HttpError(400, "invalid_chesscom_username");
  await env.DB.prepare("UPDATE users SET chesscom_username = ? WHERE id = ?")
    .bind(name, user.id)
    .run();
  return json({ user: publicUser({ ...user, chesscom_username: name }) });
};

const setLichess = async (env: ApiEnv, request: Request) => {
  const { user } = await requireUser(env, request);
  const body = await readJson<{ username?: unknown }>(request);
  const raw = typeof body.username === "string" ? body.username.trim() : "";
  const name = raw === "" ? null : raw;
  if (name !== null && !LICHESS_RE.test(name)) {
    throw new HttpError(400, "invalid_lichess_username");
  }
  await env.DB.prepare("UPDATE users SET lichess_username = ? WHERE id = ?")
    .bind(name, user.id)
    .run();
  return json({ user: publicUser({ ...user, lichess_username: name }) });
};

const putSummary = async (env: ApiEnv, request: Request, gameId: string) => {
  const { user } = await requireUser(env, request);
  const raw = await request.text();
  if (raw.length > MAX_SUMMARY_BYTES) throw new HttpError(413, "too_large");
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
  } catch {
    throw new HttpError(400, "invalid_json");
  }
  const result = await env.DB.prepare(
    "UPDATE analyses SET summary = ? WHERE user_id = ? AND game_id = ?"
  )
    .bind(raw, user.id, gameId)
    .run();
  const changes = (result as { meta?: { changes?: number } }).meta?.changes;
  if (changes === 0) throw new HttpError(404, "not_found");
  return json({ ok: true });
};

/** Alle Analysen des Nutzers in Kurzform (ohne Engine-Daten) – fürs Profil. */
const listStats = async (env: ApiEnv, request: Request) => {
  const { user } = await requireUser(env, request);
  const { results } = await env.DB.prepare(
    `SELECT game_id, accuracy_white, accuracy_black, summary, created_at FROM analyses
     WHERE user_id = ? ORDER BY created_at DESC LIMIT 2000`
  )
    .bind(user.id)
    .all<{
      game_id: string;
      accuracy_white: number | null;
      accuracy_black: number | null;
      summary: string | null;
      created_at: number;
    }>();
  return json({
    analyses: results.map((r) => {
      let summary: unknown = null;
      try {
        summary = r.summary ? JSON.parse(r.summary) : null;
      } catch {
        summary = null;
      }
      return {
        gameId: r.game_id,
        accuracyWhite: r.accuracy_white,
        accuracyBlack: r.accuracy_black,
        analyzedAt: r.created_at,
        summary,
      };
    }),
  });
};

const deleteAccount = async (env: ApiEnv, request: Request) => {
  const { user } = await requireUser(env, request);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM analyses WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM imported_games WHERE user_id = ?").bind(user.id),
    env.DB.prepare(
      "DELETE FROM friendships WHERE requester_id = ? OR addressee_id = ?"
    ).bind(user.id, user.id),
    env.DB.prepare("DELETE FROM puzzle_state WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM user_data WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM puzzle_race_players WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id),
  ]);
  return json({ ok: true }, 200, { "Set-Cookie": clearCookie(request) });
};

const listAnalyses = async (env: ApiEnv, request: Request, url: URL) => {
  const { user } = await requireUser(env, request);
  const ids = (url.searchParams.get("ids") ?? "")
    .split(",")
    .filter((id) => GAME_ID_RE.test(id))
    .slice(0, 100);
  if (!ids.length) return json({ analyses: [] });
  const { results } = await env.DB.prepare(
    `SELECT game_id, accuracy_white, accuracy_black FROM analyses
     WHERE user_id = ? AND game_id IN (${ids.map(() => "?").join(",")})`
  )
    .bind(user.id, ...ids)
    .all<{ game_id: string; accuracy_white: number; accuracy_black: number }>();
  return json({
    analyses: results.map((r) => ({
      gameId: r.game_id,
      accuracyWhite: r.accuracy_white,
      accuracyBlack: r.accuracy_black,
    })),
  });
};

const getAnalysis = async (env: ApiEnv, request: Request, gameId: string) => {
  const { user } = await requireUser(env, request);
  const row = await env.DB.prepare(
    "SELECT data FROM analyses WHERE user_id = ? AND game_id = ?"
  )
    .bind(user.id, gameId)
    .first<{ data: string }>();
  if (!row) throw new HttpError(404, "not_found");
  return new Response(row.data, {
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
};

const putAnalysis = async (env: ApiEnv, request: Request, gameId: string) => {
  const { user } = await requireUser(env, request);
  const raw = await request.text();
  if (raw.length > MAX_ANALYSIS_BYTES) throw new HttpError(413, "too_large");
  let parsed: { accuracy?: { white?: number; black?: number }; settings?: { engine?: string } };
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new HttpError(400, "invalid_json");
  }
  const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : null);
  await env.DB.prepare(
    `INSERT INTO analyses (user_id, game_id, accuracy_white, accuracy_black, engine, data, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, game_id) DO UPDATE SET accuracy_white = excluded.accuracy_white,
       accuracy_black = excluded.accuracy_black, engine = excluded.engine, data = excluded.data,
       created_at = excluded.created_at`
  )
    .bind(
      user.id,
      gameId,
      num(parsed.accuracy?.white),
      num(parsed.accuracy?.black),
      typeof parsed.settings?.engine === "string" ? parsed.settings.engine : null,
      raw,
      now()
    )
    .run();
  return json({ ok: true });
};


const getSummary = async (env: ApiEnv, request: Request, gameId: string) => {
  const { user } = await requireUser(env, request);
  const row = await env.DB.prepare(
    "SELECT summary FROM analyses WHERE user_id = ? AND game_id = ?"
  )
    .bind(user.id, gameId)
    .first<{ summary: string | null }>();
  if (!row?.summary) throw new HttpError(404, "not_found");
  return new Response(row.summary, {
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
};

// ---------- Freunde ----------

interface FriendRow {
  id: string;
  username: string;
  chesscom_username: string | null;
  lichess_username: string | null;
  pro_since: number | null;
  status: "pending" | "accepted";
  requester_id: string;
  created_at: number;
}

const friendRows = async (env: ApiEnv, userId: string) =>
  (
    await env.DB.prepare(
      `SELECT u.id, u.username, u.chesscom_username, u.lichess_username, u.pro_since,
              f.status, f.requester_id, f.created_at
       FROM friendships f
       JOIN users u ON u.id = CASE WHEN f.requester_id = ?1 THEN f.addressee_id ELSE f.requester_id END
       WHERE f.requester_id = ?1 OR f.addressee_id = ?1
       ORDER BY u.username COLLATE NOCASE`
    )
      .bind(userId)
      .all<FriendRow>()
  ).results;

const friendView = (r: FriendRow) => ({
  id: r.id,
  username: r.username,
  chesscomUsername: r.chesscom_username,
  lichessUsername: r.lichess_username,
  pro: Boolean(r.pro_since),
  since: r.created_at,
});

// --- Importierte Partien (PGN) --------------------------------------------------

const listImported = async (env: ApiEnv, request: Request) => {
  const { user } = await requireUser(env, request);
  const { results } = await env.DB.prepare(
    "SELECT game_id, pgn, user_color, end_time FROM imported_games WHERE user_id = ? ORDER BY end_time DESC LIMIT ?"
  )
    .bind(user.id, MAX_IMPORTED)
    .all<{ game_id: string; pgn: string; user_color: string; end_time: number }>();
  return json({
    games: results.map((r) => ({
      id: r.game_id,
      pgn: r.pgn,
      userColor: r.user_color,
      endTime: r.end_time,
    })),
  });
};

const addImported = async (env: ApiEnv, request: Request) => {
  const { user } = await requireUser(env, request);
  const body = await readJson<{ games?: unknown }>(request);
  if (!Array.isArray(body.games) || body.games.length === 0)
    throw new HttpError(400, "invalid_games");
  if (body.games.length > MAX_IMPORT_BATCH) throw new HttpError(400, "too_many_games");
  const enc = new TextEncoder();
  const rows = body.games.map((g) => {
    const x = (g ?? {}) as Record<string, unknown>;
    const ok =
      typeof x.id === "string" &&
      IMPORT_ID_RE.test(x.id) &&
      typeof x.pgn === "string" &&
      x.pgn.length > 0 &&
      enc.encode(x.pgn).length <= MAX_PGN_BYTES &&
      (x.userColor === "white" || x.userColor === "black") &&
      typeof x.endTime === "number" &&
      Number.isFinite(x.endTime);
    if (!ok) throw new HttpError(400, "invalid_game");
    return x as { id: string; pgn: string; userColor: string; endTime: number };
  });
  const count = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM imported_games WHERE user_id = ?"
  )
    .bind(user.id)
    .first<{ n: number }>();
  if ((count?.n ?? 0) + rows.length > MAX_IMPORTED)
    throw new HttpError(400, "too_many_games");
  const now = Date.now();
  const res = await env.DB.batch(
    rows.map((r) =>
      env.DB.prepare(
        "INSERT OR IGNORE INTO imported_games (user_id, game_id, pgn, user_color, end_time, created_at) VALUES (?, ?, ?, ?, ?, ?)"
      ).bind(user.id, r.id, r.pgn, r.userColor, Math.round(r.endTime), now)
    )
  );
  const added = res.reduce((n, r) => n + (r.meta?.changes ?? 0), 0);
  return json({ added }, 201);
};

const removeImported = async (env: ApiEnv, request: Request, id: string) => {
  const { user } = await requireUser(env, request);
  await env.DB.prepare(
    "DELETE FROM imported_games WHERE user_id = ? AND game_id = ?"
  )
    .bind(user.id, id)
    .run();
  return json({ ok: true });
};

const listFriends = async (env: ApiEnv, request: Request) => {
  const { user } = await requireUser(env, request);
  const rows = await friendRows(env, user.id);
  return json({
    friends: rows.filter((r) => r.status === "accepted").map(friendView),
    incoming: rows
      .filter((r) => r.status === "pending" && r.requester_id !== user.id)
      .map(friendView),
    outgoing: rows
      .filter((r) => r.status === "pending" && r.requester_id === user.id)
      .map(friendView),
  });
};

const requestFriend = async (env: ApiEnv, request: Request) => {
  const { user } = await requireUser(env, request);
  const body = await readJson<{ username?: unknown }>(request);
  const name = typeof body.username === "string" ? body.username.trim() : "";
  if (!USERNAME_RE.test(name)) throw new HttpError(400, "invalid_username");
  const other = await env.DB.prepare("SELECT id FROM users WHERE username = ?")
    .bind(name)
    .first<{ id: string }>();
  if (!other) throw new HttpError(404, "user_not_found");
  if (other.id === user.id) throw new HttpError(400, "friend_self");
  const rows = await friendRows(env, user.id);
  if (rows.length >= MAX_FRIENDS) throw new HttpError(400, "too_many_friends");
  const existing = rows.find((r) => r.id === other.id);
  if (existing?.status === "accepted") throw new HttpError(409, "already_friends");
  if (existing && existing.requester_id === other.id) {
    // Gegenseitige Anfrage → direkt befreundet
    await env.DB.prepare(
      "UPDATE friendships SET status = 'accepted' WHERE requester_id = ? AND addressee_id = ?"
    )
      .bind(other.id, user.id)
      .run();
    return json({ status: "accepted" });
  }
  if (!existing) {
    await env.DB.prepare(
      "INSERT INTO friendships (requester_id, addressee_id, status, created_at) VALUES (?, ?, 'pending', ?)"
    )
      .bind(user.id, other.id, now())
      .run();
  }
  return json({ status: "pending" }, 201);
};

const acceptFriend = async (env: ApiEnv, request: Request, otherId: string) => {
  const { user } = await requireUser(env, request);
  const result = await env.DB.prepare(
    "UPDATE friendships SET status = 'accepted' WHERE requester_id = ? AND addressee_id = ? AND status = 'pending'"
  )
    .bind(otherId, user.id)
    .run();
  if ((result as { meta?: { changes?: number } }).meta?.changes === 0)
    throw new HttpError(404, "not_found");
  return json({ ok: true });
};

const removeFriend = async (env: ApiEnv, request: Request, otherId: string) => {
  const { user } = await requireUser(env, request);
  await env.DB.prepare(
    `DELETE FROM friendships WHERE (requester_id = ?1 AND addressee_id = ?2)
       OR (requester_id = ?2 AND addressee_id = ?1)`
  )
    .bind(user.id, otherId)
    .run();
  return json({ ok: true });
};

const requireFriend = async (env: ApiEnv, userId: string, otherId: string) => {
  const row = await env.DB.prepare(
    `SELECT 1 AS ok FROM friendships WHERE status = 'accepted' AND
       ((requester_id = ?1 AND addressee_id = ?2) OR (requester_id = ?2 AND addressee_id = ?1))`
  )
    .bind(userId, otherId)
    .first<{ ok: number }>();
  if (!row) throw new HttpError(404, "not_found");
};

/** Zusammenfassung ohne PGN und Übungsstellungen (nur Zahlen für Freunde). */
const publicSummary = (raw: string | null) => {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw);
    if (s?.ext) {
      delete s.ext.pgn;
      delete s.ext.mistakes;
    }
    return s;
  } catch {
    return null;
  }
};

const friendStats = async (env: ApiEnv, request: Request, otherId: string) => {
  const { user } = await requireUser(env, request);
  await requireFriend(env, user.id, otherId);
  const { results } = await env.DB.prepare(
    `SELECT game_id, summary, created_at FROM analyses
     WHERE user_id = ? AND summary IS NOT NULL ORDER BY created_at DESC LIMIT 500`
  )
    .bind(otherId)
    .all<{ game_id: string; summary: string | null; created_at: number }>();
  return json({
    analyses: results.map((r) => ({
      gameId: r.game_id,
      accuracyWhite: null,
      accuracyBlack: null,
      analyzedAt: r.created_at,
      summary: publicSummary(r.summary),
    })),
  });
};

/** Höhepunkte der Freunde: Partien mit brillanten Zügen oder ≥ 90 % Genauigkeit. */
const friendFeed = async (env: ApiEnv, request: Request) => {
  const { user } = await requireUser(env, request);
  const { results } = await env.DB.prepare(
    `SELECT u.id AS friend_id, u.username, u.pro_since, a.game_id, a.summary, a.created_at
     FROM friendships f
     JOIN users u ON u.id = CASE WHEN f.requester_id = ?1 THEN f.addressee_id ELSE f.requester_id END
     JOIN analyses a ON a.user_id = u.id
     WHERE f.status = 'accepted' AND (f.requester_id = ?1 OR f.addressee_id = ?1)
       AND a.summary IS NOT NULL
       AND (json_extract(a.summary, '$.counts.brilliant') > 0
            OR json_extract(a.summary, '$.accuracy') >= 90)
     ORDER BY json_extract(a.summary, '$.endTime') DESC
     LIMIT 40`
  )
    .bind(user.id)
    .all<{ friend_id: string; username: string; pro_since: number | null; game_id: string; summary: string; created_at: number }>();
  return json({
    feed: results.map((r) => ({
      friendId: r.friend_id,
      username: r.username,
      pro: Boolean(r.pro_since),
      gameId: r.game_id,
      summary: publicSummary(r.summary),
    })),
  });
};

export const handleApi = async (request: Request, env: ApiEnv): Promise<Response> => {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method;

  try {
    if (method !== "GET" && method !== "HEAD") assertSameOrigin(request);

    if (path === "/api/health") return json({ ok: true, time: new Date().toISOString() });
    if (path === "/api/auth/register" && method === "POST") return await register(env, request);
    if (path === "/api/auth/login" && method === "POST") return await login(env, request);
    if (path === "/api/auth/logout" && method === "POST") return await logout(env, request);

    if (path === "/api/me" && method === "GET") {
      const { user } = await requireUser(env, request);
      return json({ user: publicUser(user) });
    }
    if (path === "/api/me" && method === "DELETE") return await deleteAccount(env, request);
    if (path === "/api/me/pro" && method === "POST") return await activatePro(env, request);
    if (path === "/api/me/chesscom" && method === "PUT") return await setChesscom(env, request);
    if (path === "/api/me/lichess" && method === "PUT") return await setLichess(env, request);
    if (path === "/api/stats" && method === "GET") return await listStats(env, request);

    if (path === "/api/analyses" && method === "GET") return await listAnalyses(env, request, url);
    if (path === "/api/imported" && method === "GET") return await listImported(env, request);
    if (path === "/api/imported" && method === "POST") return await addImported(env, request);
    const importedMatch = path.match(/^\/api\/imported\/(pgn-[0-9a-f]{4,32})$/);
    if (importedMatch && method === "DELETE")
      return await removeImported(env, request, importedMatch[1]);
    if (path === "/api/friends" && method === "GET") return await listFriends(env, request);
    if (path === "/api/friends" && method === "POST") return await requestFriend(env, request);
    if (path === "/api/friends/feed" && method === "GET") return await friendFeed(env, request);
    const friendMatch = path.match(/^\/api\/friends\/([0-9a-f-]{8,64})(\/accept|\/stats)?$/);
    if (friendMatch) {
      const [, otherId, action] = friendMatch;
      if (action === "/accept" && method === "POST") return await acceptFriend(env, request, otherId);
      if (action === "/stats" && method === "GET") return await friendStats(env, request, otherId);
      if (!action && method === "DELETE") return await removeFriend(env, request, otherId);
    }
    if (path === "/api/user-data" && method === "GET") return await getUserData(env, request);
    if (path === "/api/user-data" && method === "PUT") return await putUserData(env, request);
    const puzzles = await handlePuzzles(env, request, path);
    if (puzzles) return puzzles;
    const summaryMatch = path.match(/^\/api\/analyses\/([^/]+)\/summary$/);
    if (summaryMatch && method === "GET" && GAME_ID_RE.test(summaryMatch[1]))
      return await getSummary(env, request, summaryMatch[1]);
    if (summaryMatch && method === "PUT") {
      const gameId = decodeURIComponent(summaryMatch[1]);
      if (!GAME_ID_RE.test(gameId)) throw new HttpError(400, "invalid_game_id");
      return await putSummary(env, request, gameId);
    }
    const match = path.match(/^\/api\/analyses\/([^/]+)$/);
    if (match) {
      const gameId = decodeURIComponent(match[1]);
      if (!GAME_ID_RE.test(gameId)) throw new HttpError(400, "invalid_game_id");
      if (method === "GET") return await getAnalysis(env, request, gameId);
      if (method === "PUT") return await putAnalysis(env, request, gameId);
    }

    return json({ error: "not_found" }, 404);
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.code }, error.status);
    console.error(error);
    return json({ error: "server_error" }, 500);
  }
};
