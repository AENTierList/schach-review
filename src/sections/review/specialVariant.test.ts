import { describe, expect, it } from "vitest";
import { BRILLIANT_SPECIAL, specialBrilliantVariant } from "./effects";

const sac = (square: string) => ({ movedPiece: true, pieces: [{ square }] });

describe("Spezial-Animation für brillante Züge", () => {
  it("Turm/Läufer nur, wenn die gezogene Figur geopfert wird", () => {
    expect(
      specialBrilliantVariant({ piece: "r", to: "d8", sacrifice: sac("d8") })
    ).toBe(BRILLIANT_SPECIAL.rook);
    expect(
      specialBrilliantVariant({ piece: "b", to: "f7", sacrifice: sac("f7") })
    ).toBe(BRILLIANT_SPECIAL.bishop);
    // Turm zieht, geopfert wird eine andere Figur → allgemeine Animation
    expect(
      specialBrilliantVariant({
        piece: "r",
        to: "d8",
        sacrifice: { movedPiece: false, pieces: [{ square: "d1" }] },
      })
    ).toBeNull();
    expect(specialBrilliantVariant({ piece: "b", to: "c4" })).toBeNull();
  });
  it("Springer bekommt immer den Salto, König/Dame/Bauer nie eine Spezial-Animation", () => {
    expect(specialBrilliantVariant({ piece: "n", to: "f7" })).toBe(
      BRILLIANT_SPECIAL.knight
    );
    expect(
      specialBrilliantVariant({ piece: "k", to: "e2", sacrifice: sac("e2") })
    ).toBeNull();
    expect(
      specialBrilliantVariant({ piece: "q", to: "b8", sacrifice: sac("b8") })
    ).toBeNull();
  });
});
