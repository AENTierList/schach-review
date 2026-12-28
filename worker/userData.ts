/** Kursfortschritt, „Meine Fehler“ und Einstellungen im Konto. Zusammengeführt wird in der App. */
import { ApiEnv, HttpError, json, readJson, requireUser } from "./api";

const MAX_BYTES = 1_000_000;

const isMap = (x: unknown) => typeof x === "object" && x !== null && !Array.isArray(x);

export const getUserData = async (env: ApiEnv, request: Request) => {
  const { user } = await requireUser(env, request);
  const row = await env.DB.prepare("SELECT data FROM user_data WHERE user_id = ?")
    .bind(user.id)
    .first<{ data: string }>();
  return json({ data: row ? JSON.parse(row.data) : null });
};

export const putUserData = async (env: ApiEnv, request: Request) => {
  const { user } = await requireUser(env, request);
  const body = await readJson<Record<string, unknown> | null>(request);
  if (body?.v !== 1 || !isMap(body.training) || !isMap(body.courses) || !isMap(body.settings))
    throw new HttpError(400, "invalid_state");
  const data = JSON.stringify({
    v: 1,
    training: body.training,
    courses: body.courses,
    settings: body.settings,
  });
  if (new TextEncoder().encode(data).length > MAX_BYTES) throw new HttpError(413, "too_large");
  await env.DB.prepare(
    `INSERT INTO user_data (user_id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  )
    .bind(user.id, data, Date.now())
    .run();
  return json({ ok: true });
};
