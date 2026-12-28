import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyUserData,
  collectUserData,
  emptyUserData,
  mergeUserData,
  readUserData,
  toUpload,
} from "./userData";

const mem = new Map<string, string>();
const events: string[] = [];
vi.stubGlobal("localStorage", {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
});
vi.stubGlobal(
  "StorageEvent",
  class {
    key: string;
    constructor(_: string, init: { key: string }) {
      this.key = init.key;
    }
  }
);
vi.stubGlobal("window", {
  dispatchEvent: (e: { key: string }) => events.push(e.key),
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  mem.clear();
  events.length = 0;
});

const tr = (box: number, last: number, solved = 1, failed = 0) => ({
  box,
  due: last + 5,
  solved,
  failed,
  last,
});
const co = (perfect: number, done: number, at: number) => ({
  perfect,
  done,
  lastMistakes: 0,
  at,
});
/** Ein Gerät gleicht sich mit dem Konto ab; liefert den neuen Stand im Konto. */
const sync = (user: string, account: unknown, now: number) => {
  const merged = mergeUserData(
    collectUserData(user, now),
    readUserData(account)
  );
  const result = applyUserData(user, merged);
  return { account: toUpload(merged), ...result };
};
/** localStorage eines anderen Geräts bzw. einer anderen Adresse */
const device = (entries: Record<string, string> = {}) => {
  const own = new Map(Object.entries(entries));
  return <T>(fn: () => T): T => {
    const saved = new Map(mem);
    mem.clear();
    own.forEach((v, k) => mem.set(k, v));
    const out = fn();
    own.clear();
    mem.forEach((v, k) => own.set(k, v));
    mem.clear();
    saved.forEach((v, k) => mem.set(k, v));
    return out;
  };
};

describe("mergeUserData", () => {
  const a = {
    ...emptyUserData(),
    training: { x: tr(2, 100, 5, 1), y: tr(1, 50) },
    courses: { l1: co(1, 4, 10) },
    settings: { lang: { w: "en", t: 9 }, boardTheme: { w: '"lila"', t: 1 } },
  };
  const b = {
    ...emptyUserData(),
    training: { x: tr(0, 200, 3, 2), z: tr(3, 70) },
    courses: { l1: co(3, 3, 20), l2: co(0, 1, 5) },
    settings: { lang: { w: "de", t: 5 }, boardTheme: { w: '"niki"', t: 1 } },
  };
  it("jüngerer Eintrag gilt, Zähler gehen nie zurück, nichts geht verloren", () => {
    const m = mergeUserData(a, b);
    expect(m.training.x).toEqual({ ...tr(0, 200), solved: 5, failed: 2 });
    expect(Object.keys(m.training)).toEqual(["x", "y", "z"]);
    expect(m.courses).toEqual({ l1: co(3, 4, 20), l2: co(0, 1, 5) });
    expect(m.settings.lang.w).toBe("en");
    expect(m.settings.boardTheme.w).toBe('"niki"');
  });
  it("mehrfach zusammenführen ändert nichts", () => {
    const m = mergeUserData(a, b);
    expect(JSON.stringify(mergeUserData(m, b))).toBe(JSON.stringify(m));
    expect(JSON.stringify(mergeUserData(a, m))).toBe(JSON.stringify(m));
    expect(JSON.stringify(mergeUserData(m, m))).toBe(JSON.stringify(m));
  });
});

describe("readUserData", () => {
  it("wirft Unbrauchbares weg", () => {
    expect(readUserData(null)).toEqual(emptyUserData());
    expect(
      readUserData({
        training: { a: tr(1, 1), b: { box: "1" }, c: null },
        courses: [1],
        settings: {
          lang: { w: "fr", t: 1 },
          boardTheme: { w: "{kaputt", t: 1 },
          fremd: { w: "x", t: 1 },
          themeMode: { w: '"light"', t: 3 },
        },
      })
    ).toEqual({
      v: 1,
      training: { a: tr(1, 1) },
      courses: {},
      settings: { themeMode: { w: '"light"', t: 3 } },
    });
  });
});

describe("Umzug und mehrere Geräte", () => {
  it("bringt den Stand der alten Adresse auf die neue", () => {
    const oldSite = device({
      "training:v1": JSON.stringify({ m1: tr(3, 100, 7) }),
      openingProgress: JSON.stringify({ l1: co(2, 2, 90) }),
      boardTheme: '"lila"',
      lang: "en",
      notifyAnalysis: "true",
    });
    const newSite = device();
    // neue Adresse zuerst geöffnet: lädt nichts Falsches hoch
    let account: unknown = newSite(() => sync("u", null, 1000)).account;
    expect(account).toEqual(emptyUserData());
    account = oldSite(() => sync("u", account, 2000)).account;
    const r = newSite(() => {
      const res = sync("u", account, 3000);
      return { ...res, stored: new Map(mem) };
    });
    expect(r.changed && r.langChanged).toBe(true);
    expect(r.stored.get("lang")).toBe("en");
    expect(r.stored.get("boardTheme")).toBe('"lila"');
    expect(r.stored.has("notifyAnalysis")).toBe(false);
    expect(JSON.parse(r.stored.get("training:v1")!).m1.solved).toBe(7);
    expect(JSON.parse(r.stored.get("openingProgress")!).l1.perfect).toBe(2);
    expect(events).toContain("boardTheme");
    // danach ist Ruhe
    expect(newSite(() => sync("u", account, 4000)).changed).toBe(false);
  });

  it("die letzte Änderung einer Einstellung gewinnt auf allen Geräten", () => {
    const a = device({ boardTheme: '"lila"' });
    const b = device({ boardTheme: '"niki"' });
    let acc: unknown = a(() => sync("u", null, 10)).account;
    acc = b(() => sync("u", acc, 20)).account;
    acc = b(() => {
      mem.set("boardTheme", '"braun"');
      return sync("u", acc, 30);
    }).account;
    a(() => {
      sync("u", acc, 40);
      expect(mem.get("boardTheme")).toBe('"braun"');
    });
  });

  it("Sprache ohne Neuladen: bleibt am Gerät, geht im Konto nicht verloren", () => {
    mem.set("lang", "de");
    sync("u", null, 10);
    const acc = {
      ...emptyUserData(),
      settings: { lang: { w: "en", t: 50 } },
    };
    const merged = mergeUserData(collectUserData("u", 60), acc);
    expect(applyUserData("u", merged, false).langChanged).toBe(false);
    expect(mem.get("lang")).toBe("de");
    const again = mergeUserData(collectUserData("u", 70), acc);
    expect(toUpload(again).settings.lang).toEqual({ w: "en", t: 50 });
    expect(applyUserData("u", again).langChanged).toBe(true);
  });

  it("zwei Konten auf einem Gerät: nichts vermischt sich, nichts geht verloren", () => {
    mem.set("training:v1", JSON.stringify({ m1: tr(1, 5) }));
    mem.set("boardTheme", '"lila"');
    sync("anna", null, 10);
    // offline noch etwas gelernt, dann meldet sich Bert an
    mem.set("training:v1", JSON.stringify({ m1: tr(2, 15) }));
    const bert = sync("bert", null, 20).account;
    expect(bert).toEqual(emptyUserData());
    expect(mem.get("training:v1")).toBe("{}");
    mem.set("boardTheme", '"niki"');
    expect(sync("bert", bert, 30).account.settings.boardTheme.t).toBe(30);
    const anna = sync("anna", null, 40).account;
    expect(anna.training.m1.box).toBe(2);
    expect(anna.settings.boardTheme.w).toBe('"lila"');
    expect(mem.get("boardTheme")).toBe('"lila"');
  });
});
