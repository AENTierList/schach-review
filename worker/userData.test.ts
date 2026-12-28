import { describe, expect, it } from "vitest";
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

describe("Fortschritt und Einstellungen im Konto", () => {
  it("speichert je Konto, prüft Eingaben und löscht mit dem Konto", async () => {
    const { client, env } = setup();
    const a = await client("Anna");
    const b = await client("Bert");
    expect((await a("GET", "/api/user-data")).body.data).toBeNull();
    const data = { v: 1, training: { x: { box: 1 } }, courses: {}, settings: { lang: { w: "en", t: 5 } } };
    expect((await a("PUT", "/api/user-data", { ...data, extra: 1 })).status).toBe(200);
    expect((await a("GET", "/api/user-data")).body.data).toEqual(data);
    expect((await b("GET", "/api/user-data")).body.data).toBeNull();
    for (const bad of [null, [], { ...data, v: 2 }, { ...data, courses: [] }, { v: 1, training: {} }])
      expect((await a("PUT", "/api/user-data", bad)).status).toBe(400);
    expect((await a("PUT", "/api/user-data", { ...data, training: { x: "x".repeat(1_100_000) } })).status).toBe(413);
    await a("POST", "/api/auth/logout", {});
    expect((await a("GET", "/api/user-data")).status).toBe(401);
    await a("POST", "/api/auth/login", { username: "Anna", password: "geheim123" });
    await a("DELETE", "/api/me", {});
    expect(await env.DB.prepare("SELECT * FROM user_data").first()).toBeNull();
  });
});
