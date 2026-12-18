import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { COURSES, fenAt, isLearnerMove } from "./openingCourses";

const lessons = COURSES.flatMap((c) =>
  c.lessons.map((l) => [l.id, l, c] as const)
);

describe("Eröffnungskurse", () => {
  it("haben 43 Kurse mit 364 Lektionen", () => {
    expect(COURSES).toHaveLength(43);
    expect(lessons).toHaveLength(364);
  });

  it("sind nach Farbe sortiert: erst Weiß, dann Schwarz, dann beide", () => {
    const order = { w: 0, b: 1, both: 2 };
    const sides = COURSES.map((c) => order[c.side]);
    expect(sides).toEqual([...sides].sort((a, b) => a - b));
    for (const c of COURSES)
      if (c.side !== "both")
        expect(c.lessons.every((l) => l.side === c.side)).toBe(true);
  });

  it("hat keine doppelten Kurse oder IDs", () => {
    const titles = COURSES.map((c) => c.title.toLowerCase());
    expect(new Set(titles).size).toBe(titles.length);
    const ids = [...COURSES.map((c) => c.id), ...lessons.map(([id]) => id)];
    expect(new Set(ids).size).toBe(ids.length);
    // Italienisch gibt es nur noch einmal (OpenRep), nicht auch aus dem Coach
    expect(COURSES.filter((c) => /italienisch/i.test(c.title))).toHaveLength(1);
  });

  it("ist auf Deutsch (keine englischen Figurenkürzel in Texten)", () => {
    const texts = COURSES.flatMap((c) => [
      c.title,
      c.sub,
      ...c.lessons.flatMap((l) => [
        l.title,
        l.goal,
        ...l.moves.map((m) => m.comment ?? ""),
      ]),
    ]);
    const english = texts.filter((t) =>
      /(^|[\s(.])(\d+\.+\s?)?[NBRQ][a-h]?[1-8]?x?[a-h][1-8]/.test(t)
    );
    expect(english).toEqual([]);
  });

  it.each(lessons)(
    "%s: alle Züge legal, mit Tipps für deine Züge",
    (_, l, course) => {
      const c = new Chess();
      l.moves.forEach((m, ply) => {
        const played = c.move(m.san);
        expect(played.from + played.to + (played.promotion ?? "")).toBe(m.uci);
        if (course.source === "coach")
          expect(m.comment?.length).toBeGreaterThan(10);
        if (isLearnerMove(l, ply)) {
          expect(m.hint1).toBeTruthy();
          expect(m.hint2).toBeTruthy();
        }
      });
      expect(fenAt(l, l.moves.length)).toBe(c.fen());
      // Es bleibt mindestens ein eigener Zug zum Üben
      expect(l.moves.some((_m, ply) => isLearnerMove(l, ply))).toBe(true);
      // Vorgespielt wird bis direkt vor einen eigenen Zug
      if (l.drillStartPly)
        expect(l.drillStartPly % 2).toBe(l.side === "w" ? 0 : 1);
    }
  );
});
