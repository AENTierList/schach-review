import { describe, expect, it } from "vitest";
import {
  importedToSummary,
  mostFrequentPlayer,
  splitPgnGames,
  toImportRow,
} from "./importedGames";

const TWO = `[Event "rated bullet game"]
[Site "https://lichess.org/game/abc"]
[Date "2026.11.10"]
[White "Me"]
[Black "Opp"]
[Result "1-0"]
[WhiteElo "1500"]
[BlackElo "1400"]
[TimeControl "60+0"]
[UTCTime "10:22:41"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0

[Event "rated bullet game"]
[Date "2026.11.10"]
[White "Other"]
[Black "me"]
[Result "1/2-1/2"]

1. d4 d5 1/2-1/2
`;

describe("importierte Partien", () => {
  it("trennt mehrere Partien und erkennt den Spieler", () => {
    const games = splitPgnGames(TWO);
    expect(games).toHaveLength(2);
    expect(mostFrequentPlayer(games)).toBe("Me");
    const rows = games.map((g) => toImportRow(g, "Me"));
    expect(rows.map((r) => r.userColor)).toEqual(["white", "black"]);
    expect(rows[0].endTime).toBe(Date.UTC(2026, 10, 10, 10, 22, 41));
    expect(rows[0].id).toMatch(/^pgn-[0-9a-f]+$/);
    expect(rows[0].id).not.toBe(rows[1].id);
  });

  it("wandelt in einen Listeneintrag um", () => {
    const [g] = splitPgnGames(TWO);
    const s = importedToSummary(toImportRow(g, "Me"))!;
    expect(s.source).toBe("pgn");
    expect(s.outcome).toBe("win");
    expect(s.reason).toBe("Schachmatt");
    expect(s.timeClass).toBe("bullet");
    expect(s.url).toBe("https://lichess.org/game/abc");
    expect(s.white.rating).toBe(1500);
    expect(s.moves).toBe(4);
  });
});
