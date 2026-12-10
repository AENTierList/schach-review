import { describe, expect, it } from "vitest";
import {
  formatTimeControl,
  formSummary,
  relativeDate,
  toGameSummary,
} from "./games";
import { ChessComRawGame } from "./api";

const raw = (over: Partial<ChessComRawGame> = {}): ChessComRawGame => ({
  url: "https://www.chess.com/game/live/123",
  uuid: "abc",
  pgn: '[Event "Live Chess"]\n\n1. e4 {[%clk 0:09:58]} 1... e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0',
  time_control: "600",
  time_class: "rapid",
  rules: "chess",
  end_time: 1_700_000_000,
  white: { username: "Ich", rating: 1500, result: "win" },
  black: { username: "Gegner", rating: 1480, result: "checkmated" },
  ...over,
});

describe("chess.com-Partien", () => {
  it("formatiert Zeitkontrollen", () => {
    expect(formatTimeControl("600")).toBe("10 min");
    expect(formatTimeControl("180+2")).toBe("3|2");
    expect(formatTimeControl("60")).toBe("1 min");
    expect(formatTimeControl("30")).toBe("30 s");
    expect(formatTimeControl("1/86400")).toBe("1 Tag");
    expect(formatTimeControl("1/259200")).toBe("3 Tage");
  });

  it("bestimmt Ergebnis, Grund und Zugzahl aus Nutzersicht", () => {
    const win = toGameSummary(raw(), "ich")!;
    expect(win.outcome).toBe("win");
    expect(win.reason).toBe("Schachmatt");
    expect(win.userColor).toBe("white");
    expect(win.moves).toBe(4);

    const loss = toGameSummary(raw(), "gegner")!;
    expect(loss.outcome).toBe("loss");
    expect(loss.userColor).toBe("black");

    const draw = toGameSummary(
      raw({
        white: { username: "Ich", rating: 1, result: "repetition" },
        black: { username: "G", rating: 1, result: "repetition" },
      }),
      "Ich"
    )!;
    expect(draw.outcome).toBe("draw");
    expect(draw.reason).toBe("Wiederholung");
  });

  it("fasst die Form zusammen", () => {
    const g = (o: "win" | "loss" | "draw", t: number) => ({
      ...toGameSummary(raw(), "ich")!,
      outcome: o,
      endTime: t,
    });
    const f = formSummary([
      g("win", 3),
      g("loss", 2),
      g("draw", 1),
      g("win", 4),
    ]);
    expect(f).toEqual({
      wins: 2,
      losses: 1,
      draws: 1,
      last: ["win", "win", "loss", "draw"],
    });
  });

  it("zeigt relative Zeitangaben", () => {
    const now = Date.UTC(2026, 11, 10, 12);
    expect(relativeDate(now - 5 * 60_000, now)).toBe("vor 5 Minuten");
    expect(relativeDate(now - 26 * 3600_000, now)).toBe("gestern");
  });
});
