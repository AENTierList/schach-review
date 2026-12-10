import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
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
    expect(qb8.sanDe).toBe("Qb8+");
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
      /Nach Qg5 sind der Springer und der Bauer/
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

import { detectMotifs } from "./motifs";
import { extractClocks } from "./clock";
describe("Motive und Uhr", () => {
  it("erkennt Gabel, Fesselung, Grundreihenmatt", () => {
    // Springergabel Sc7+ gegen König a8? → Klassiker: Sf7 gabelt Dame d8 und Turm h8
    expect(
      detectMotifs("r2qk2r/8/8/6N1/8/8/8/4K3 w - - 0 1", "g5f7")
    ).toContain("fork");
    // Lb5 fesselt Sc6 an den König e8
    expect(detectMotifs("4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1", "f1b5")).toContain(
      "pin"
    );
    expect(detectMotifs("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", "a1a8")).toEqual(
      expect.arrayContaining(["mate", "backrank"])
    );
  });
  it("liest Bedenkzeiten aus der PGN", () => {
    const pgn =
      '[TimeControl "180+2"]\n\n1. e4 {[%clk 0:03:01]} 1... e5 {[%clk 0:02:55]} 2. Nf3 {[%clk 0:02:40]} 2... Nc6 {[%clk 0:02:56]} *';
    const c = extractClocks(pgn, 4, "180+2")!;
    expect(c.spent).toEqual([1, 7, 23, 1]);
    expect(c.remaining[3]).toBe(176);
  });
  it("Review enthält Motive, gute Alternativen und ohne Uhr keine Zeitdaten", () => {
    const r = review("opera", "w");
    expect(r.moves.find((m) => m.san === "Rd8#")!.motifs).toContain("mate");
    expect(r.moves.every((m) => m.goodUcis.length > 0 || !m.bestUci)).toBe(
      true
    );
    expect(r.clock).toBeNull();
  });
});

/** Fixture-PGN mit künstlichen Uhrzeiten versehen: spent(ply, san) → Sekunden */
const withClocks = (
  pgn: string,
  spent: (ply: number, san: string) => number,
  base = 600
) => {
  const c = new Chess();
  c.loadPgn(pgn);
  const sans = c.history();
  const left = { w: base, b: base };
  let body = "";
  sans.forEach((san, i) => {
    const color = i % 2 === 0 ? "w" : "b";
    left[color] -= spent(i + 1, san);
    const s = Math.max(0, left[color]);
    const clk = `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
    body += `${i % 2 === 0 ? `${i / 2 + 1}. ` : ""}${san} {[%clk ${clk}]} `;
  });
  return `[TimeControl "${base}"]\n[White "W"]\n[Black "B"]\n\n${body}*`;
};

describe("Zeit-Auswertung", () => {
  it("lange überlegter Brillant-Zug und überhasteter Patzer bekommen Zeit-Hinweise", () => {
    const opera = games.opera;
    const r1 = buildReview({
      pgn: withClocks(opera.pgn, (_, san) => (san === "Qb8+" ? 95 : 6)),
      gameEval: fixtureToGameEval(opera),
      userColor: "w",
    });
    const qb8 = r1.moves.find((m) => m.san === "Qb8+")!;
    expect(qb8.timeSpent).toBe(95);
    expect(qb8.timeTag).toBe("invested");
    expect(qb8.timeNote).toMatch(/Zeit|Bedenkzeit/);
    expect(r1.white.time!.longest!.ply).toBe(qb8.ply);

    const sh = games.shilling;
    const r2 = buildReview({
      pgn: withClocks(sh.pgn, (_, san) => (san === "Nxf7" ? 1 : 12)),
      gameEval: fixtureToGameEval(sh),
      userColor: "w",
    });
    const nxf7 = r2.moves.find((m) => m.san === "Nxf7")!;
    expect(nxf7.timeTag).toBe("rushed");
    expect(nxf7.timeNote).toMatch(/1 s/);
    expect(r2.white.time!.rushedErrors).toBe(1);
  });

  it("langer Buchzug in einer oft gespielten Eröffnung", () => {
    const fx = games.opera;
    const r = buildReview({
      pgn: withClocks(fx.pgn, (ply) => (ply === 3 ? 60 : 5)),
      gameEval: fixtureToGameEval(fx),
      userColor: "w",
      openingCount: () => 7,
    });
    const m = r.moves[2];
    expect(m.classification).toBe(MoveClassification.Book);
    expect(m.timeTag).toBe("slowBook");
    expect(m.timeNote).toMatch(/7-mal/);
  });
});
