import fs from "node:fs";
import path from "node:path";
import { Chess } from "chess.js";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  buildRun,
  checkMove,
  fromLichess,
  loadIndex,
  parseRow,
  pickPuzzle,
  playerColor,
  Puzzle,
  toRow,
} from "./data";
import { DEFAULT_GLICKO, rate } from "./glicko";
import {
  addRun,
  dashboard,
  emptyState,
  highscores,
  mergeState,
  openMistakes,
  readState,
  recordRound,
} from "./store";
import { decodeThemes, encodeThemes, openingTag, THEMES } from "./themes";

const DIR = path.resolve(__dirname, "../../../public/puzzles");
const read = (f: string) => fs.readFileSync(path.join(DIR, f), "utf8");

beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string) => {
    const file = path.join(DIR, url.replace("/puzzles/", ""));
    return fs.existsSync(file)
      ? new Response(fs.readFileSync(file))
      : new Response("", { status: 404 });
  });
});

/** Matt in 1 mit zwei möglichen Matts zählt immer */
const MATE: Puzzle = {
  id: "test1",
  fen: "6k1/5ppp/8/8/8/8/r4PPP/1R2R1K1 b - - 0 1",
  moves: ["a2a3", "e1e8"],
  rating: 900,
  themes: ["mateIn1", "backRankMate"],
  opening: "",
  game: "x",
  plays: 1,
};
const puzzle = (id: string, themes = ["fork"], rating = 1500): Puzzle => ({
  ...MATE,
  id,
  themes,
  rating,
});

describe("Puzzle-Dateien", () => {
  it("alle Lichess-Themen sind da, jede Datei aus dem Index existiert", async () => {
    const index = await loadIndex();
    expect(index.total).toBeGreaterThan(6_000_000);
    expect(index.unique).toBeGreaterThan(300_000);
    expect(Object.keys(index.themes).sort()).toEqual(
      THEMES.map((t) => t.key).sort()
    );
    const missing: string[] = [];
    const check = (dir: string, bands: Record<string, number>) => {
      for (const [b, n] of Object.entries(bands))
        for (let i = 0; i < n; i++)
          if (!fs.existsSync(path.join(DIR, dir, `${b}-${i}.txt`)))
            missing.push(`${dir}/${b}-${i}`);
    };
    check("mix", index.mix.bands);
    for (const [t, s] of Object.entries(index.themes)) check(`t/${t}`, s.bands);
    for (const [o, s] of Object.entries(index.openings)) {
      check(`o/${o.replace(/[^A-Za-z0-9_-]/g, "")}`, s.bands);
      for (const v of Object.keys(s.v))
        if (
          !fs.existsSync(
            path.join(DIR, "v", `${v.replace(/[^A-Za-z0-9_-]/g, "")}.txt`)
          )
        )
          missing.push(v);
    }
    expect(missing).toEqual([]);
  });

  it("Stichprobe je Thema: legale Lösungen, Wertung im Band, Thema stimmt", async () => {
    const index = await loadIndex();
    for (const [theme, set] of Object.entries(index.themes)) {
      for (const b of Object.keys(set.bands)) {
        const p = parseRow(read(`t/${theme}/${b}-0.txt`).split("\n")[0])!;
        expect(p.themes).toContain(theme);
        const c = new Chess(p.fen);
        for (const m of p.moves)
          c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
        expect(p.moves.length % 2).toBe(0);
        if (theme.startsWith("mateIn")) {
          expect(c.isCheckmate()).toBe(true);
          const n = Number(theme.slice(6));
          if (n < 5) expect(p.moves.length).toBe(n * 2);
        }
        if (theme === "underPromotion")
          expect(p.moves.some((m) => /[nbr]$/.test(m) && m.length === 5)).toBe(
            true
          );
      }
    }
  });
});

describe("Auswahl", () => {
  it("nimmt Thema, Farbe und Wertung ernst und wiederholt nichts", async () => {
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const p = (await pickPuzzle({
        angle: { theme: "fork" },
        target: 1520,
        seen,
        color: "b",
      }))!;
      expect(seen.has(p.id)).toBe(false);
      seen.add(p.id);
      expect(p.themes).toContain("fork");
      expect(playerColor(p)).toBe("b");
      expect(Math.abs(p.rating - 1520)).toBeLessThan(150);
    }
  });

  it("Eröffnungen: Familie und Variante; Unbekanntes gibt null", async () => {
    const index = await loadIndex();
    const family = await pickPuzzle({
      angle: { opening: "Sicilian_Defense" },
      target: 1500,
      seen: new Set(),
    });
    expect(family!.opening).toMatch(/^Sicilian_Defense/);
    const v = Object.keys(index.openings.Sicilian_Defense.v)[0];
    const variation = await pickPuzzle({
      angle: { opening: v },
      target: 1500,
      seen: new Set(),
    });
    expect(variation!.opening.startsWith(v)).toBe(true);
    expect(
      await pickPuzzle({
        angle: { opening: "Quatsch" },
        target: 1500,
        seen: new Set(),
      })
    ).toBeNull();
    expect(openingTag("Queen's Gambit Declined")).toBe(
      "Queens_Gambit_Declined"
    );
    expect(index.openings.Queens_Gambit_Declined).toBeTruthy();
  });

  it("Storm/Rennen: gleicher Startwert, gleiche Serie, eine Farbe, steigend", async () => {
    const a = await buildRun("storm", 42);
    const b = await buildRun("storm", 42);
    expect(a.map((p) => p.id)).toEqual(b.map((p) => p.id));
    expect((await buildRun("storm", 43))[0].id).not.toBe(a[0].id);
    expect(a.length).toBe(137);
    expect(new Set(a.map(playerColor)).size).toBe(1);
    const ratings = a.map((p) => p.rating);
    expect(ratings).toEqual([...ratings].sort((x, y) => x - y));
    expect((await buildRun("streak", 7)).length).toBeGreaterThan(130);
  });
});

describe("Züge prüfen", () => {
  it("Lösungszug, falscher Zug, illegaler Zug, Umwandlung", () => {
    const c = new Chess(MATE.fen);
    c.move("Ra3");
    const at = c.fen();
    expect(checkMove(MATE, 1, at, { from: "e1", to: "e8" })).toMatchObject({
      ok: true,
      done: true,
    });
    // anderes Matt zählt auch
    expect(checkMove(MATE, 1, at, { from: "b1", to: "b8" })).toMatchObject({
      ok: true,
      done: true,
    });
    expect(checkMove(MATE, 1, at, { from: "g1", to: "f1" })!.ok).toBe(false);
    expect(checkMove(MATE, 1, at, { from: "g1", to: "g8" })).toBeNull();
  });

  it("Zeile hin und zurück, Lichess-API-Antwort", () => {
    expect(parseRow(toRow(MATE))).toEqual({
      ...MATE,
      fen: "6k1/5ppp/8/8/8/8/r4PPP/1R2R1K1 b - - 0 1",
    });
    expect(decodeThemes(encodeThemes(["pin", "mateIn3"]))).toEqual([
      "pin",
      "mateIn3",
    ]);
    const p = fromLichess({
      game: { id: "abc", pgn: "e4 e5 Bc4 Nc6 Qh5 Nf6" },
      puzzle: {
        id: "zzzzz",
        rating: 800.4,
        plays: 5,
        solution: ["h5f7"],
        themes: ["mateIn1"],
        initialPly: 5,
      },
    });
    expect(p.moves).toEqual(["g8f6", "h5f7"]);
    expect(playerColor(p)).toBe("w");
    expect(p.game).toBe("abc#6");
  });
});

describe("Wertung und Fortschritt", () => {
  it("Glicko-2: Beispielwert, Richtung und schrumpfende Unsicherheit", () => {
    const win = rate(DEFAULT_GLICKO, 1500, true);
    const loss = rate(DEFAULT_GLICKO, 1500, false);
    expect(win.r).toBeGreaterThan(1650);
    expect(loss.r).toBeLessThan(1350);
    expect(win.d).toBeLessThan(350);
    let g = DEFAULT_GLICKO;
    for (let i = 0; i < 200; i++) g = rate(g, 1800, i % 2 === 0);
    expect(Math.abs(g.r - 1800)).toBeLessThan(60);
    expect(g.d).toBeLessThan(100);
  });

  it("zählt jede Aufgabe einmal, Wiederholen heilt Fehler ohne Wertung", () => {
    let s = emptyState();
    const lost = recordRound(s, puzzle("aaaaa"), false, { now: 1 });
    expect(lost.diff).toBeLessThan(0);
    s = lost.state;
    expect(openMistakes(s)).toEqual(["aaaaa"]);
    expect(parseRow(s.failed.aaaaa)!.id).toBe("aaaaa");
    const again = recordRound(s, puzzle("aaaaa"), true, { now: 2 });
    expect(again.diff).toBe(0);
    expect(again.state.glicko).toEqual(s.glicko);
    expect(openMistakes(again.state)).toEqual([]);
    expect(again.state.failed).toEqual({});
    expect(again.state.rounds).toHaveLength(1);
    // Thema mit verratener Lösung zählt weniger, ungewertet gar nicht
    const mix = recordRound(s, puzzle("bbbbb"), true).diff;
    const mate = recordRound(s, puzzle("bbbbb"), true, { theme: "mateIn1" });
    expect(mate.diff).toBeLessThan(mix);
    expect(recordRound(s, puzzle("bbbbb"), true, { rated: false }).diff).toBe(
      0
    );
  });

  it("führt zwei Geräte zusammen", () => {
    const a = recordRound(emptyState(), puzzle("aaaaa"), false, {
      now: 10,
    }).state;
    let b = recordRound(emptyState(), puzzle("bbbbb"), true, { now: 20 }).state;
    b = addRun(b, "storm", { t: 5, score: 12 });
    const fixed = recordRound(a, puzzle("aaaaa"), true, { now: 30 }).state;
    const m = mergeState(a, b);
    expect(m.rounds.map((r) => r[0])).toEqual(["aaaaa", "bbbbb"]);
    expect(m.glicko).toEqual(b.glicko);
    expect(m.storm).toHaveLength(1);
    expect(mergeState(m, b)).toEqual(m);
    expect(openMistakes(mergeState(m, fixed))).toEqual([]);
    expect(readState({ v: 7 })).toEqual(emptyState());
  });

  it("Dashboard und Bestleistungen", () => {
    let s = emptyState();
    const now = Date.now();
    for (let i = 0; i < 8; i++) {
      s = recordRound(s, puzzle(`fork${i}`, ["fork", "short"]), true, {
        now,
      }).state;
      s = recordRound(s, puzzle(`pins${i}`, ["pin", "short"]), i < 2, {
        now,
      }).state;
    }
    s = recordRound(s, puzzle("alt00"), true, {
      now: now - 40 * 86400_000,
    }).state;
    const d = dashboard(s, 30, now);
    expect(d.all).toMatchObject({ n: 16, wins: 10, open: 6 });
    expect(d.weak.map((t) => t.theme)).toEqual(["pin"]);
    expect(d.strong.map((t) => t.theme)).toEqual(["fork"]);
    expect(d.themes[0].theme).toBe("short");
    const runs = [
      { t: now, score: 5 },
      { t: now - 3 * 86400_000, score: 9 },
      { t: now - 90 * 86400_000, score: 20 },
    ];
    expect(highscores(runs, now)).toEqual({
      day: 5,
      week: 9,
      month: 9,
      all: 20,
    });
  });
});
