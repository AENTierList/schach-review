import { describe, expect, it } from "vitest";
import { extractClocks, formatSeconds, withPreciseClocks } from "./clock";

describe("formatSeconds", () => {
  it("zeigt Bruchteile statt 0 s", () => {
    expect(formatSeconds(0)).toBe("0 s");
    expect(formatSeconds(0.43)).toBe("0,43 s");
    expect(formatSeconds(0.4)).toBe("0,4 s");
    expect(formatSeconds(3.4)).toBe("3,4 s");
    expect(formatSeconds(12.34)).toBe("12,3 s");
    expect(formatSeconds(8)).toBe("8 s");
    expect(formatSeconds(75)).toBe("1:15 min");
  });
});

describe("withPreciseClocks", () => {
  const pgn =
    '[Event "x"]\n\n1. e4 { [%clk 0:01:00] } 1... e5 { [%clk 0:01:00] } 2. Nf3 { [%clk 0:00:59] } 2... Nc6 { [%clk 0:00:59] } *';

  it("ersetzt sekundengenaue Uhren durch Hundertstel", () => {
    const out = withPreciseClocks(pgn, [6000, 5990, 5957, 5912]);
    expect(out).toContain("[%clk 0:00:59.57]");
    const c = extractClocks(out, 4, "60+0")!;
    expect(c.spent).toEqual([0, 0.1, 0.43, 0.78]);
  });

  it("lässt die PGN bei unpassender Anzahl unverändert", () => {
    expect(withPreciseClocks(pgn, [6000])).toBe(pgn);
    expect(withPreciseClocks(pgn, [6000, 5990, 3000, 5912])).toBe(pgn);
    // ein Zusatzwert am Ende (Zeitüberschreitung) ist erlaubt
    expect(withPreciseClocks(pgn, [6000, 5990, 5957, 5912, 0])).toContain(
      "[%clk 0:00:59.12]"
    );
    expect(withPreciseClocks(pgn, undefined)).toBe(pgn);
  });
});
