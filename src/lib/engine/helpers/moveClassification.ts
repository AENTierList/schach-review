/**
 * Zugbewertung nach dem Vorbild von chess.com („Expected Points“-Modell).
 *
 * Grundlage ist die Gewinnchance des ziehenden Spielers (0–100, Lichess-Formel).
 * Verlust = Gewinnchance mit dem besten Zug − Gewinnchance nach dem gespielten Zug.
 *
 *   Bester Zug   Engine-Zug (oder gleichwertig, Verlust < 0,5)
 *   Exzellent    Verlust < 2
 *   Gut          Verlust < 5
 *   Ungenau      Verlust < 10
 *   Fehler       Verlust < 20
 *   Patzer       Verlust ≥ 20
 *
 * Sonderfälle:
 *   Buchzug      Stellung steht in der Eröffnungsdatenbank
 *   Erzwungen    nur ein legaler Zug
 *   Brillant     gutes, echtes Figurenopfer (bester oder fast bester Zug), danach nicht
 *                schlechter stehend und ohne dass man ohnehin schon klar gewinnt
 *   Großartig    der einzige gute Zug: jede Alternative verliert deutlich (≥ 15 Punkte),
 *                keine einfache Rücknahme, kein Schlagen einer hängenden Figur, kein Matt
 *   Verpasst     Gegner hat gepatzt (oder es gab Matt), die Chance bleibt liegen
 *
 * Damit Unterschiede in der Rechentiefe nicht als Verlust zählen, wird für Züge, die
 * in den Engine-Varianten der Stellung davor vorkommen, deren Bewertung genommen.
 */
import { LineEval, PositionEval } from "@/types/eval";
import {
  getLineWinPercentage,
  getPositionWinPercentage,
} from "./winPercentage";
import { MoveClassification } from "@/types/enums";
import { openings } from "@/data/openings";
import { getIsPieceSacrifice, isSimplePieceRecapture } from "@/lib/chess";
import { Chess, Square } from "chess.js";

export const CLASSIFIER_VERSION = 2;

export const LOSS_THRESHOLDS = {
  best: 0.5,
  excellent: 2,
  good: 5,
  inaccuracy: 10,
  mistake: 20,
} as const;

/** Mindestabstand zur besten Alternative für „Großartig“ */
const GREAT_GAP = 15;
/** Ab hier „gewinnt man ohnehin“ – kein Brillant/Großartig mehr */
const ALREADY_WINNING = 97;

const PIECE_VALUE: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const toMover = (win: number, isWhiteMove: boolean) =>
  isWhiteMove ? win : 100 - win;

export const classifyByLoss = (loss: number): MoveClassification => {
  if (loss >= LOSS_THRESHOLDS.mistake) return MoveClassification.Blunder;
  if (loss >= LOSS_THRESHOLDS.inaccuracy) return MoveClassification.Mistake;
  if (loss >= LOSS_THRESHOLDS.good) return MoveClassification.Inaccuracy;
  if (loss >= LOSS_THRESHOLDS.excellent) return MoveClassification.Good;
  return MoveClassification.Excellent;
};

const safeMove = (fen: string, uci: string) => {
  try {
    return new Chess(fen).move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4],
    });
  } catch {
    return null;
  }
};

/** Schlägt der Zug eine Figur, die einfach so (ungedeckt oder zu billig gedeckt) dastand? */
const capturesFreePiece = (fen: string, uci: string): boolean => {
  const move = safeMove(fen, uci);
  if (!move?.captured || move.captured === "p") return false;
  const board = new Chess(fen);
  const target = uci.slice(2, 4) as Square;
  const defenders = board.attackers(target, move.color === "w" ? "b" : "w");
  if (!defenders.length) return true;
  return PIECE_VALUE[move.piece] < PIECE_VALUE[move.captured];
};

export const getMovesClassification = (
  rawPositions: PositionEval[],
  uciMoves: string[],
  fens: string[]
): PositionEval[] => {
  const positionsWinPercentage = rawPositions.map(getPositionWinPercentage);
  let currentOpening: string | undefined = undefined;
  let inBook = true;

  const positions = rawPositions.map((rawPosition, index) => {
    if (index === 0) return rawPosition;
    const base = { ...rawPosition, moveClassification: undefined };

    // Buchzüge nur, solange die Partie durchgehend in der Theorie bleibt
    const currentFen = fens[index].split(" ")[0];
    const opening = inBook
      ? openings.find((o) => o.fen === currentFen)
      : undefined;
    if (opening) {
      currentOpening = opening.name;
      return {
        ...base,
        opening: opening.name,
        moveClassification: MoveClassification.Book,
      };
    }
    inBook = false;

    const prevPosition = rawPositions[index - 1];
    if (prevPosition.lines.length === 1) {
      return {
        ...base,
        opening: currentOpening,
        moveClassification: MoveClassification.Forced,
      };
    }

    const playedMove = uciMoves[index - 1];
    const fenBefore = fens[index - 1];
    const isWhiteMove = fenBefore.split(" ")[1] === "w";

    const bestLine = prevPosition.lines[0];
    const bestMove = prevPosition.bestMove ?? bestLine?.pv[0];
    const winBefore = toMover(positionsWinPercentage[index - 1], isWhiteMove);
    const winAfterPosition = toMover(
      positionsWinPercentage[index],
      isWhiteMove
    );

    // gleiche Suche → gleiche Tiefe: Bewertung aus den Varianten davor bevorzugen
    const playedLine = prevPosition.lines.find((l) => l.pv[0] === playedMove);
    const winAfter =
      playedMove === bestMove
        ? winBefore
        : playedLine
          ? toMover(getLineWinPercentage(playedLine), isWhiteMove)
          : winAfterPosition;
    const loss = Math.max(0, winBefore - winAfter);

    const alternative: LineEval | undefined = prevPosition.lines.find(
      (l) => l.pv[0] !== playedMove
    );
    const altWin = alternative
      ? toMover(getLineWinPercentage(alternative), isWhiteMove)
      : undefined;

    const isBestLike = playedMove === bestMove || loss < LOSS_THRESHOLDS.best;
    const deliversMate = fens[index]
      ? new Chess(fens[index]).isCheckmate()
      : false;

    const result = (moveClassification: MoveClassification) => ({
      ...base,
      opening: currentOpening,
      moveClassification,
    });

    // Brillant: echtes Opfer, (fast) bester Zug, danach mindestens ausgeglichen,
    // und ohne das Opfer stünde man nicht ohnehin schon völlig auf Gewinn
    if (
      loss < LOSS_THRESHOLDS.excellent &&
      altWin !== undefined &&
      altWin < ALREADY_WINNING &&
      winAfter >= 50 &&
      !deliversMate &&
      rawPosition.lines[0] &&
      getIsPieceSacrifice(fenBefore, playedMove, rawPosition.lines[0].pv)
    ) {
      return result(MoveClassification.Brilliant);
    }

    // Großartig: der einzige gute Zug in einer kritischen Stellung
    if (
      isBestLike &&
      altWin !== undefined &&
      winAfter - altWin >= GREAT_GAP &&
      winAfter >= 45 &&
      altWin < ALREADY_WINNING - 7 &&
      !deliversMate &&
      !(
        index > 1 &&
        isSimplePieceRecapture(fens[index - 2], [
          uciMoves[index - 2],
          playedMove,
        ])
      ) &&
      !capturesFreePiece(fenBefore, playedMove)
    ) {
      return result(MoveClassification.Great);
    }

    if (isBestLike) return result(MoveClassification.Best);
    return result(classifyByLoss(loss));
  });

  return markMisses(positions, positionsWinPercentage, fens);
};

const PUNISHABLE = new Set([
  MoveClassification.Mistake,
  MoveClassification.Blunder,
]);

/**
 * „Verpasst“: Der Gegner hat gerade einen Fehler/Patzer gemacht (oder es gab ein Matt),
 * der eigene Zug lässt die Chance aber liegen – ohne dabei selbst in eine verlorene
 * Stellung zu geraten (das bliebe ein Fehler/Patzer).
 */
export const markMisses = (
  positions: PositionEval[],
  winPercentages: number[],
  fens: string[]
): PositionEval[] =>
  positions.map((position, index) => {
    if (index < 1 || !position.moveClassification) return position;
    if (!PUNISHABLE.has(position.moveClassification)) return position;

    const isWhiteMove = fens[index - 1].split(" ")[1] === "w";
    const before = toMover(winPercentages[index - 1], isWhiteMove);
    const after = toMover(winPercentages[index], isWhiteMove);

    const prevClassification = positions[index - 1]?.moveClassification;
    const opponentErred =
      !!prevClassification &&
      (PUNISHABLE.has(prevClassification) ||
        prevClassification === MoveClassification.Miss);

    const bestLine = positions[index - 1].lines[0];
    const hadMate =
      bestLine?.mate !== undefined &&
      (isWhiteMove ? bestLine.mate > 0 : bestLine.mate < 0);

    if ((opponentErred && before >= 60) || hadMate) {
      if (after >= 40) {
        return { ...position, moveClassification: MoveClassification.Miss };
      }
    }
    return position;
  });
