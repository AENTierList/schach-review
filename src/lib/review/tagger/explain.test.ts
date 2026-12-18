import { describe, expect, it } from "vitest";
import cases from "./lichessCases.json";
import { allowedText, findTactic, missedText, playedText } from "./explain";

type Case = {
  rule: string;
  id: string;
  fen: string;
  line: string;
  expect?: boolean;
};
const all = cases as Case[];

describe("Sätze aus Lichess-Motiven", () => {
  it("Springergabel: Satz für erlaubt, verpasst und gespielt", () => {
    // Schwarz zieht h6?, Weiß gabelt mit Sc7+ König und Turm
    const t = findTactic("r3k3/7p/8/3N4/8/8/8/4K3 b - - 0 1", [
      "h7h6",
      "d5c7",
      "e8d7",
      "c7a8",
      "d7c8",
    ])!;
    expect(t.main.kind).toBe("fork");
    expect(t.gain).toBe(5);
    expect(missedText(t)).toBe(
      "Möglich war 2. Nc7+ – eine Gabel gegen den König und den Turm – das gewinnt einen Turm (2. Nc7+ Kd7 3. Nxa8)"
    );
    expect(allowedText(t, "b", true)).toMatch(
      /^Das erlaubt deinem Gegner eine Gabel/
    );
    expect(allowedText(t, "b", false)).toMatch(/^Das erlaubt Weiß eine Gabel/);
    expect(playedText(t)).toMatch(
      /^Das ist eine Gabel gegen den König und den Turm/
    );
  });

  it("Zurückschlagen ist keine Taktik", () => {
    // 1. e4 d5 2. exd5 Dxd5: nur ein Abtausch
    const t = findTactic(
      "rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
      ["e4d5", "d8d5", "b1c3", "d5a5"]
    );
    expect(t).toBeNull();
  });

  it("ohne Bestätigung der Engine kein Motiv", () => {
    const c = all.find((x) => x.rule === "fork" && x.expect)!;
    expect(findTactic(c.fen, c.line.split(" "), { cp: 40 })).toBeNull();
  });

  it("Matt: verpasstes Grundreihenmatt wird benannt", () => {
    // Schwarz zieht Kh8?, Weiß setzt mit Td8 matt
    const t = findTactic("6k1/5ppp/8/8/8/8/3R1PPP/6K1 b - - 0 1", [
      "g8h8",
      "d2d8",
    ]);
    expect(t?.mate).toBe(true);
    expect(missedText(t!)).toContain("Grundreihenmatt");
  });
});
