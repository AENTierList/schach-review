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

export interface ApiEnv {
  DB: D1Database;
}

const SESSION_COOKIE = "da_session";
const SESSION_DAYS = 90;
const MAX_FAILURES = 5;
const LOCK_MINUTES = 5;
const MAX_ANALYSIS_BYTES = 1_500_000;
const MAX_SUMMARY_BYTES = 4_000;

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
}

class HttpError extends Error {
  constructor(
    public status: number,
    public code: string
  ) {
    super(code);
  }
}

const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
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
});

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

const readJson = async <T>(request: Request): Promise<T> => {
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

const requireUser = async (env: ApiEnv, request: Request) => {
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
    if (path === "/api/me/chesscom" && method === "PUT") return await setChesscom(env, request);
    if (path === "/api/me/lichess" && method === "PUT") return await setLichess(env, request);
    if (path === "/api/stats" && method === "GET") return await listStats(env, request);

    if (path === "/api/analyses" && method === "GET") return await listAnalyses(env, request, url);
    const summaryMatch = path.match(/^\/api\/analyses\/([^/]+)\/summary$/);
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
