import { describe, expect, it } from "vitest";
import { brilliantPosition, collectBrilliants } from "./brilliants";
import { AnalyzedGame } from "./profileStats";
import { weeklyReport } from "./profileExt";

const PGN =
  '[White "A"]\n[Black "B"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0';

const game = (
  gameId: string,
  endTime: number,
  brilliants: { ply: number; san: string }[],
  pgn: string | null = PGN
) =>
  ({
    gameId,
    v: 1,
    source: "chesscom",
    color: "w",
    timeClass: "blitz",
    endTime,
    outcome: "win",
    opponent: `Opp-${gameId}`,
    accuracy: 90,
    opponentAccuracy: 60,
    moves: 4,
    counts: { brilliant: brilliants.length },
    ext: { brilliants, pgn: pgn ?? undefined, mistakes: [] },
  }) as unknown as AnalyzedGame;

describe("brilliantPosition", () => {
  it("liefert Stellung vor und nach dem Zug", () => {
    const p = brilliantPosition(PGN, 7)!;
    expect(p.san).toBe("Qxf7#");
    expect(p.from).toBe("h5");
    expect(p.to).toBe("f7");
    expect(p.moveNo).toBe(4);
    expect(p.fenBefore).toBe(
      "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4"
    );
    expect(p.fenAfter.startsWith("r1bqkb1r/pppp1Qpp/")).toBe(true);
  });

  it("Zug von Schwarz und ungültige Eingaben", () => {
    expect(brilliantPosition(PGN, 6)?.san).toBe("Nf6");
    expect(brilliantPosition(PGN, 6)?.moveNo).toBe(3);
    expect(brilliantPosition(PGN, 8)).toBeNull();
    expect(brilliantPosition(PGN, 0)).toBeNull();
    expect(brilliantPosition(undefined, 3)).toBeNull();
    expect(brilliantPosition("kein pgn %%%", 3)).toBeNull();
  });
});

describe("collectBrilliants", () => {
  it("sortiert nach Partie (älteste zuerst) und Zug", () => {
    const list = collectBrilliants([
      game("b", 2000, [{ ply: 7, san: "Dxf7#" }]),
      game("a", 1000, [
        { ply: 7, san: "Dxf7#" },
        { ply: 5, san: "Lc4" },
      ]),
      game("c", 3000, []),
    ]);
    expect(list.map((m) => `${m.gameId}:${m.ply}`)).toEqual([
      "a:5",
      "a:7",
      "b:7",
    ]);
    expect(list[0].opponent).toBe("Opp-a");
    expect(list[0].pgn).toBe(PGN);
  });

  it("Wochenrückblick enthält nur die Brilliants der Woche", () => {
    const start = Date.UTC(2026, 11, 14);
    const day = 86400_000;
    const r = weeklyReport(
      [],
      [
        game("alt", start - day, [{ ply: 5, san: "Lc4" }]),
        game("neu", start + day, [{ ply: 7, san: "Dxf7#" }], null),
      ],
      start
    );
    expect(r.brilliants).toBe(1);
    expect(r.brilliantMoves).toHaveLength(1);
    expect(r.brilliantMoves[0].gameId).toBe("neu");
    expect(r.brilliantMoves[0].pgn).toBeUndefined();
  });
});
