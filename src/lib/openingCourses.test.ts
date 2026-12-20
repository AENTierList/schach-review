import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import {
  COURSES,
  courseKind,
  courseLevel,
  fenAt,
  isLearnerMove,
  searchCourses,
} from "./openingCourses";

const lessons = COURSES.flatMap((c) =>
  c.lessons.map((l) => [l.id, l, c] as const)
);

describe("Eröffnungskurse", () => {
  it("haben 43 Basic-Kurse mit 364 Lektionen", () => {
    const basic = COURSES.filter((c) => courseLevel(c) === "basic");
    expect(basic).toHaveLength(43);
    expect(basic.flatMap((c) => c.lessons)).toHaveLength(364);
  });

  it("hat die Masterclass Hyperbeschleunigter Drache als Advanced-Kurs", () => {
    const had = COURSES.find((c) => c.id === "mc-had")!;
    expect(courseLevel(had)).toBe("advanced");
    expect(had.side).toBe("b");
    // jede Variante der Studie ist eine Lektion
    expect(had.lessons).toHaveLength(843);
    expect(new Set(had.lessons.map((l) => l.chapter)).size).toBe(12);
    // Hauptlinie zuerst, Züge 1:1 aus der Studie
    expect(had.lessons[0].moves.slice(0, 8).map((m) => m.san)).toEqual([
      "e4",
      "c5",
      "Nf3",
      "g6",
      "d4",
      "cxd4",
      "Nxd4",
      "Nc6",
    ]);
    const moves = had.lessons.flatMap((l) => l.moves);
    expect(moves.some((m) => m.arrows?.length)).toBe(true);
    expect(moves.some((m) => m.nag === "!?")).toBe(true);
    expect(
      moves.some((m) => m.comment?.includes("https://lichess.org/JXRp5wxe"))
    ).toBe(true);
  });

  it("hat die Masterclass Nimzo-Indisch als Advanced-Kurs", () => {
    const nimzo = COURSES.find((c) => c.id === "mc-nimzo")!;
    expect(courseLevel(nimzo)).toBe("advanced");
    expect(nimzo.side).toBe("b");
    expect(nimzo.lessons).toHaveLength(71);
    expect(new Set(nimzo.lessons.map((l) => l.chapter)).size).toBe(10);
    expect(nimzo.lessons[0].moves.slice(0, 8).map((m) => m.san)).toEqual([
      "d4",
      "Nf6",
      "c4",
      "e6",
      "Nc3",
      "Bb4",
      "Nf3",
      "b6",
    ]);
    // 1…d5 gegen London kommt als letztes Kapitel
    expect(nimzo.lessons.at(-1)!.moves[1].san).toBe("d5");
    const moves = nimzo.lessons.flatMap((l) => l.moves);
    expect(moves.some((m) => m.squares?.length)).toBe(true);
    // Studien-Befehle wie [%evp …] und [%anno …] landen nicht im Text
    expect(moves.some((m) => m.comment?.includes("[%"))).toBe(false);
    expect(
      moves.some((m) => m.comment?.startsWith("Warum spielen wir den Läufer"))
    ).toBe(true);
  });

  it("benennt auch Drachen- und Nimzo-Lektionen nach Lichess", () => {
    for (const id of ["mc-had", "mc-nimzo"]) {
      const c = COURSES.find((x) => x.id === id)!;
      expect(c.lessons.every((l) => /^[A-Z]/.test(l.title))).toBe(true);
    }
    const nimzo = COURSES.find((x) => x.id === "mc-nimzo")!;
    expect(nimzo.lessons[0].title).toMatch(/^Nimzo-Indian Defense/);
    const had = COURSES.find((x) => x.id === "mc-had")!;
    expect(
      had.lessons.some((l) => l.title.includes("Hyperaccelerated Dragon"))
    ).toBe(true);
  });

  it("benennt die 1.e4-Lektionen nach der Lichess-Eröffnungsdatenbank", () => {
    const rep = COURSES.find((c) => c.id === "mc-e4")!;
    const fav = rep.lessons.find((l) =>
      l.moves.some((m) => m.comment?.includes("Lieblingslinie"))
    )!;
    expect(fav.title).toBe("Ruy Lopez: Morphy Defense, Arkhangelsk Variation");
    expect(fav.goal).toBe("8.Re1 O-O 9.Nc3 · Linie bis 11…g5");
    expect(fav.id).toBe("mc-e4-583");
    expect(rep.lessons.every((l) => /^[A-Z]/.test(l.title))).toBe(true);
    // Warnung nur bei eigenen Fehlern (?, ??, ?!), nicht bei „!?“
    const warned = rep.lessons.filter((l) => l.tag === "Warnung");
    expect(warned).toHaveLength(2);
    expect(warned.map((l) => l.title)).not.toContain(
      "Caro-Kann Defense: Two Knights Attack, Mindeno Variation, Exchange Line"
    );
  });

  it("hat das 1.e4-Repertoire als Advanced-Repertoire mit Lieblingslinie", () => {
    const rep = COURSES.find((c) => c.id === "mc-e4")!;
    expect(courseLevel(rep)).toBe("advanced");
    expect(courseKind(rep)).toBe("repertoire");
    expect(rep.side).toBe("w");
    expect(rep.lessons).toHaveLength(836);
    expect(new Set(rep.lessons.map((l) => l.chapter)).size).toBe(17);
    // eingefügte Linie: 7…Bc5 8.Re1 O-O 9.Nc3 d6 10.Bg5 h6 11.Bh4 g5 neben 8.Nc3
    const fav = rep.lessons.find((l) =>
      l.moves.some((m) => m.comment?.includes("Lieblingslinie"))
    )!;
    expect(fav.moves.slice(12).map((m) => m.san)).toEqual([
      "d3",
      "Bc5",
      "Re1",
      "O-O",
      "Nc3",
      "d6",
      "Bg5",
      "h6",
      "Bh4",
      "g5",
    ]);
    expect(fav.moves[20].san).toBe("Bh4");
    expect(fav.moves[20].comment).toContain("Lieblingslinie");
    expect(
      fav.moves.filter((m) => m.comment?.includes("Lieblingslinie"))
    ).toHaveLength(1);
    // die alte Einfügung nach 7…Be7 gibt es nicht mehr
    expect(
      rep.lessons.filter((l) =>
        l.moves.some((m) => m.comment?.includes("Lieblingslinie"))
      )
    ).toHaveLength(1);
    // Bewertungen ([%eval]) landen nicht im Text, alle anderen Kurse sind „Opening“
    const moves = rep.lessons.flatMap((l) => l.moves);
    expect(moves.some((m) => m.comment?.includes("[%"))).toBe(false);
    expect(
      COURSES.filter((c) => c.id !== "mc-e4" && courseKind(c) === "repertoire")
    ).toHaveLength(0);
    // Prinzipien und Fallen sind keine Eröffnungen
    const kind = (id: string) => courseKind(COURSES.find((c) => c.id === id)!);
    expect(kind("og-opening-principles")).toBe("principles");
    expect(kind("og-opening-principles-black")).toBe("principles");
    expect(kind("or-punish-bad-moves")).toBe("traps");
    expect(kind("og-opening-traps")).toBe("traps");
    expect(kind("or-italian")).toBe("opening");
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

  it("nutzt die klassische Notation N, B, R, Q, K (keine S, L, T, D)", () => {
    const texts = COURSES.flatMap((c) => [
      c.title,
      c.sub,
      ...c.lessons.flatMap((l) => [
        l.title,
        l.goal,
        ...l.moves.map((m) => m.comment ?? ""),
      ]),
    ]);
    const german = texts.filter((t) =>
      /(^|[\s(.])(\d+\.+\s?)?[SLTD][a-h]?[1-8]?x?[a-h][1-8]/.test(t)
    );
    expect(german).toEqual([]);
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

describe("Kurssuche", () => {
  const ids = (q: string) => searchCourses(q).map((m) => m.course.id);

  it("findet deutsche und englische Namen, ohne Groß-/Kleinschreibung", () => {
    expect(ids("spanisch")).toContain("og-ruy-lopez");
    expect(ids("Ruy Lopez")).toContain("og-ruy-lopez");
    expect(ids("NAJDORF")).toEqual(["og-sicilian-najdorf"]);
    expect(ids("konigsgambit")).toContain("og-kings-gambit");
  });

  it("findet einzelne Lektionen über ihren Titel", () => {
    const m = searchCourses("Elefantenfalle");
    expect(m.length).toBeGreaterThan(0);
    expect(m.some((x) => x.lessons.length > 0)).toBe(true);
  });

  it("liefert nichts für leere oder unpassende Suchen", () => {
    expect(searchCourses("  ")).toEqual([]);
    expect(searchCourses("xyzxyz")).toEqual([]);
  });
});
