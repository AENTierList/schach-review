import { afterEach, describe, expect, it, vi } from "vitest";
import { handleApi } from "./api";
import { createFakeD1 } from "./testing/fakeD1";

const ORIGIN = "https://app.test";

const setup = () => {
  const env = { DB: createFakeD1() };
  const client = async (username: string) => {
    let cookie = "";
    const call = async (method: string, path: string, body?: unknown) => {
      const res = await handleApi(
        new Request(ORIGIN + path, {
          method,
          headers: {
            "Content-Type": "application/json",
            Origin: ORIGIN,
            ...(cookie ? { Cookie: cookie } : {}),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
        env
      );
      const set = res.headers.get("Set-Cookie");
      if (set) cookie = set.split(";")[0];
      return { status: res.status, body: await res.json() };
    };
    await call("POST", "/api/auth/register", { username, password: "geheim123" });
    return call;
  };
  return { client, env };
};

afterEach(() => vi.useRealTimers());

describe("Puzzle-Fortschritt", () => {
  it("speichert je Konto, prüft Eingaben und löscht mit dem Konto", async () => {
    const { client, env } = setup();
    const a = await client("Anna");
    const b = await client("Bert");
    expect((await a("GET", "/api/puzzles")).body.state).toBeNull();
    const state = { v: 1, rounds: [["abcde", 1, 1, 1500, "aa", 1520, 0]] };
    expect((await a("PUT", "/api/puzzles", state)).status).toBe(200);
    expect((await a("GET", "/api/puzzles")).body.state).toEqual(state);
    expect((await b("GET", "/api/puzzles")).body.state).toBeNull();
    expect((await a("PUT", "/api/puzzles", { v: 2 })).status).toBe(400);
    expect((await a("PUT", "/api/puzzles", { v: 1, rounds: ["x".repeat(500_000)] })).status).toBe(413);
    await a("DELETE", "/api/me", {});
    expect(await env.DB.prepare("SELECT * FROM puzzle_state").first()).toBeNull();
  });
});

describe("Puzzle-Rennen", () => {
  it("privat: beitreten, starten, Punkte, Revanche", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { client } = setup();
    const [a, b, c] = [await client("Anna"), await client("Bert"), await client("Carl")];
    const { race } = (await a("POST", "/api/races", {})).body;
    expect(race).toMatchObject({ isOwner: true, isPublic: false, startsAt: null });
    const joined = (await b("POST", `/api/races/${race.id}/join`, {})).body.race;
    expect(joined.seed).toBe(race.seed);
    expect(joined.players.map((p: { name: string }) => p.name)).toEqual(["Anna", "Bert"]);
    expect((await b("POST", `/api/races/${race.id}/start`, {})).status).toBe(403);

    // vor dem Start zählen keine Punkte
    expect((await a("POST", `/api/races/${race.id}/score`, { score: 9 })).body.race.players[0].score).toBe(0);
    const started = (await a("POST", `/api/races/${race.id}/start`, {})).body;
    expect(started.race.startsAt).toBeGreaterThan(started.now);
    vi.setSystemTime(started.race.startsAt + 10_000);
    expect((await c("POST", `/api/races/${race.id}/join`, {})).status).toBe(409);
    await b("POST", `/api/races/${race.id}/score`, { score: 7 });
    await b("POST", `/api/races/${race.id}/score`, { score: 3 });
    expect((await b("POST", `/api/races/${race.id}/score`, { score: 9999 })).status).toBe(400);
    expect((await a("GET", `/api/races/${race.id}`)).body.race.players[1].score).toBe(7);

    // nach dem Ende ändert sich nichts mehr
    vi.setSystemTime(started.race.startsAt + 200_000);
    expect((await b("POST", `/api/races/${race.id}/score`, { score: 50 })).body.race.players[1].score).toBe(7);

    const next = (await b("POST", "/api/races", { rematchOf: race.id })).body.race;
    expect(next.isOwner).toBe(true);
    const same = (await a("POST", "/api/races", { rematchOf: race.id })).body.race;
    expect(same.id).toBe(next.id);
    expect(same.players).toHaveLength(2);
    expect((await a("GET", `/api/races/${race.id}`)).body.race.nextId).toBe(next.id);
  });

  it("öffentlich: zwei Wartende finden zusammen, Abwesende nicht", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { client } = setup();
    const [a, b, c] = [await client("Anna"), await client("Bert"), await client("Carl")];
    const first = (await a("POST", "/api/races", { public: true })).body.race;
    expect(first.startsAt).toBeNull();
    vi.setSystemTime(Date.now() + 60_000);
    const second = (await b("POST", "/api/races", { public: true })).body.race;
    expect(second.id).not.toBe(first.id);
    const third = (await c("POST", "/api/races", { public: true })).body.race;
    expect(third.id).toBe(second.id);
    expect(third.startsAt).toBeGreaterThan(Date.now());
    expect((await a("GET", "/api/races/zzzzzzzz")).status).toBe(404);
  });
});
