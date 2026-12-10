/** Partie aus der Liste → Übergabe an die Review (inkl. Bilanz gegen den Gegner). */
import { HeadToHead, OpenGamePayload } from "./analysisStore";
import { GameSummary } from "./chesscom/games";

export const opponentOf = (g: GameSummary) =>
  g.userColor === "white" ? g.black : g.white;

export const headToHead = (g: GameSummary, all: GameSummary[]): HeadToHead => {
  const name = opponentOf(g).username.toLowerCase();
  const others = all.filter(
    (x) =>
      x.id !== g.id &&
      x.source === g.source &&
      opponentOf(x).username.toLowerCase() === name
  );
  return {
    opponent: opponentOf(g).username,
    win: others.filter((x) => x.outcome === "win").length,
    draw: others.filter((x) => x.outcome === "draw").length,
    loss: others.filter((x) => x.outcome === "loss").length,
    recent: others
      .sort((a, b) => b.endTime - a.endTime)
      .slice(0, 5)
      .map((x) => ({
        id: x.id,
        endTime: x.endTime,
        outcome: x.outcome,
        timeClass: x.timeClass,
      })),
  };
};

export const gamePayload = (
  g: GameSummary,
  all: GameSummary[] = []
): OpenGamePayload => ({
  id: g.id,
  pgn: g.pgn,
  userColor: g.userColor,
  source: g.source,
  timeClass: g.timeClass,
  endTime: g.endTime,
  outcome: g.outcome,
  url: g.url,
  timeControl: g.timeControl,
  h2h: headToHead(g, all),
});
