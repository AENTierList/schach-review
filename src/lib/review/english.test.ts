/**
 * Englische Fassung: Kommentare, Fazit und Eröffnungskurse.
 * Texte in Konstanten werden beim Laden der Module festgelegt – deshalb
 * werden die Module hier nach dem Umschalten auf Englisch frisch geladen.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import fixtures from "./__fixtures__/games.json";
import type { RawFixture } from "./testing";

const games = fixtures as unknown as Record<string, RawFixture>;

type Mods = {
  buildReview: typeof import("./buildReview").buildReview;
  fixtureToGameEval: typeof import("./testing").fixtureToGameEval;
  summaryText: typeof import("./summary").summaryText;
  COURSES: typeof import("@/lib/openingCourses").COURSES;
  searchCourses: typeof import("@/lib/openingCourses").searchCourses;
  CLASSIFICATION_LABELS: typeof import("@/constants").CLASSIFICATION_LABELS;
};
let m: Mods;

/** Typische deutsche Wörter, die im englischen Text nicht vorkommen dürfen */
const GERMAN =
  /\b(der|die|das|und|nicht|Zug|Züge|Springer|Läufer|Turm|Dame|König|Bauer|Weiß|Schwarz|Matt|Gabel|du|dein|deine|ist|mit|auf)\b|[äöüß]/;
/** Für Kurse ohne Umlaut-Prüfung: Eröffnungsnamen wie „Sämisch“ oder „Grünfeld“ */
const GERMAN_WORDS =
  /\b(der|die|das|und|nicht|Zug|Züge|Springer|Läufer|Turm|Dame|König|Bauern?|Weiß|Schwarz|Zentrum|Figur|Ziehe|Schlage|du|dein|deine|ist|mit|auf|gegen)\b/;

beforeAll(async () => {
  vi.resetModules();
  const i18n = await import("@/lib/i18n");
  i18n.setLangForTests("en");
  const br = await import("./buildReview");
  const t = await import("./testing");
  const s = await import("./summary");
  const oc = await import("@/lib/openingCourses");
  const c = await import("@/constants");
  m = {
    buildReview: br.buildReview,
    fixtureToGameEval: t.fixtureToGameEval,
    summaryText: s.summaryText,
    COURSES: oc.COURSES,
    searchCourses: oc.searchCourses,
    CLASSIFICATION_LABELS: c.CLASSIFICATION_LABELS,
  };
});

const review = (name: string, userColor: "w" | "b") =>
  m.buildReview({
    pgn: games[name].pgn,
    gameEval: m.fixtureToGameEval(games[name]),
    userColor,
  });

describe("English review comments", () => {
  it.each(Object.keys(fixtures))("%s: every comment is English", (name) => {
    const r = review(name, "w");
    for (const mv of r.moves) {
      const where = `${name} ${mv.ply} ${mv.san}: ${mv.comment.title} — ${mv.comment.text}`;
      expect(mv.comment.title, where).not.toMatch(GERMAN);
      expect(mv.comment.text, where).not.toMatch(GERMAN);
      expect(mv.comment.text, where).not.toMatch(/undefined|NaN|\s\s/);
    }
    const text = m.summaryText(r, "w");
    expect(text).not.toMatch(GERMAN);
    expect(text).not.toMatch(/undefined|NaN/);
  });

  it("uses chess.com-style titles and English motif names", () => {
    const opera = review("opera", "w");
    const last = opera.moves[opera.moves.length - 1];
    expect(last.comment.title).toMatch(/checkmate/i);
    const shilling = review("shilling", "w");
    expect(shilling.moves.find((x) => x.san === "Qg5")!.comment.text).toMatch(
      /fork/i
    );
    expect(m.CLASSIFICATION_LABELS).toMatchObject({
      blunder: "Blunder",
      brilliant: "Brilliant",
    });
  });
});

describe("English opening courses", () => {
  it("keeps the same courses, lessons and moves as the German version", async () => {
    const de = (await import("@/data/openingCourses.json")).default as {
      id: string;
      lessons: { id: string; moves: { uci: string }[] }[];
    }[];
    // Masterclasses kommen nicht aus openingCourses.json
    const basic = m.COURSES.filter((c) => c.source !== "masterclass");
    expect(basic.map((c) => c.id)).toEqual(de.map((c) => c.id));
    basic.forEach((c, i) =>
      c.lessons.forEach((l, j) => {
        expect(l.id).toBe(de[i].lessons[j].id);
        expect(l.moves.map((x) => x.uci)).toEqual(
          de[i].lessons[j].moves.map((x) => x.uci)
        );
      })
    );
  });

  it("has English titles, comments and hints everywhere", () => {
    for (const c of m.COURSES) {
      expect(c.title, c.id).not.toMatch(GERMAN_WORDS);
      expect(c.sub, c.id).not.toMatch(GERMAN_WORDS);
      for (const l of c.lessons) {
        expect(l.title, l.id).not.toMatch(GERMAN_WORDS);
        // Partie-Angaben („Bauer, Christian - …, https://lichess.org/…“) sind Namen
        for (const mv of l.moves)
          for (const t of [mv.comment, mv.hint1, mv.hint2])
            if (t && !/^[^,]+, [^,]+ - .*https:\/\/lichess\.org\//.test(t))
              expect(t, `${l.id} ${mv.san}`).not.toMatch(GERMAN_WORDS);
      }
    }
    const coach = m.COURSES.find((c) => c.id === "sizilianisch")!;
    expect(coach.title).toBe("Against the Sicilian");
    expect(coach.lessons[0].moves[0].hint2).toBe(
      "Move the king's pawn two squares."
    );
  });

  it("search finds English and German names", () => {
    expect(m.searchCourses("Ruy Lopez").length).toBeGreaterThan(0);
    expect(m.searchCourses("Sizilianisch").length).toBeGreaterThan(0);
    expect(m.searchCourses("against the french")[0].course.id).toBe(
      "franzoesisch"
    );
  });
});
