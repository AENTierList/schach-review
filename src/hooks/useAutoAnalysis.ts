/**
 * Analysiert neue Partien automatisch im Hintergrund, solange die Startseite offen ist:
 * eine nach der anderen, mit der gewählten Engine-Stufe. Ergebnis landet lokal + im Konto.
 */
import { saveAnalysis, saveStatSummary } from "@/lib/analysisStore";
import { AnalysisSummary } from "@/lib/api";
import { getEvaluateGameParams, getGameFromPgn } from "@/lib/chess";
import { GameSummary } from "@/lib/chesscom/games";
import { Stockfish19 } from "@/lib/engine/stockfish19";
import { UciEngine } from "@/lib/engine/uciEngine";
import { isWasmSupported } from "@/lib/engine/shared";
import { gamePayload, opponentOf } from "@/lib/gamePayload";
import { showNotification } from "@/lib/notify";
import { buildReview } from "@/lib/review/buildReview";
import { toStatSummary } from "@/lib/review/statSummary";
import {
  ANALYSIS_LEVELS,
  analysisLevelAtom,
  autoAnalyzeAtom,
  notifyAtom,
} from "@/lib/settings";
import { engineWorkersNbAtom } from "@/sections/analysis/states";
import { MoveClassification } from "@/types/enums";
import { useQueryClient } from "@tanstack/react-query";
import { useAtomValue } from "jotai";
import { useEffect, useMemo, useRef, useState } from "react";

/** In dieser Sitzung schon versucht (auch fehlgeschlagene) – nicht endlos wiederholen */
const attempted = new Set<string>();
let sessionCount = 0;

export interface AutoAnalysisState {
  current: GameSummary | null;
  progress: number;
  queued: number;
  lastDone: { game: GameSummary; accuracy: number; brilliant: number } | null;
}

export const useAutoAnalysis = (
  games: GameSummary[],
  summaries: Record<string, AnalysisSummary> | undefined,
  /** false, solange die Zusammenfassungen noch laden */
  ready: boolean
): AutoAnalysisState => {
  const settings = useAtomValue(autoAnalyzeAtom);
  const level = useAtomValue(analysisLevelAtom);
  const notify = useAtomValue(notifyAtom);
  const workersNb = useAtomValue(engineWorkersNbAtom);
  const queryClient = useQueryClient();
  const [state, setState] = useState<AutoAnalysisState>({
    current: null,
    progress: 0,
    queued: 0,
    lastDone: null,
  });
  const running = useRef(false);
  const active = useRef<{
    engine: UciEngine | null;
    cancelled: boolean;
    id: string;
  } | null>(null);
  const [tick, setTick] = useState(0);

  // Beim Verlassen der Seite laufende Analyse abbrechen (wird später erneut versucht)
  useEffect(
    () => () => {
      const a = active.current;
      if (!a) return;
      a.cancelled = true;
      a.engine?.shutdown();
      attempted.delete(a.id);
      sessionCount = Math.max(0, sessionCount - 1);
      running.current = false;
    },
    []
  );

  const queue = useMemo(() => {
    if (!settings.enabled || !ready || !summaries) return [];
    const weekAgo = Date.now() - 14 * 86400_000;
    return games
      .filter(
        (g) =>
          !summaries[g.id] &&
          !attempted.has(g.id) &&
          g.rules === "chess" &&
          g.endTime > weekAgo &&
          (!settings.ratedOnly || g.rated) &&
          g.moves >= 6
      )
      .sort((a, b) => b.endTime - a.endTime);
  }, [games, summaries, ready, settings.enabled, settings.ratedOnly]);

  useEffect(() => {
    if (running.current || !queue.length || !isWasmSupported()) return;
    if (sessionCount >= settings.maxPerSession) return;
    const game = queue[0];
    attempted.add(game.id);
    sessionCount++;
    running.current = true;
    const job = {
      engine: null as UciEngine | null,
      cancelled: false,
      id: game.id,
    };
    active.current = job;
    setState((s) => ({
      ...s,
      current: game,
      progress: 0,
      queued: queue.length,
    }));

    (async () => {
      try {
        job.engine = await Stockfish19.create(true);
        if (job.cancelled) {
          job.engine.shutdown();
          return;
        }
        const engine = job.engine;
        const chess = getGameFromPgn(game.pgn);
        const headers = chess.getHeaders();
        const gameEval = await engine.evaluateGame({
          ...getEvaluateGameParams(chess),
          depth: ANALYSIS_LEVELS[level].depth,
          multiPv: 3,
          workersNb: Math.max(1, Math.min(workersNb, 2)),
          setEvaluationProgress: (p) =>
            !job.cancelled && setState((s) => ({ ...s, progress: p })),
          playersRatings: {
            white: Number(headers.WhiteElo) || undefined,
            black: Number(headers.BlackElo) || undefined,
          },
        });
        if (job.cancelled) return;
        const payload = gamePayload(game, games);
        const { remote } = await saveAnalysis(game.id, gameEval);
        const review = buildReview({
          pgn: game.pgn,
          gameEval,
          userColor: game.userColor === "white" ? "w" : "b",
        });
        const summary = toStatSummary(review, payload);
        if (summary && (await remote)) await saveStatSummary(game.id, summary);
        queryClient.invalidateQueries({ queryKey: ["summaries"] });
        queryClient.invalidateQueries({ queryKey: ["stats"] });
        const me = game.userColor === "white" ? review.white : review.black;
        const brilliant = me.counts[MoveClassification.Brilliant];
        setState((s) => ({
          ...s,
          lastDone: { game, accuracy: me.accuracy, brilliant },
        }));
        if (notify && document.visibilityState !== "visible") {
          const acc = me.accuracy.toFixed(1).replace(".", ",");
          showNotification(
            "Partie analysiert",
            `Deine Partie gegen ${opponentOf(game).username}: ${acc} %` +
              (brilliant
                ? ` – ${brilliant} brillante${brilliant > 1 ? "" : "r"} Zug${brilliant > 1 ? "e" : ""}!`
                : ""),
            `/review?cc=${encodeURIComponent(game.id)}`,
            game.id
          );
        }
      } catch (error) {
        console.warn("Auto-Analyse fehlgeschlagen", error);
      } finally {
        if (!job.cancelled) {
          job.engine?.shutdown();
          running.current = false;
          active.current = null;
          setState((s) => ({ ...s, current: null, progress: 0 }));
          setTick((t) => t + 1);
        }
      }
    })();
    // Bewusst nur auf die Warteschlange reagieren
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue[0]?.id, tick]);

  return { ...state, queued: queue.length };
};
