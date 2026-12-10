import { describe, expect, it } from "vitest";
import { MoveClassification } from "@/types/enums";
import fixtures from "./__fixtures__/games.json";
import { buildReview } from "./buildReview";
import { fixtureToGameEval, RawFixture } from "./testing";

const games = fixtures as unknown as Record<string, RawFixture>;
const review = (name: string, userColor?: "w" | "b") =>
  buildReview({
    pgn: games[name].pgn,
    gameEval: fixtureToGameEval(games[name]),
    userColor,
  });

describe("buildReview mit echten Engine-Daten", () => {
  it.each(Object.keys(games))(
    "%s: jeder Zug hat Kategorie und Kommentar",
    (name) => {
      const r = review(name, "w");
      expect(r.moves.length).toBe(games[name].fens.length - 1);
      for (const m of r.moves) {
        expect(m.classification, `Zug ${m.ply} ${m.san}`).toBeDefined();
        expect(m.comment.title).toContain(m.sanDe);
        expect(m.comment.text.length, `Zug ${m.ply} ${m.san}`).toBeGreaterThan(
          8
        );
        // keine Platzhalter, keine doppelten Satzzeichen, keine englischen Figurenbuchstaben im Text
        expect(m.comment.text).not.toMatch(/undefined|NaN|\.\.(?!\.)|\s\s/);
      }
      const total = (c: Record<string, number>) =>
        Object.values(c).reduce((a, b) => a + b, 0);
      expect(total(r.white.counts) + total(r.black.counts)).toBe(
        r.moves.length
      );
      expect(r.white.accuracy).toBeGreaterThanOrEqual(0);
      expect(r.white.accuracy).toBeLessThanOrEqual(100);
      if (process.env.PRINT_COMMENTS) {
        for (const m of r.moves)
          console.log(
            `${name} ${m.moveNumber}${m.color === "w" ? "." : "..."} ${m.sanDe} [${m.classification}] ${m.evalLabel} | ${m.comment.title} — ${m.comment.text}`
          );
      }
    }
  );

  it("Opera-Partie: Matt am Ende, Morphys Opfer werden erkannt", () => {
    const r = review("opera", "w");
    const last = r.moves[r.moves.length - 1];
    expect(last.isMate).toBe(true);
    expect(last.comment.title).toMatch(/Schachmatt/);
    const qb8 = r.moves.find((m) => m.san === "Qb8+")!;
    expect(qb8.sanDe).toBe("Db8+");
    expect([
      MoveClassification.Brilliant,
      MoveClassification.Great,
      MoveClassification.Best,
    ]).toContain(qb8.classification);
    expect(r.white.accuracy).toBeGreaterThan(r.black.accuracy);
  });

  it("Blackburne-Shilling-Falle: Weiß patzt, Schwarz setzt matt", () => {
    const r = review("shilling", "w");
    const nxf7 = r.moves.find((m) => m.san === "Nxf7")!;
    expect([MoveClassification.Mistake, MoveClassification.Blunder]).toContain(
      nxf7.classification
    );
    // Der Kommentar nennt die Konsequenz oder den besseren Zug
    expect(nxf7.comment.text).toMatch(
      /Besser|Stärker|Engine|Matt|gewinnt|verloren/
    );
    expect(r.moves[r.moves.length - 1].comment.title).toMatch(/Schachmatt/);
  });

  it("Kommentare erkennen Gabel, Schachabwehr, Zwischenstellen und Konsequenzen", () => {
    const shilling = review("shilling", "w");
    expect(shilling.moves.find((m) => m.san === "Qg5")!.comment.text).toMatch(
      /Gabel/
    );
    expect(shilling.moves.find((m) => m.san === "Nxe5")!.comment.text).toMatch(
      /Nach Dg5 sind der Springer und der Bauer/
    );
    const opera = review("opera", "w");
    expect(opera.moves.find((m) => m.san === "Nbd7")!.comment.text).toMatch(
      /dazwischen/
    );
    expect(opera.moves.find((m) => m.san === "Bxd7+")!.comment.text).toMatch(
      /Gabel/
    );
    const fried = review("friedliver", "w");
    expect(fried.moves.find((m) => m.san === "Kd1")!.comment.text).toMatch(
      /Schach aus/
    );
    expect(fried.moves.find((m) => m.san === "e7")!.comment.text).toMatch(
      /hängt/
    );
    // „du“ nur für die eigene Farbe
    expect(
      fried.moves
        .filter((m) => m.color === "b")
        .every((m) => !/\bdu\b|\bDu\b/.test(m.comment.text))
    ).toBe(true);
  });

  it("Phasen-Genauigkeit liegt im gültigen Bereich", () => {
    const r = review("amateur");
    for (const p of [r.white.phases, r.black.phases])
      for (const v of Object.values(p))
        if (v !== null) expect(v).toBeGreaterThanOrEqual(0);
    expect(r.white.phases.opening).not.toBeNull();
  });
});

import { summaryText } from "./summary";
describe("summaryText", () => {
  it("formuliert ein Fazit aus Sicht des Nutzers", () => {
    const r = review("shilling", "b");
    const text = summaryText(r, "b");
    expect(text).toMatch(/^(Eine|Starke|Solide|Da war)/);
    expect(text).not.toMatch(/undefined|NaN/);
    const w = summaryText(review("shilling", "w"), "w");
    expect(w).toMatch(/Patzer/);
  });
});
