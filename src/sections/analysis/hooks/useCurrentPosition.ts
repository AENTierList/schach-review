import {
  boardAtom,
  currentPositionAtom,
  engineDepthAtom,
  engineMultiPvAtom,
  evalCacheAtom,
  gameAtom,
  gameEvalAtom,
  liveMoveAtom,
  verdictCacheAtom,
} from "@/sections/analysis/states";
import { CurrentPosition, PositionEval } from "@/types/eval";
import { MoveClassification } from "@/types/enums";
import { useAtomValue, useSetAtom } from "jotai";
import { useEffect, useRef } from "react";
import { getMovesClassification } from "@/lib/engine/helpers/moveClassification";
import { openings } from "@/data/openings";
import { UciEngine } from "@/lib/engine/uciEngine";
import { Chess } from "chess.js";

/** Ab dieser Tiefe steht das Urteil über einen Zug fest (danach ändert es sich nicht mehr) */
const VERDICT_DEPTH = 12;
/** So tief muss die Stellung vor dem Zug mindestens bewertet sein */
const PREVIOUS_DEPTH = 12;

const openingByFen = new Map<string, string>();
for (const o of openings)
  if (!openingByFen.has(o.fen)) openingByFen.set(o.fen, o.name);
const openingOf = (fen: string) => openingByFen.get(fen.split(" ")[0]);

/** Matt und Patt braucht keine Engine */
const finalEval = (board: Chess): PositionEval | undefined => {
  const line = { pv: [], depth: 99, multiPv: 1 };
  if (board.isCheckmate())
    return { lines: [{ ...line, mate: board.turn() === "w" ? -1 : 1 }] };
  if (board.isStalemate()) return { lines: [{ ...line, cp: 0 }] };
  return undefined;
};

/** Tiefe, die alle verlangten Varianten erreicht haben (0 = noch unvollständig) */
const completeDepth = (
  e: PositionEval | undefined,
  fen: string,
  multiPv: number
) => {
  if (!e?.lines.length) return 0;
  if (
    e.lines.length < multiPv &&
    e.lines.length < new Chess(fen).moves().length
  )
    return 0;
  return Math.min(...e.lines.map((l) => l.depth));
};

const withBestMove = (e: PositionEval | undefined) =>
  e && { ...e, bestMove: e.bestMove || e.lines[0]?.pv[0] };

/**
 * Bewertet laufend die Stellung auf dem Analysebrett und beurteilt den zuletzt
 * gespielten Zug nach denselben Regeln wie die Partie-Review.
 */
export const useCurrentPosition = (engine: UciEngine | null) => {
  const setCurrentPosition = useSetAtom(currentPositionAtom);
  const setLiveMove = useSetAtom(liveMoveAtom);
  const gameEval = useAtomValue(gameEvalAtom);
  const game = useAtomValue(gameAtom);
  const board = useAtomValue(boardAtom);
  const depth = useAtomValue(engineDepthAtom);
  const multiPv = useAtomValue(engineMultiPvAtom);
  const evalCache = useAtomValue(evalCacheAtom);
  const verdicts = useAtomValue(verdictCacheAtom);

  // Nur frisch gespielte Züge animieren, nicht Zurückblättern oder Laden
  const seen = useRef<{ board: Chess; length: number } | null>(null);
  const fresh = useRef(false);

  useEffect(() => {
    const history = board.history({ verbose: true });
    const n = history.length;
    const lastMove = history.at(-1);

    if (seen.current?.board !== board) {
      fresh.current = !!seen.current && n === seen.current.length + 1;
      seen.current = { board, length: n };
      setLiveMove(null);
    }
    const announce = (classification?: MoveClassification) => {
      if (!fresh.current || !lastMove || !classification) return;
      fresh.current = false;
      setLiveMove({ move: lastMove, classification });
    };

    const position: CurrentPosition = { lastMove };

    const gameHistory = game.history();
    if (
      n <= gameHistory.length &&
      gameHistory.slice(0, n).join() === history.map((m) => m.san).join()
    ) {
      position.currentMoveIdx = n;

      if (gameEval) {
        const cut = (e: PositionEval) => ({
          ...e,
          lines: e.lines.slice(0, multiPv),
        });
        position.eval = cut(gameEval.positions[n]);
        position.lastEval = n > 0 ? cut(gameEval.positions[n - 1]) : undefined;
      }
    }

    if (!position.eval?.opening) {
      position.opening = history
        .map((m) => openingOf(m.after))
        .filter((name) => !!name)
        .at(-1);
    }

    if (position.eval) {
      setCurrentPosition(position);
      announce(position.eval.moveClassification);
      return;
    }

    // Stellungen vor dem ersten bis nach dem letzten Zug
    const fens = n
      ? [history[0].before, ...history.map((m) => m.after)]
      : [board.fen()];
    const verdictKey = `${fens[0]}|${history.map((m) => m.lan).join()}`;

    // Theorie steht sofort fest, dafür braucht es keine Engine
    let verdict =
      n > 0 && history.every((m) => openingOf(m.after))
        ? MoveClassification.Book
        : verdicts.get(verdictKey);

    const cacheKey = (fen: string) => `${engine?.name}|${fen}`;
    const cached = (fen: string) => evalCache.get(cacheKey(fen));
    const depthOf = (fen: string, e = cached(fen)) =>
      completeDepth(e, fen, multiPv);

    const show = (e: PositionEval) =>
      setCurrentPosition({
        ...position,
        eval: {
          ...e,
          lines: e.lines.slice(0, multiPv),
          moveClassification: verdict,
        },
        lastEval: n > 0 ? withBestMove(cached(fens[n - 1])) : undefined,
      });

    const known = cached(fens[n]);
    show(known ?? { lines: [] });
    announce(verdict);

    if (!engine?.getIsReady()) return;

    let cancelled = false;

    const evaluate = async (
      fen: string,
      targetDepth: number,
      onUpdate?: (e: PositionEval) => void
    ) => {
      const existing = cached(fen);
      if (existing && depthOf(fen) >= targetDepth) {
        onUpdate?.(existing);
        return;
      }
      const update = (e: PositionEval) => {
        if (cancelled) return;
        // fertige Tiefen merken – auch wenn gleich weitergezogen wird
        const d = depthOf(fen, e);
        if (d > 0 && d >= depthOf(fen)) evalCache.set(cacheKey(fen), e);
        onUpdate?.(e);
      };
      update(
        await engine.evaluatePositionWithUpdate({
          fen,
          depth: targetDepth,
          multiPv,
          setPartialEval: update,
        })
      );
    };

    const judge = (e: PositionEval) => {
      const before = cached(fens[n - 1]);
      if (!before) return undefined;
      // Der Zug davor zählt für „Verpasst“ und einfaches Zurückschlagen mit
      const from = Math.max(0, n - 2);
      const evals =
        n >= 2 ? [cached(fens[n - 2]) ?? before, before, e] : [before, e];
      try {
        return getMovesClassification(
          evals,
          history.slice(from).map((m) => m.from + m.to + (m.promotion ?? "")),
          fens.slice(from),
          history.slice(0, from).every((m) => openingOf(m.after))
        ).at(-1)?.moveClassification;
      } catch (error) {
        // Bewertungsbalken und Linien trotzdem weiter anzeigen
        console.error("Zugbewertung fehlgeschlagen", error);
        return undefined;
      }
    };

    const onCurrent = (e: PositionEval) => {
      if (cancelled || !e.lines.length) return;
      if (
        !verdict &&
        n > 0 &&
        depthOf(fens[n], e) >= Math.min(depth, VERDICT_DEPTH)
      ) {
        verdict = judge(e);
        if (verdict) verdicts.set(verdictKey, verdict);
      }
      show(e);
      announce(verdict);
    };

    const run = async () => {
      if (
        n > 0 &&
        !verdict &&
        depthOf(fens[n - 1]) < Math.min(depth, PREVIOUS_DEPTH)
      ) {
        await evaluate(fens[n - 1], Math.min(depth, PREVIOUS_DEPTH));
        if (cancelled) return;
      }
      const final = finalEval(board);
      if (final) onCurrent(final);
      else await evaluate(fens[n], depth, onCurrent);
    };
    run().catch((error) => console.error("Bewertung fehlgeschlagen", error));

    return () => {
      cancelled = true;
      if (engine.getIsReady()) engine.stopAllCurrentJobs();
    };
  }, [
    gameEval,
    board,
    game,
    engine,
    depth,
    multiPv,
    evalCache,
    verdicts,
    setCurrentPosition,
    setLiveMove,
  ]);
};
