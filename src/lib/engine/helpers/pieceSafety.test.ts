import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { getSacrifice, isPieceSafe } from "./pieceSafety";

/** FEN nach einer Zugfolge (SAN) */
const after = (...san: string[]) => {
  const g = new Chess();
  for (const m of san) g.move(m);
  return g.fen();
};

describe("Figurensicherheit / Opfer", () => {
  it("Entwicklungszug ist kein Opfer", () => {
    expect(getSacrifice(new Chess().fen(), "e2e4")).toBeNull();
    expect(getSacrifice(after("e4", "e5"), "g1f3")).toBeNull();
  });

  it("gleichwertiger Abtausch ist kein Opfer", () => {
    const fen = after("e4", "e5", "Nf3", "Nc6", "Bb5", "a6");
    expect(getSacrifice(fen, "b5c6")).toBeNull();
  });

  it("Légals Matt: Nxe5 lässt die Dame stehen", () => {
    const fen = after("e4", "e5", "Nf3", "d6", "Bc4", "Bg4", "Nc3", "g6");
    const sac = getSacrifice(fen, "f3e5");
    expect(sac).not.toBeNull();
    expect(sac!.pieces.map((p) => `${p.type}${p.square}`)).toContain("qd1");
  });

  it("Springeropfer auf f7 (Fried Liver)", () => {
    const fen = after(
      "e4",
      "e5",
      "Nf3",
      "Nc6",
      "Bc4",
      "Nf6",
      "Ng5",
      "d5",
      "exd5",
      "Nxd5"
    );
    const sac = getSacrifice(fen, "g5f7");
    expect(sac?.movedPieceSacrificed).toBe(true);
    expect(sac?.pieces[0].type).toBe("n");
  });

  it("gedeckte Figur steht sicher, ungedeckte angegriffene nicht", () => {
    // Springer c3: vom Läufer b4 angegriffen, aber von zwei Bauern gedeckt
    const fen = after("e4", "e5", "Nc3", "Bb4");
    expect(isPieceSafe(fen, "c3")).toBe(true); // gedeckt durch b2/d2
    const fen2 = after("e4", "d5", "Nc3", "d4");
    expect(isPieceSafe(fen2, "c3")).toBe(false); // billigerer Angreifer
  });

  it("Umwandlung ist nie ein Opfer", () => {
    const fen = "8/P6k/8/8/8/8/6K1/1r6 w - - 0 1";
    expect(getSacrifice(fen, "a7a8q")).toBeNull();
  });
});

it("Damenopfer mit Schach (Lasker–Thomas, 11. Dxh7+) bricht nicht ab", () => {
  const sac = getSacrifice(
    "rn3rk1/pbppq1pp/1p2pb2/4N2Q/3PN3/3B4/PPP2PPP/R3K2R w KQ - 6 11",
    "h5h7"
  );
  expect(sac?.movedPieceSacrificed).toBe(true);
  expect(sac?.pieces).toEqual([{ square: "h7", type: "q", color: "w" }]);
});
