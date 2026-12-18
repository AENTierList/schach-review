/**
 * Analysiert im Hintergrund alle Partien, die noch keine Analyse haben, solange
 * die App offen ist und gerade nichts anderes die Engine braucht: eine nach der
 * anderen, neueste zuerst, mit der gewählten Engine-Stufe. Sind alle geladenen
 * Partien fertig, werden ältere Monate nachgeladen. Ergebnis landet lokal + im Konto.
 */
import {
  hasLocalAnalysis,
  loadSummaries,
  saveAnalysis,
  saveStatSummary,
} from "@/lib/analysisStore";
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
import { useAllGames } from "@/hooks/useAllGames";
import { useAuth } from "@/hooks/useAuth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { atom, useAtomValue, useSetAtom } from "jotai";
import { useRouter } from "next/router";
import { useEffect, useMemo, useRef, useState } from "react";
import { decSep, tx } from "@/lib/i18n";

/** Auf diesen Seiten rechnet schon eine Engine – dort pausiert der Hintergrund-Job */
const BUSY_ROUTES = new Set([
  "/review",
  "/analysis",
  "/play",
  "/training",
  "/login",
  "/onboarding",
]);

/** In dieser Sitzung schon erledigt oder fehlgeschlagen – nicht endlos wiederholen */
const attempted = new Set<string>();

export interface AutoAnalysisState {
  current: GameSummary | null;
  progress: number;
  queued: number;
  lastDone: { game: GameSummary; accuracy: number; brilliant: number } | null;
}

export const autoAnalysisStateAtom = atom<AutoAnalysisState>({
  current: null,
  progress: 0,
  queued: 0,
  lastDone: null,
});

/** Einmal in der App-Hülle einbinden. */
export const useAutoAnalysis = () => {
  const { user } = useAuth();
  const router = useRouter();
  const settings = useAtomValue(autoAnalyzeAtom);
  const level = useAtomValue(analysisLevelAtom);
  const notify = useAtomValue(notifyAtom);
  const workersNb = useAtomValue(engineWorkersNbAtom);
  const setState = useSetAtom(autoAnalysisStateAtom);
  const queryClient = useQueryClient();
  const { games, hasOlder, isFetchingOlder, fetchOlder } = useAllGames();

  const paused =
    !user ||
    !settings.enabled ||
    !router.isReady ||
    BUSY_ROUTES.has(router.pathname);

  const candidates = useMemo(
    () => games.filter((g) => g.rules === "chess" && g.moves >= 6),
    [games]
  );
  const ids = useMemo(() => candidates.map((g) => g.id), [candidates]);
  const summaries = useQuery({
    queryKey: ["auto-summaries", ids],
    queryFn: () => loadSummaries(ids),
    enabled: !paused && ids.length > 0,
    staleTime: 10 * 60_000,
  });

  const running = useRef(false);
  const active = useRef<{
    engine: UciEngine | null;
    cancelled: boolean;
    id: string;
  } | null>(null);
  const [tick, setTick] = useState(0);

  const queue = useMemo(() => {
    if (paused || !summaries.isSuccess) return [];
    return candidates.filter(
      (g) => !summaries.data[g.id] && !attempted.has(g.id)
    );
    // tick: nach jeder Partie neu filtern (attempted ist kein State)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, candidates, summaries.data, summaries.isSuccess, tick]);

  // Pausieren (andere Seite rechnet, Einstellung aus): laufende Analyse abbrechen,
  // die Partie kommt später wieder dran
  useEffect(() => {
    if (!paused) return;
    const a = active.current;
    if (!a) return;
    a.cancelled = true;
    a.engine?.shutdown();
    attempted.delete(a.id);
    active.current = null;
    running.current = false;
    setState((s) => ({ ...s, current: null, progress: 0 }));
  }, [paused, setState]);

  // Alles Geladene erledigt → ältere Monate nachladen
  useEffect(() => {
    if (paused || !summaries.isSuccess || queue.length || running.current)
      return;
    if (hasOlder && !isFetchingOlder) fetchOlder();
  }, [
    paused,
    summaries.isSuccess,
    queue.length,
    hasOlder,
    isFetchingOlder,
    fetchOlder,
  ]);

  useEffect(() => {
    if (running.current || !queue.length || !isWasmSupported()) return;
    const game = queue[0];
    attempted.add(game.id);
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
        // Inzwischen anderswo analysiert (z. B. in der Review geöffnet)?
        if (await hasLocalAnalysis(game.id)) return;
        if (job.cancelled) return;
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
          const acc = me.accuracy.toFixed(1).replace(".", decSep());
          const opp = opponentOf(game).username;
          showNotification(
            tx("Partie analysiert", "Game analysed"),
            tx(
              `Deine Partie gegen ${opp}: ${acc} %`,
              `Your game against ${opp}: ${acc}%`
            ) +
              (brilliant
                ? tx(
                    ` – ${brilliant} brillante${brilliant > 1 ? "" : "r"} Zug${brilliant > 1 ? "e" : ""}!`,
                    ` – ${brilliant} brilliant move${brilliant > 1 ? "s" : ""}!`
                  )
                : ""),
            `/review?cc=${encodeURIComponent(game.id)}`,
            game.id
          );
        }
      } catch (error) {
        if (!job.cancelled) console.warn("Auto-Analyse fehlgeschlagen", error);
      } finally {
        if (!job.cancelled) {
          job.engine?.shutdown();
          running.current = false;
          active.current = null;
          setState((s) => ({ ...s, current: null, progress: 0 }));
        }
        setTick((t) => t + 1);
      }
    })();
    // Bewusst nur auf die Warteschlange reagieren
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue[0]?.id, tick]);

  useEffect(() => {
    setState((s) =>
      s.queued === queue.length ? s : { ...s, queued: queue.length }
    );
  }, [queue.length, setState]);
};

/** Unsichtbare Komponente für die App-Hülle */
export function AutoAnalysisRunner() {
  useAutoAnalysis();
  return null;
}
