/**
 * Zugbewertung nach dem Vorbild von chess.com („Expected Points“-Modell).
 *
 * Grundlage ist die Gewinnchance des ziehenden Spielers (0–100, Lichess-Formel).
 * Verlust = Gewinnchance mit dem besten Zug − Gewinnchance nach dem gespielten Zug.
 *
 *   Bester Zug   Engine-Zug (oder gleichwertig, Verlust < 1)
 *   Exzellent    Verlust < 4,5
 *   Gut          Verlust < 8
 *   Ungenau      Verlust < 12
 *   Fehler       Verlust < 22
 *   Patzer       Verlust ≥ 22
 *
 * Schwellen und Brillant/Großartig-Regeln folgen WintrChess (GPL-3.0), einem
 * quelloffenen, an chess.com kalibrierten Nachbau (siehe pieceSafety.ts).
 *
 * Sonderfälle:
 *   Buchzug      Stellung steht in der Eröffnungsdatenbank
 *   Erzwungen    nur ein legaler Zug
 *   Brillant     bester Zug, nach dem eine eigene Figur ungeschützt dasteht (echtes
 *                Opfer), danach nicht schlechter, ohne dass man ohnehin klar gewinnt
 *                (zweitbester Zug ≥ +7), nicht aus dem Schach heraus, keine Umwandlung
 *   Großartig    der einzige gute Zug: der zweitbeste verliert ≥ 10 Punkte; kein
 *                Matt-Finden, keine Rücknahme, kein Schlagen einer hängenden Figur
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
import { isSimplePieceRecapture } from "@/lib/chess";
import { Chess, Square } from "chess.js";
import { getSacrifice, isPieceSafe, PIECE_VALUES } from "./pieceSafety";

export const CLASSIFIER_VERSION = 3;

export const LOSS_THRESHOLDS = {
  best: 1,
  excellent: 4.5,
  good: 8,
  inaccuracy: 12,
  mistake: 22,
} as const;

/** Mindestverlust des zweitbesten Zugs für „Großartig“ */
const GREAT_GAP = 10;
/** Ab hier (Centipawns aus Sicht des Ziehenden) „gewinnt man ohnehin“ */
const ALREADY_WINNING_CP = 700;

/** Bewertung einer Variante aus Sicht des Ziehenden in Centipawns (Matt = ±10000) */
const moverCp = (line: LineEval | undefined, isWhiteMove: boolean) => {
  if (!line) return undefined;
  const cp =
    line.mate !== undefined
      ? Math.sign(line.mate || 1) * 10000
      : (line.cp ?? 0);
  return isWhiteMove ? cp : -cp;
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

/**
 * Offensichtliches Schlagen: eine hängende Figur (auch Bauer) oder eine
 * mindestens gleichwertige Figur – das ist nie „großartig“.
 */
const isObviousCapture = (fen: string, uci: string): boolean => {
  const move = safeMove(fen, uci);
  if (!move?.captured) return false;
  if (PIECE_VALUES[move.captured] >= PIECE_VALUES[move.piece]) return true;
  const sq = move.isEnPassant() ? uci.slice(2, 3) + uci[1] : uci.slice(2, 4);
  return !isPieceSafe(fen, sq as Square);
};

export const getMovesClassification = (
  rawPositions: PositionEval[],
  uciMoves: string[],
  fens: string[],
  /** false, wenn der Ausschnitt erst nach dem Verlassen der Theorie beginnt */
  startsInBook = true
): PositionEval[] => {
  const positionsWinPercentage = rawPositions.map(getPositionWinPercentage);
  let currentOpening: string | undefined = undefined;
  let inBook = startsInBook;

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

    if (deliversMate) {
      return result(
        isBestLike ? MoveClassification.Best : classifyByLoss(loss)
      );
    }

    // Kandidat für Brillant/Großartig: kritische Stellung, nicht schon klar gewonnen,
    // nicht verloren, kein Ausweichen aus dem Schach
    const afterLine = playedLine ?? rawPosition.lines[0];
    const cpAfter = moverCp(afterLine, isWhiteMove);
    const cpAlt = moverCp(alternative, isWhiteMove);
    const isCandidate =
      !new Chess(fenBefore).inCheck() &&
      (cpAlt ?? cpAfter ?? 0) < ALREADY_WINNING_CP &&
      (cpAfter ?? 0) >= 0 &&
      !!afterLine;

    // Brillant: (fast) bester Zug, der eine Figur echt opfert
    if (isBestLike && isCandidate && getSacrifice(fenBefore, playedMove)) {
      return result(MoveClassification.Brilliant);
    }

    // Großartig: der einzige gute Zug – der zweitbeste verliert deutlich
    if (
      playedMove === bestMove &&
      isCandidate &&
      altWin !== undefined &&
      winBefore - altWin >= GREAT_GAP &&
      !(cpAfter !== undefined && cpAfter >= 10000) &&
      !(
        index > 1 &&
        isSimplePieceRecapture(fens[index - 2], [
          uciMoves[index - 2],
          playedMove,
        ])
      ) &&
      !isObviousCapture(fenBefore, playedMove)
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
