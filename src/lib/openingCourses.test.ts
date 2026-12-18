import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { COURSES, fenAt, isLearnerMove } from "./openingCourses";

describe("Eröffnungskurse", () => {
  it("haben 4 Kurse mit 19 Lektionen", () => {
    expect(COURSES.map((c) => c.lessons.length)).toEqual([10, 3, 3, 3]);
  });

  it.each(COURSES.flatMap((c) => c.lessons).map((l) => [l.id, l] as const))(
    "%s: alle Züge legal, erklärt und mit Tipps",
    (_, l) => {
      const c = new Chess();
      l.moves.forEach((m, ply) => {
        const played = c.move(m.san);
        expect(played.from + played.to + (played.promotion ?? "")).toBe(m.uci);
        expect(m.comment?.length).toBeGreaterThan(10);
        if (isLearnerMove(l, ply)) {
          expect(m.hint1).toBeTruthy();
          expect(m.hint2).toBeTruthy();
        }
      });
      expect(fenAt(l, l.moves.length)).toBe(c.fen());
    }
  );
});
