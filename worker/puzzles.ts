/** Puzzle-Fortschritt im Konto und Puzzle-Rennen (gleichzeitig, per Abfrage alle 1–2 s). */
import { ApiEnv, HttpError, json, readJson, requireUser } from "./api";

const MAX_STATE_BYTES = 400_000;
const MAX_PLAYERS = 10;
const RACE_MS = 90_000;
/** Nachlauf für das letzte Ergebnis bei langsamer Verbindung */
const GRACE_MS = 6_000;
const PRIVATE_COUNTDOWN = 5_000;
const PUBLIC_COUNTDOWN = 10_000;
const RACE_TTL = 86_400_000;
const PRESENT_MS = 25_000;
const MAX_SCORE = 400;

interface RaceRow {
  id: string;
  seed: number;
  owner_id: string;
  is_public: number;
  created_at: number;
  starts_at: number | null;
  next_id: string | null;
}

export const getPuzzleState = async (env: ApiEnv, request: Request) => {
  const { user } = await requireUser(env, request);
  const row = await env.DB.prepare("SELECT data FROM puzzle_state WHERE user_id = ?")
    .bind(user.id)
    .first<{ data: string }>();
  return json({ state: row ? JSON.parse(row.data) : null });
};

export const putPuzzleState = async (env: ApiEnv, request: Request) => {
  const { user } = await requireUser(env, request);
  const body = await readJson<{ v?: unknown; rounds?: unknown }>(request);
  if (body?.v !== 1 || !Array.isArray(body.rounds)) throw new HttpError(400, "invalid_state");
  const data = JSON.stringify(body);
  if (data.length > MAX_STATE_BYTES) throw new HttpError(413, "too_large");
  await env.DB.prepare(
    `INSERT INTO puzzle_state (user_id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  )
    .bind(user.id, data, Date.now())
    .run();
  return json({ ok: true });
};

const newRaceId = () => {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  return [...crypto.getRandomValues(new Uint8Array(8))].map((b) => chars[b % chars.length]).join("");
};

const findRace = async (env: ApiEnv, id: string) => {
  const race = await env.DB.prepare("SELECT * FROM puzzle_races WHERE id = ?").bind(id).first<RaceRow>();
  if (!race) throw new HttpError(404, "race_not_found");
  return race;
};

const view = async (env: ApiEnv, id: string, userId: string) => {
  const race = await findRace(env, id);
  const { results } = await env.DB.prepare(
    "SELECT user_id, username, score FROM puzzle_race_players WHERE race_id = ? ORDER BY rowid"
  )
    .bind(id)
    .all<{ user_id: string; username: string; score: number }>();
  return json({
    race: {
      id: race.id,
      seed: race.seed,
      isPublic: Boolean(race.is_public),
      isOwner: race.owner_id === userId,
      startsAt: race.starts_at,
      nextId: race.next_id,
      players: results.map((p) => ({
        name: p.username,
        score: p.score,
        me: p.user_id === userId,
      })),
    },
    now: Date.now(),
  });
};

const createRace = async (env: ApiEnv, ownerId: string, isPublic: boolean) => {
  const id = newRaceId();
  const at = Date.now();
  await env.DB.batch([
    env.DB.prepare(
      "DELETE FROM puzzle_race_players WHERE race_id IN (SELECT id FROM puzzle_races WHERE created_at < ?)"
    ).bind(at - RACE_TTL),
    env.DB.prepare("DELETE FROM puzzle_races WHERE created_at < ?").bind(at - RACE_TTL),
    env.DB.prepare(
      "INSERT INTO puzzle_races (id, seed, owner_id, is_public, created_at) VALUES (?, ?, ?, ?, ?)"
    ).bind(id, crypto.getRandomValues(new Uint32Array(1))[0], ownerId, isPublic ? 1 : 0, at),
  ]);
  return id;
};

/** Beitreten, solange das Rennen nicht läuft und noch Platz ist (atomar). */
const join = async (env: ApiEnv, id: string, user: { id: string; username: string }) => {
  const at = Date.now();
  await env.DB.prepare(
    `INSERT OR IGNORE INTO puzzle_race_players (race_id, user_id, username, score, joined_at, seen_at)
     SELECT id, ?, ?, 0, ?, ? FROM puzzle_races
     WHERE id = ? AND (starts_at IS NULL OR starts_at > ?)
       AND (SELECT COUNT(*) FROM puzzle_race_players WHERE race_id = ?) < ?`
  )
    .bind(user.id, user.username, at, at, id, at, id, MAX_PLAYERS)
    .run();
  const me = await env.DB.prepare("SELECT 1 AS x FROM puzzle_race_players WHERE race_id = ? AND user_id = ?")
    .bind(id, user.id)
    .first();
  if (!me) throw new HttpError(409, "race_closed");
  // Öffentliche Rennen starten von selbst, sobald zwei Spieler da sind
  await env.DB.prepare(
    `UPDATE puzzle_races SET starts_at = ? WHERE id = ? AND is_public = 1 AND starts_at IS NULL
       AND (SELECT COUNT(*) FROM puzzle_race_players WHERE race_id = ?) >= 2`
  )
    .bind(at + PUBLIC_COUNTDOWN, id, id)
    .run();
};

const newRace = async (env: ApiEnv, request: Request) => {
  const { user } = await requireUser(env, request);
  const body = await readJson<{ public?: unknown; rematchOf?: unknown }>(request);

  if (typeof body.rematchOf === "string") {
    const old = await findRace(env, body.rematchOf);
    if (!old.next_id) {
      const id = await createRace(env, user.id, false);
      await env.DB.prepare("UPDATE puzzle_races SET next_id = ? WHERE id = ? AND next_id IS NULL")
        .bind(id, old.id)
        .run();
    }
    const nextId = (await findRace(env, old.id)).next_id!;
    await join(env, nextId, user);
    return view(env, nextId, user.id);
  }

  if (body.public === true) {
    const at = Date.now();
    // Offenes Rennen, in dem gerade wirklich jemand wartet
    const open = await env.DB.prepare(
      `SELECT r.id FROM puzzle_races r WHERE r.is_public = 1
         AND (r.starts_at IS NULL OR r.starts_at > ?) AND r.created_at > ?
         AND (SELECT COUNT(*) FROM puzzle_race_players p WHERE p.race_id = r.id) < ?
         AND EXISTS (SELECT 1 FROM puzzle_race_players p WHERE p.race_id = r.id AND p.seen_at > ? AND p.user_id <> ?)
       ORDER BY r.created_at LIMIT 1`
    )
      .bind(at + 1500, at - RACE_TTL, MAX_PLAYERS, at - PRESENT_MS, user.id)
      .first<{ id: string }>();
    const id = open?.id ?? (await createRace(env, user.id, true));
    await join(env, id, user);
    return view(env, id, user.id);
  }

  const id = await createRace(env, user.id, false);
  await join(env, id, user);
  return view(env, id, user.id);
};

const startRace = async (env: ApiEnv, request: Request, id: string) => {
  const { user } = await requireUser(env, request);
  const race = await findRace(env, id);
  if (race.owner_id !== user.id) throw new HttpError(403, "not_owner");
  await env.DB.prepare("UPDATE puzzle_races SET starts_at = ? WHERE id = ? AND starts_at IS NULL")
    .bind(Date.now() + PRIVATE_COUNTDOWN, id)
    .run();
  return view(env, id, user.id);
};

const setScore = async (env: ApiEnv, request: Request, id: string) => {
  const { user } = await requireUser(env, request);
  const { score } = await readJson<{ score?: unknown }>(request);
  if (typeof score !== "number" || !Number.isInteger(score) || score < 0 || score > MAX_SCORE)
    throw new HttpError(400, "invalid_score");
  const at = Date.now();
  await env.DB.prepare(
    `UPDATE puzzle_race_players SET score = MAX(score, ?) WHERE race_id = ? AND user_id = ?
       AND EXISTS (SELECT 1 FROM puzzle_races WHERE id = ? AND starts_at <= ? AND starts_at >= ?)`
  )
    .bind(score, id, user.id, id, at + 1000, at - RACE_MS - GRACE_MS)
    .run();
  return view(env, id, user.id);
};

const pollRace = async (env: ApiEnv, request: Request, id: string) => {
  const { user } = await requireUser(env, request);
  const at = Date.now();
  // Anwesenheit nur im Wartezimmer und höchstens alle 10 s festhalten
  await env.DB.prepare(
    `UPDATE puzzle_race_players SET seen_at = ? WHERE race_id = ? AND user_id = ? AND seen_at < ?
       AND EXISTS (SELECT 1 FROM puzzle_races WHERE id = ? AND starts_at IS NULL)`
  )
    .bind(at, id, user.id, at - 10_000, id)
    .run();
  return view(env, id, user.id);
};

/** Verteilt /api/puzzles und /api/races…; null = nicht zuständig */
export const handlePuzzles = async (
  env: ApiEnv,
  request: Request,
  path: string
): Promise<Response | null> => {
  const { method } = request;
  if (path === "/api/puzzles" && method === "GET") return getPuzzleState(env, request);
  if (path === "/api/puzzles" && method === "PUT") return putPuzzleState(env, request);
  if (path === "/api/races" && method === "POST") return newRace(env, request);
  const m = path.match(/^\/api\/races\/([a-z0-9]{8})(\/join|\/start|\/score)?$/);
  if (!m) return null;
  const [, id, action] = m;
  if (!action && method === "GET") return pollRace(env, request, id);
  if (method !== "POST") return null;
  if (action === "/start") return startRace(env, request, id);
  if (action === "/score") return setScore(env, request, id);
  if (action === "/join") {
    const { user } = await requireUser(env, request);
    await findRace(env, id);
    await join(env, id, user);
    return view(env, id, user.id);
  }
  return null;
};
