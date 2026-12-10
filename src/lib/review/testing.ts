/** Hilfen für Tests: rohe UCI-Fixtures → GameEval mit genau der App-Pipeline. */
import { computeAccuracy } from "@/lib/engine/helpers/accuracy";
import { computeEstimatedElo } from "@/lib/engine/helpers/estimateElo";
import { getMovesClassification } from "@/lib/engine/helpers/moveClassification";
import { parseEvaluationResults } from "@/lib/engine/helpers/parseResults";
import { EngineName } from "@/types/enums";
import { GameEval, PositionEval } from "@/types/eval";
import { Chess } from "chess.js";

export interface RawFixture {
  pgn: string;
  depth: number;
  multiPv: number;
  fens: string[];
  raw: (string[] | null)[];
}

export const fixtureToGameEval = (fx: RawFixture): GameEval => {
  const positions: PositionEval[] = fx.fens.map((fen, i) => {
    const lines = fx.raw[i];
    if (!lines) {
      const c = new Chess(fen);
      return c.isCheckmate()
        ? {
            lines: [
              { pv: [], depth: 0, multiPv: 1, mate: c.turn() === "w" ? -1 : 1 },
            ],
          }
        : { lines: [{ pv: [], depth: 0, multiPv: 1, cp: 0 }] };
    }
    return parseEvaluationResults(lines, fen);
  });
  const game = new Chess();
  game.loadPgn(fx.pgn);
  const uciMoves = game
    .history({ verbose: true })
    .map((m) => m.from + m.to + (m.promotion ?? ""));
  const headers = game.getHeaders();
  return {
    positions: getMovesClassification(positions, uciMoves, fx.fens),
    accuracy: computeAccuracy(positions),
    estimatedElo: computeEstimatedElo(
      positions,
      Number(headers.WhiteElo),
      Number(headers.BlackElo)
    ),
    settings: {
      engine: EngineName.Stockfish19Lite,
      depth: fx.depth,
      multiPv: fx.multiPv,
      date: "",
    },
  };
};
