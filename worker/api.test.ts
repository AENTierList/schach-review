import { describe, expect, it } from "vitest";
import { handleApi } from "./api";
import { createFakeD1 } from "./testing/fakeD1";
import { hashToken } from "./crypto";

const ORIGIN = "https://app.test";

const setup = () => {
  const env = { DB: createFakeD1() };
  let cookie = "";
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await handleApi(
      new Request(ORIGIN + path, {
        method,
        headers: {
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
          ...(cookie ? { Cookie: cookie } : {}),
          Origin: ORIGIN,
          ...headers,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
      env
    );
    const setCookie = res.headers.get("Set-Cookie");
    if (setCookie) cookie = setCookie.split(";")[0];
    return { status: res.status, body: await res.json().catch(() => null), setCookie };
  };
  return { call, env, clearCookie: () => (cookie = "") };
};

describe("Auth-API", () => {
  it("registriert, liefert /api/me und meldet ab", async () => {
    const { call } = setup();
    const reg = await call("POST", "/api/auth/register", { username: "Drachi", password: "geheim123" });
    expect(reg.status).toBe(201);
    expect(reg.setCookie).toMatch(/HttpOnly/);
    expect(reg.setCookie).toMatch(/Secure/);

    const me = await call("GET", "/api/me");
    expect(me.body.user.username).toBe("Drachi");
    expect(me.body.user.chesscomUsername).toBeNull();

    await call("POST", "/api/auth/logout");
    expect((await call("GET", "/api/me")).status).toBe(401);
  });

  it("verhindert doppelte Benutzernamen (ohne Groß/Klein-Unterschied)", async () => {
    const { call, clearCookie } = setup();
    await call("POST", "/api/auth/register", { username: "Drachi", password: "geheim123" });
    clearCookie();
    const dup = await call("POST", "/api/auth/register", { username: "drachi", password: "anders123" });
    expect(dup.status).toBe(409);
  });

  it("prüft Passwort und sperrt nach 5 Fehlversuchen", async () => {
    const { call, clearCookie } = setup();
    await call("POST", "/api/auth/register", { username: "Drachi", password: "geheim123" });
    clearCookie();
    expect((await call("POST", "/api/auth/login", { username: "drachi", password: "geheim123" })).status).toBe(200);
    clearCookie();
    for (let i = 0; i < 5; i++) {
      expect((await call("POST", "/api/auth/login", { username: "Drachi", password: "falsch123" })).status).toBe(401);
    }
    expect((await call("POST", "/api/auth/login", { username: "Drachi", password: "geheim123" })).status).toBe(429);
  });

  it("lehnt ungültige Eingaben und fremde Origins ab", async () => {
    const { call } = setup();
    expect((await call("POST", "/api/auth/register", { username: "a", password: "geheim123" })).status).toBe(400);
    expect((await call("POST", "/api/auth/register", { username: "abc", password: "kurz" })).status).toBe(400);
    const evil = await call("POST", "/api/auth/register", { username: "abc", password: "geheim123" }, { Origin: "https://evil.test" });
    expect(evil.status).toBe(403);
  });
});

describe("Profil und Analysen", () => {
  it("speichert chess.com-Namen und Analysen pro Nutzer", async () => {
    const { call, clearCookie } = setup();
    await call("POST", "/api/auth/register", { username: "Drachi", password: "geheim123" });
    expect((await call("PUT", "/api/me/chesscom", { username: "hikaru" })).body.user.chesscomUsername).toBe("hikaru");
    expect((await call("PUT", "/api/me/chesscom", { username: "x y" })).status).toBe(400);

    const evalData = { accuracy: { white: 91.2, black: 77.5 }, settings: { engine: "stockfish_19" }, positions: [] };
    expect((await call("PUT", "/api/analyses/abc-123", evalData)).status).toBe(200);
    const list = await call("GET", "/api/analyses?ids=abc-123,unbekannt");
    expect(list.body.analyses).toEqual([{ gameId: "abc-123", accuracyWhite: 91.2, accuracyBlack: 77.5 }]);
    expect((await call("GET", "/api/analyses/abc-123")).body.accuracy.white).toBe(91.2);

    // anderer Nutzer sieht die Analyse nicht
    clearCookie();
    await call("POST", "/api/auth/register", { username: "Andere", password: "geheim123" });
    expect((await call("GET", "/api/analyses/abc-123")).status).toBe(404);
  });

  it("Lichess-Konto verknüpfen und lösen", async () => {
    const { call } = setup();
    await call("POST", "/api/auth/register", { username: "Drachi", password: "geheim123" });
    expect((await call("GET", "/api/me")).body.user.lichessUsername).toBeNull();
    expect((await call("PUT", "/api/me/lichess", { username: "DrNykterstein" })).body.user.lichessUsername).toBe("DrNykterstein");
    expect((await call("GET", "/api/me")).body.user.lichessUsername).toBe("DrNykterstein");
    expect((await call("PUT", "/api/me/lichess", { username: "nicht gültig!" })).status).toBe(400);
    expect((await call("PUT", "/api/me/lichess", { username: "" })).body.user.lichessUsername).toBeNull();
  });

  it("Zusammenfassungen speichern und als Statistik liefern", async () => {
    const { call, clearCookie } = setup();
    await call("POST", "/api/auth/register", { username: "Drachi", password: "geheim123" });
    expect((await call("PUT", "/api/analyses/li-abcd1234/summary", { color: "w" })).status).toBe(404);
    await call("PUT", "/api/analyses/li-abcd1234", { accuracy: { white: 88, black: 70 } });
    const summary = { v: 1, color: "w", accuracy: 88, counts: { brilliant: 1 } };
    expect((await call("PUT", "/api/analyses/li-abcd1234/summary", summary)).status).toBe(200);
    expect((await call("PUT", "/api/analyses/li-abcd1234/summary", "x".repeat(30000))).status).toBe(413);
    const stats = await call("GET", "/api/stats");
    expect(stats.body.analyses).toHaveLength(1);
    expect(stats.body.analyses[0]).toMatchObject({ gameId: "li-abcd1234", accuracyWhite: 88, summary });
    // Neu-Analyse überschreibt die Zusammenfassung nicht
    await call("PUT", "/api/analyses/li-abcd1234", { accuracy: { white: 89, black: 70 } });
    expect((await call("GET", "/api/stats")).body.analyses[0].summary).toEqual(summary);

    clearCookie();
    await call("POST", "/api/auth/register", { username: "Andere", password: "geheim123" });
    expect((await call("GET", "/api/stats")).body.analyses).toEqual([]);
  });

  it("löscht das Konto samt Daten", async () => {
    const { call } = setup();
    await call("POST", "/api/auth/register", { username: "Drachi", password: "geheim123" });
    await call("PUT", "/api/analyses/g1", { accuracy: { white: 1, black: 2 } });
    expect((await call("DELETE", "/api/me")).status).toBe(200);
    expect((await call("POST", "/api/auth/login", { username: "Drachi", password: "geheim123" })).status).toBe(401);
  });
});

describe("Freunde", () => {
  it("Anfrage, Annahme, Statistik und Feed", async () => {
    const a = setup();
    const env2 = a; // gleiche DB über zwei Sitzungen: zweiten Nutzer im selben setup anlegen
    await a.call("POST", "/api/auth/register", { username: "Anna", password: "geheim123" });
    const annaId = (await a.call("GET", "/api/me")).body.user.id;
    await a.call("PUT", "/api/analyses/g1", { accuracy: { white: 91, black: 70 } });
    await a.call("PUT", "/api/analyses/g1/summary", {
      v: 1, accuracy: 91, endTime: 5, counts: { brilliant: 1 },
      ext: { pgn: "1. e4 *", mistakes: [{ fen: "x" }], phases: {} },
    });
    expect((await a.call("GET", "/api/analyses/g1/summary")).body.ext.pgn).toBe("1. e4 *");
    a.clearCookie();
    await env2.call("POST", "/api/auth/register", { username: "Bert", password: "geheim123" });

    expect((await env2.call("POST", "/api/friends", { username: "Niemand" })).status).toBe(404);
    expect((await env2.call("POST", "/api/friends", { username: "Bert" })).body.error).toBe("friend_self");
    expect((await env2.call("POST", "/api/friends", { username: "anna" })).status).toBe(201);
    let list = (await env2.call("GET", "/api/friends")).body;
    expect(list.outgoing[0].username).toBe("Anna");
    // vor der Annahme keine Statistik
    expect((await env2.call("GET", `/api/friends/${annaId}/stats`)).status).toBe(404);

    // Anna nimmt an
    a.clearCookie();
    await a.call("POST", "/api/auth/login", { username: "Anna", password: "geheim123" });
    list = (await a.call("GET", "/api/friends")).body;
    expect(list.incoming[0].username).toBe("Bert");
    const bertId = list.incoming[0].id;
    expect((await a.call("POST", `/api/friends/${bertId}/accept`, {})).status).toBe(200);

    a.clearCookie();
    await env2.call("POST", "/api/auth/login", { username: "Bert", password: "geheim123" });
    list = (await env2.call("GET", "/api/friends")).body;
    expect(list.friends.map((f: { username: string }) => f.username)).toEqual(["Anna"]);
    const stats = (await env2.call("GET", `/api/friends/${annaId}/stats`)).body;
    expect(stats.analyses[0].summary.accuracy).toBe(91);
    expect(stats.analyses[0].summary.ext.pgn).toBeUndefined();
    const feed = (await env2.call("GET", "/api/friends/feed")).body.feed;
    expect(feed[0].username).toBe("Anna");

    expect((await env2.call("DELETE", `/api/friends/${annaId}`)).status).toBe(200);
    expect((await env2.call("GET", "/api/friends")).body.friends).toEqual([]);
  });
});

describe("Importierte Partien", () => {
  it("speichert PGN-Partien pro Nutzer, ohne Duplikate, und löscht sie", async () => {
    const a = setup();
    expect((await a.call("GET", "/api/imported")).status).toBe(401);
    await a.call("POST", "/api/auth/register", { username: "Imp", password: "geheim123" });
    const g = (id: string, t: number) => ({
      id,
      pgn: `[White "A"]\n[Black "B"]\n\n1. e4 e5 *`,
      userColor: "white",
      endTime: t,
    });
    let r = await a.call("POST", "/api/imported", { games: [g("pgn-aa11", 1), g("pgn-bb22", 2)] });
    expect(r.status).toBe(201);
    expect(r.body.added).toBe(2);
    r = await a.call("POST", "/api/imported", { games: [g("pgn-aa11", 1)] });
    expect(r.body.added).toBe(0);
    const list = (await a.call("GET", "/api/imported")).body.games;
    expect(list.map((x: { id: string }) => x.id)).toEqual(["pgn-bb22", "pgn-aa11"]);
    expect(
      (await a.call("POST", "/api/imported", { games: [{ ...g("bad id", 1) }] })).status
    ).toBe(400);
    expect(
      (await a.call("POST", "/api/imported", { games: [{ ...g("pgn-cc33", 1), pgn: "x".repeat(25_000) }] })).status
    ).toBe(400);
    expect((await a.call("DELETE", "/api/imported/pgn-aa11", {})).status).toBe(200);
    expect((await a.call("GET", "/api/imported")).body.games).toHaveLength(1);
  });
});

describe("Pro-Accounts", () => {
  const CODE = "PRO-TEST-AB23-CD45";
  const addCode = async (env: { DB: D1Database }) =>
    env.DB.prepare("INSERT INTO license_codes (code_hash) VALUES (?)")
      .bind(await hashToken(CODE))
      .run();

  it("neue Konten sind normal, ein gültiger Code macht Pro – nur einmal", async () => {
    const { call, env, clearCookie } = setup();
    await addCode(env);
    await call("POST", "/api/auth/register", { username: "Drachi", password: "geheim123" });
    expect((await call("GET", "/api/me")).body.user.pro).toBe(false);

    const wrong = await call("POST", "/api/me/pro", { code: "PRO-XXXX-XXXX-XXXX" });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error).toBe("invalid_license_code");
    expect((await call("POST", "/api/me/pro", { code: "abc" })).status).toBe(400);

    // Groß/Klein und Leerzeichen sind egal
    const ok = await call("POST", "/api/me/pro", { code: " pro-test-ab23-cd45 " });
    expect(ok.status).toBe(200);
    expect(ok.body.user.pro).toBe(true);
    expect((await call("GET", "/api/me")).body.user.pro).toBe(true);

    // derselbe Code klappt bei einem anderen Konto nicht mehr
    clearCookie();
    await call("POST", "/api/auth/register", { username: "Zweiter", password: "geheim123" });
    expect((await call("POST", "/api/me/pro", { code: CODE })).status).toBe(400);
    expect((await call("GET", "/api/me")).body.user.pro).toBe(false);
  });

  it("braucht ein Login", async () => {
    const { call } = setup();
    expect((await call("POST", "/api/me/pro", { code: CODE })).status).toBe(401);
  });

  it("die echten Codes stehen nur gehasht in der Datenbank", async () => {
    const { env } = setup();
    const rows = (await env.DB.prepare("SELECT code_hash FROM license_codes").all<{ code_hash: string }>()).results;
    expect(rows).toHaveLength(10);
    expect(rows.every((r) => /^[0-9a-f]{64}$/.test(r.code_hash))).toBe(true);
  });
});
