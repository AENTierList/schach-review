import { getMovesClassification } from "@/lib/engine/helpers/moveClassification";
import { getSacrifice } from "@/lib/engine/helpers/pieceSafety";
import {
  computeAccuracy,
  getMovesAccuracy,
} from "@/lib/engine/helpers/accuracy";
import {
  getLineWinPercentage,
  getPositionWinPercentage,
} from "@/lib/engine/helpers/winPercentage";
import { MoveClassification } from "@/types/enums";
import { GameEval } from "@/types/eval";
import { Chess, Color } from "chess.js";
import { nonPawnMaterial, toDisplaySan, uciLineToSan } from "./chessText";
import { buildComment } from "./comments";
import { extractClocks } from "./clock";
import { detectMotifs } from "./motifs";
import { findTactic, Tactic, tacticMotifs } from "./tagger/explain";
import { applyTimeNotes } from "./timeNotes";
import {
  ClassificationCounts,
  PhaseAccuracy,
  ReviewData,
  ReviewMove,
} from "./types";
import { tx } from "@/lib/i18n";

export const emptyCounts = (): ClassificationCounts =>
  Object.fromEntries(
    Object.values(MoveClassification).map((c) => [c, 0])
  ) as ClassificationCounts;

const evalLabel = (e: { cp?: number; mate?: number }): string => {
  if (e.mate !== undefined)
    return e.mate === 0 ? "0" : `${e.mate > 0 ? "+" : "-"}M${Math.abs(e.mate)}`;
  const cp = e.cp ?? 0;
  const v = cp / 100;
  return `${v > 0 ? "+" : v < 0 ? "-" : ""}${Math.abs(v).toFixed(Math.abs(v) >= 10 ? 0 : 1)}`;
};

const mean = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;

export interface BuildReviewInput {
  pgn: string;
  gameEval: GameEval;
  userColor?: Color;
  /** Wie oft der Nutzer eine Eröffnung schon gespielt hat (für Zeit-Hinweise) */
  openingCount?: (opening: string) => number;
}

/** Geopferte Figuren eines brillanten Zugs (für Text und Animation) */
const sacrificeOf = (
  cls: MoveClassification | undefined,
  fenBefore: string,
  uci: string
): ReviewMove["sacrifice"] => {
  if (cls !== MoveClassification.Brilliant) return undefined;
  const sac = getSacrifice(fenBefore, uci);
  if (!sac) return undefined;
  return {
    pieces: sac.pieces.map(({ square, type }) => ({ square, type })),
    movedPiece: sac.movedPieceSacrificed,
  };
};

export const buildReview = ({
  pgn,
  gameEval,
  userColor,
  openingCount,
}: BuildReviewInput): ReviewData => {
  const game = new Chess();
  game.loadPgn(pgn);
  const headers = game.getHeaders();
  const history = game.history({ verbose: true });
  if (gameEval.positions.length !== history.length + 1) {
    throw new Error(
      tx(
        `Analyse passt nicht zur Partie (${gameEval.positions.length} Stellungen, ${history.length} Züge)`,
        `Analysis does not match the game (${gameEval.positions.length} positions, ${history.length} moves)`
      )
    );
  }

  // Immer mit der aktuellen Bewertungslogik neu einstufen – so profitieren auch
  // ältere gespeicherte Analysen von Verbesserungen (die Engine-Daten bleiben gleich).
  const positions = history.length
    ? getMovesClassification(
        gameEval.positions,
        history.map((m) => m.from + m.to + (m.promotion ?? "")),
        [history[0].before, ...history.map((m) => m.after)]
      )
    : gameEval.positions;

  const winCurve = positions.map((p) => getPositionWinPercentage(p));
  // Genauigkeit immer mit der aktuellen Formel (WintrChess) neu berechnen
  const firstMover = history[0]?.color ?? "w";
  const plyAccuracy = getMovesAccuracy(gameEval.positions, firstMover);
  const accuracy = history.length
    ? computeAccuracy(gameEval.positions, firstMover)
    : gameEval.accuracy;
  const names: Record<Color, string> = {
    w: headers.White || tx("Weiß", "White"),
    b: headers.Black || tx("Schwarz", "Black"),
  };

  const clock = extractClocks(pgn, history.length, headers.TimeControl);

  // Taktiken in den Engine-Varianten (Lichess-Tagger)
  const BAD_CLS = new Set([
    MoveClassification.Blunder,
    MoveClassification.Mistake,
    MoveClassification.Miss,
    MoveClassification.Inaccuracy,
  ]);
  const tactics = history.map((m, i) => {
    const cls = positions[i + 1].moveClassification;
    const uci = m.from + m.to + (m.promotion ?? "");
    const afterLine = positions[i + 1].lines[0]?.pv ?? [];
    const beforeLine = positions[i].lines[0]?.pv ?? [];
    const prev = history[i - 1];
    const prevUci = prev ? prev.from + prev.to + (prev.promotion ?? "") : "";
    const bad = !!cls && BAD_CLS.has(cls);
    // Bewertung aus Sicht einer Farbe
    const pov = (e: { cp?: number; mate?: number } | undefined, c: Color) =>
      e && {
        cp: e.cp === undefined ? undefined : c === "w" ? e.cp : -e.cp,
        mate: e.mate === undefined ? undefined : c === "w" ? e.mate : -e.mate,
      };
    const them: Color = m.color === "w" ? "b" : "w";
    const out: { allowed?: Tactic; missed?: Tactic; played?: Tactic } = {};
    if (bad && cls !== MoveClassification.Miss && afterLine.length)
      out.allowed =
        findTactic(
          m.before,
          [uci, ...afterLine],
          pov(positions[i + 1].lines[0], them)
        ) ?? undefined;
    if (bad && prev && beforeLine.length && beforeLine[0] !== uci)
      out.missed =
        findTactic(
          prev.before,
          [prevUci, ...beforeLine],
          pov(positions[i].lines[0], m.color)
        ) ?? undefined;
    if (
      prev &&
      (cls === MoveClassification.Best ||
        cls === MoveClassification.Excellent ||
        cls === MoveClassification.Great ||
        cls === MoveClassification.Brilliant)
    )
      out.played =
        findTactic(
          prev.before,
          [prevUci, uci, ...afterLine],
          pov(positions[i + 1].lines[0], m.color)
        ) ?? undefined;
    return out;
  });

  const bare: Omit<ReviewMove, "comment">[] = history.map((m, i) => {
    const before = positions[i];
    const after = positions[i + 1];
    const best = before.lines[0];
    const bestUci = before.bestMove ?? best?.pv[0];
    const bestLineUci = best?.pv ?? [];
    const bestSan = bestUci
      ? uciLineToSan(m.before, [bestUci], 1)[0]
      : undefined;
    const uci = m.from + m.to + (m.promotion ?? "");
    const line = after.lines[0] ?? { cp: 0 };
    const evalAfter = { cp: line.cp, mate: line.mate };
    const cls = after.moveClassification;
    const toMover = (w: number) => (m.color === "w" ? w : 100 - w);
    const bestWin = toMover(winCurve[i]);
    const goodUcis = before.lines
      .filter((l) => l.pv[0])
      .filter((l) => bestWin - toMover(getLineWinPercentage(l)) < 3)
      .map((l) => l.pv[0]);
    const isBad =
      cls === MoveClassification.Blunder ||
      cls === MoveClassification.Mistake ||
      cls === MoveClassification.Miss ||
      cls === MoveClassification.Inaccuracy;
    const replyUci = after.lines[0]?.pv[0];
    return {
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      color: m.color,
      san: m.san,
      sanDe: toDisplaySan(m.san),
      uci,
      from: m.from,
      to: m.to,
      piece: m.piece,
      captured: m.captured,
      promotion: m.promotion,
      isCheck: m.san.includes("+") || m.san.includes("#"),
      isMate: m.san.includes("#"),
      isCastle: m.isKingsideCastle() || m.isQueensideCastle(),
      fenBefore: m.before,
      fenAfter: m.after,
      classification: after.moveClassification,
      winBefore: winCurve[i],
      winAfter: winCurve[i + 1],
      evalAfter,
      evalLabel: evalLabel(evalAfter),
      evalLabelBefore: evalLabel({ cp: best?.cp, mate: best?.mate }),
      bestUci,
      bestSan,
      bestSanDe: bestSan ? toDisplaySan(bestSan) : undefined,
      bestLineUci,
      isBestPlayed: !!bestUci && bestUci === uci,
      opening: after.opening,
      moveAccuracy: plyAccuracy[i],
      goodUcis: goodUcis.length ? goodUcis : bestUci ? [bestUci] : [],
      sacrifice: sacrificeOf(cls, m.before, uci),
      motifs: detectMotifs(m.before, uci),
      missedMotifs: tactics[i].missed
        ? tacticMotifs(tactics[i].missed!)
        : isBad && bestUci && bestUci !== uci
          ? detectMotifs(m.before, bestUci)
          : [],
      allowedMotifs: tactics[i].allowed
        ? tacticMotifs(tactics[i].allowed!)
        : (cls === MoveClassification.Blunder ||
              cls === MoveClassification.Mistake) &&
            replyUci
          ? detectMotifs(m.after, replyUci)
          : [],
      timeSpent: clock?.spent[i] ?? undefined,
      clockAfter: clock?.remaining[i] ?? undefined,
    };
  });

  const moves: ReviewMove[] = bare.map((move, i) => {
    const before = positions[i].lines[0] ?? {};
    return {
      ...move,
      comment: buildComment({
        move,
        previous: bare[i - 1],
        replyUci: positions[i + 1].lines[0]?.pv[0],
        evalBefore: { cp: before.cp, mate: before.mate },
        userColor,
        names,
        tactics: tactics[i],
      }),
    };
  });

  const time = clock
    ? applyTimeNotes(moves, clock, { userColor, names, openingCount })
    : null;

  // Zählung je Farbe
  const counts: Record<Color, ClassificationCounts> = {
    w: emptyCounts(),
    b: emptyCounts(),
  };
  for (const m of moves)
    if (m.classification) counts[m.color][m.classification]++;

  // Phasen: Eröffnung bis zum letzten Buchzug (mind. 8, max. 24 Halbzüge),
  // Endspiel ab wenig Figurenmaterial (≤ 13 Punkte ohne Bauern, beide Seiten zusammen)
  const lastBook = moves.reduce(
    (acc, m) => (m.classification === MoveClassification.Book ? m.ply : acc),
    0
  );
  const openingEnd = Math.min(Math.max(lastBook, 8), 24);
  const endgameStart =
    moves.find((m) => m.ply > openingEnd && nonPawnMaterial(m.fenBefore) <= 13)
      ?.ply ?? Infinity;
  const phaseOf = (ply: number): keyof PhaseAccuracy =>
    ply <= openingEnd
      ? "opening"
      : ply >= endgameStart
        ? "endgame"
        : "middlegame";

  const phaseAcc: Record<Color, Record<keyof PhaseAccuracy, number[]>> = {
    w: { opening: [], middlegame: [], endgame: [] },
    b: { opening: [], middlegame: [], endgame: [] },
  };
  for (const m of moves) {
    if (m.moveAccuracy != null)
      phaseAcc[m.color][phaseOf(m.ply)].push(m.moveAccuracy);
  }
  const phases = (c: Color): PhaseAccuracy => ({
    opening: mean(phaseAcc[c].opening),
    middlegame: mean(phaseAcc[c].middlegame),
    endgame: mean(phaseAcc[c].endgame),
  });

  const rating = (v?: string) => (v && /^\d+$/.test(v) ? Number(v) : undefined);

  return {
    moves,
    startFen: history[0]?.before ?? new Chess().fen(),
    result: headers.Result ?? "*",
    winCurve,
    clock: clock?.base ? { base: clock.base, inc: clock.inc } : null,
    opening:
      [...moves].reverse().find((m) => m.opening)?.opening ?? headers.Opening,
    lastBookPly: lastBook,
    white: {
      name: names.w,
      rating: rating(headers.WhiteElo),
      accuracy: accuracy.white,
      estimatedElo: gameEval.estimatedElo?.white,
      counts: counts.w,
      phases: phases("w"),
      time: time?.w,
    },
    black: {
      name: names.b,
      rating: rating(headers.BlackElo),
      accuracy: accuracy.black,
      estimatedElo: gameEval.estimatedElo?.black,
      counts: counts.b,
      phases: phases("b"),
      time: time?.b,
    },
  };
};
