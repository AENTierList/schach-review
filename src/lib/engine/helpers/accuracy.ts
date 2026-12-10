/**
 * Genauigkeit nach WintrChess (GPL-3.0, github.com/WintrCat/wintrchess), einem
 * an chess.com kalibrierten Nachbau:
 *
 *   Erwartete Punkte  EP = 1 / (1 + e^(−0,0035 · cp))   (Matt: 1 bzw. 0)
 *   Verlust           max(0, EP vor dem Zug − EP nach dem Zug)  (Sicht des Ziehenden)
 *   Zug-Genauigkeit   103,16 · e^(−4 · Verlust) − 3,17   (auf 0–100 begrenzt)
 *   Spieler           Mittelwert aller eigenen Züge
 */
import { Accuracy, LineEval, PositionEval } from "@/types/eval";

const CP_GRADIENT = 0.0035;

/** Erwartete Punkte für Weiß (0–1) aus der besten Linie einer Stellung */
export const expectedPointsWhite = (
  line: LineEval | undefined,
  /** wer gerade gezogen hat – entscheidet bei „Matt 0“ (Stellung ist matt) */
  lastMover: "w" | "b"
): number => {
  if (!line) return 0.5;
  if (line.mate !== undefined) {
    if (line.mate === 0) return lastMover === "w" ? 1 : 0;
    return line.mate > 0 ? 1 : 0;
  }
  return 1 / (1 + Math.exp(-CP_GRADIENT * (line.cp ?? 0)));
};

/** Genauigkeit eines Zugs (0–100) aus dem Verlust an erwarteten Punkten (0–1) */
export const accuracyFromPointLoss = (pointLoss: number): number =>
  Math.min(100, Math.max(0, 103.16 * Math.exp(-4 * pointLoss) - 3.17));

/**
 * Genauigkeit jedes Zugs: Eintrag i gehört zum Zug von Stellung i zu i + 1.
 * Weiß zieht bei geradem i, sofern die Partie mit Weiß am Zug beginnt.
 */
export const getMovesAccuracy = (
  positions: PositionEval[],
  firstMover: "w" | "b" = "w"
): number[] =>
  positions.slice(1).map((after, i) => {
    const mover = i % 2 === 0 ? firstMover : firstMover === "w" ? "b" : "w";
    const before = positions[i];
    const prevMover = mover === "w" ? "b" : "w";
    const epBefore = expectedPointsWhite(before.lines[0], prevMover);
    const epAfter = expectedPointsWhite(after.lines[0], mover);
    const loss = Math.max(0, (epBefore - epAfter) * (mover === "w" ? 1 : -1));
    return accuracyFromPointLoss(loss);
  });

const mean = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;

export const computeAccuracy = (
  positions: PositionEval[],
  firstMover: "w" | "b" = "w"
): Accuracy => {
  const acc = getMovesAccuracy(positions, firstMover);
  const own = (c: "w" | "b") =>
    acc.filter((_, i) => (i % 2 === 0) === (c === firstMover));
  return { white: mean(own("w")), black: mean(own("b")) };
};
