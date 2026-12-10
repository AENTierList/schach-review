import { describe, expect, it } from "vitest";
import games from "@/lib/review/__fixtures__/games.json";
import { fixtureToGameEval, RawFixture } from "@/lib/review/testing";
import { buildReview } from "@/lib/review/buildReview";
import { MoveClassification as C } from "@/types/enums";
import { classifyByLoss } from "./moveClassification";

const review = (name: string) => {
  const fx = (games as Record<string, RawFixture>)[name];
  return buildReview({ pgn: fx.pgn, gameEval: fixtureToGameEval(fx) });
};
const at = (name: string, san: string, color: "w" | "b") =>
  review(name).moves.find((m) => m.san === san && m.color === color)
    ?.classification;

describe("Zugbewertung (chess.com-Schwellen)", () => {
  it("Verlust an Gewinnchance → Kategorie", () => {
    expect(classifyByLoss(0.3)).toBe(C.Excellent);
    expect(classifyByLoss(4.4)).toBe(C.Excellent);
    expect(classifyByLoss(4.5)).toBe(C.Good);
    expect(classifyByLoss(8)).toBe(C.Inaccuracy);
    expect(classifyByLoss(12)).toBe(C.Mistake);
    expect(classifyByLoss(22)).toBe(C.Blunder);
    expect(classifyByLoss(60)).toBe(C.Blunder);
  });

  it("bekannte Opfer sind brillant", () => {
    expect(at("opera", "Qb8+", "w")).toBe(C.Brilliant);
    expect(at("friedliver", "Nxf7", "w")).toBe(C.Brilliant);
  });

  it("Matt ist der beste Zug, nicht Großartig", () => {
    expect(at("opera", "Rd8#", "w")).toBe(C.Best);
  });

  it("Großartig bleibt selten", () => {
    for (const name of Object.keys(games)) {
      const r = review(name);
      const greats = r.white.counts.great + r.black.counts.great;
      // taktische Miniaturen haben viele „einzige Züge“, normale Partien kaum
      expect(greats / r.moves.length).toBeLessThan(0.15);
    }
  });

  it("Schäferzug-Falle: Sxf7 ist ein Patzer, Dxg2 wird bestraft", () => {
    expect(at("shilling", "Nxf7", "w")).toBe(C.Blunder);
    expect([C.Great, C.Best]).toContain(at("shilling", "Qxg2", "b"));
  });

  it("Buchzüge nur am Anfang der Partie", () => {
    for (const name of Object.keys(games)) {
      const moves = review(name).moves;
      const firstNonBook = moves.findIndex((m) => m.classification !== C.Book);
      if (firstNonBook < 0) continue;
      expect(
        moves.slice(firstNonBook).some((m) => m.classification === C.Book)
      ).toBe(false);
    }
  });
});
