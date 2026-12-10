import { describe, expect, it } from "vitest";
import { getLineWinPercentage } from "./winPercentage";

const line = (cp?: number, mate?: number) => ({
  pv: [],
  depth: 10,
  multiPv: 1,
  cp,
  mate,
});

describe("getLineWinPercentage", () => {
  it("ist bei 0 cp genau 50 %", () => {
    expect(getLineWinPercentage(line(0))).toBe(50);
  });

  it("ist symmetrisch", () => {
    const plus = getLineWinPercentage(line(150));
    const minus = getLineWinPercentage(line(-150));
    expect(plus + minus).toBeCloseTo(100, 10);
  });

  it("entspricht der Lichess-Formel", () => {
    const cp = 300;
    const expected = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
    expect(getLineWinPercentage(line(cp))).toBeCloseTo(expected, 10);
  });

  it("begrenzt cp auf ±1000", () => {
    expect(getLineWinPercentage(line(5000))).toBe(
      getLineWinPercentage(line(1000))
    );
  });

  it("bewertet Matt als 100 bzw. 0", () => {
    expect(getLineWinPercentage(line(undefined, 3))).toBe(100);
    expect(getLineWinPercentage(line(undefined, -2))).toBe(0);
  });
});
