import { useEngineWithStatus } from "@/hooks/useEngine";
import {
  deleteLocalAnalysis,
  loadAnalysis,
  OpenGamePayload,
  readStashedGame,
  saveAnalysis,
  saveStatSummary,
  stashGameForAnalysis,
} from "@/lib/analysisStore";
import { api, StatsEntry } from "@/lib/api";
import { ANALYSIS_LEVELS, analysisLevelAtom } from "@/lib/settings";
import { openingFamily } from "@/lib/review/timeNotes";
import { toStatSummary } from "@/lib/review/statSummary";
import { getEvaluateGameParams, getGameFromPgn } from "@/lib/chess";
import {
  EngineDownloadProgress,
  subscribeEngineDownload,
} from "@/lib/engine/stockfish19";
import { buildReview } from "@/lib/review/buildReview";
import { ReviewData } from "@/lib/review/types";
import {
  engineMultiPvAtom,
  engineNameAtom,
  engineWorkersNbAtom,
} from "@/sections/analysis/states";
import { useQueryClient } from "@tanstack/react-query";
import { Color } from "chess.js";
import { useAtomValue } from "jotai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { tx } from "@/lib/i18n";

export type ReviewStage = "loading" | "analyzing" | "ready" | "error";

export interface ReviewGame {
  id: string;
  pgn: string;
  userColor: Color;
  source: "chesscom" | "lichess" | "pgn";
  meta: OpenGamePayload;
}

const toGame = (id: string, p: OpenGamePayload): ReviewGame => ({
  id,
  pgn: p.pgn,
  userColor: p.userColor === "white" ? "w" : "b",
  source: p.source ?? "chesscom",
  meta: p,
});

/**
 * Lädt eine chess.com-Partie (aus der Partieliste übergeben), nimmt eine vorhandene
 * Analyse (lokal/Konto) oder analysiert sie mit Stockfish und speichert das Ergebnis.
 */
export const useGameReview = (gameId: string | undefined) => {
  const queryClient = useQueryClient();
  const engineName = useAtomValue(engineNameAtom);
  const level = useAtomValue(analysisLevelAtom);
  const [depthOverride, setDepthOverride] = useState<number | null>(null);
  const depth = depthOverride ?? ANALYSIS_LEVELS[level].depth;
  const multiPv = useAtomValue(engineMultiPvAtom);
  const workersNb = useAtomValue(engineWorkersNbAtom);

  const [stage, setStage] = useState<ReviewStage>("loading");
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [download, setDownload] = useState<EngineDownloadProgress | null>(null);
  const [review, setReview] = useState<ReviewData | null>(null);
  const [needsEngine, setNeedsEngine] = useState(false);
  const started = useRef(false);
  const [analyzedDepth, setAnalyzedDepth] = useState<number | null>(null);

  const stashedGame: ReviewGame | null = useMemo(() => {
    if (!gameId) return null;
    const stashed = readStashedGame(gameId);
    return stashed ? toGame(gameId, stashed) : null;
  }, [gameId]);
  // Ohne Übergabe aus der Liste (z. B. aus Training/Profil): PGN aus dem Konto holen
  const [fetchedGame, setFetchedGame] = useState<ReviewGame | null>(null);
  const [lookupDone, setLookupDone] = useState(false);
  useEffect(() => {
    if (!gameId || stashedGame) return;
    let cancelled = false;
    api
      .getSummary(gameId)
      .then((s) => {
        if (cancelled || !s.ext?.pgn) return;
        const payload: OpenGamePayload = {
          id: gameId,
          pgn: s.ext.pgn,
          userColor: s.color === "w" ? "white" : "black",
          source: s.source,
          timeClass: s.timeClass,
          endTime: s.endTime,
          outcome: s.outcome,
          url: s.ext.url,
          timeControl: s.ext.timeControl,
        };
        stashGameForAnalysis(payload);
        setFetchedGame(toGame(gameId, payload));
      })
      .catch(() => undefined)
      .finally(() => !cancelled && setLookupDone(true));
    return () => {
      cancelled = true;
    };
  }, [gameId, stashedGame]);
  const game = stashedGame ?? fetchedGame;

  // Wie oft wurde eine Eröffnung schon gespielt (für Zeit-Hinweise im Buch)?
  const openingCount = useCallback(
    (family: string) => {
      const stats = queryClient.getQueryData<StatsEntry[]>(["stats"]) ?? [];
      return stats.filter(
        (e) =>
          e.gameId !== gameId &&
          openingFamily(e.summary?.ext?.opening) === family
      ).length;
    },
    [queryClient, gameId]
  );

  // 1. gespeicherte Analyse?
  useEffect(() => {
    if (!gameId) return;
    if (!game && !lookupDone) return;
    if (!game) {
      setError(
        tx(
          "Diese Partie ist nicht mehr geladen. Öffne sie bitte erneut aus deiner Partieliste.",
          "This game is no longer loaded. Please open it again from your game list."
        )
      );
      setStage("error");
      return;
    }
    let cancelled = false;
    loadAnalysis(game.id).then((saved) => {
      if (cancelled) return;
      if (saved) {
        setAnalyzedDepth(saved.settings?.depth ?? null);
        try {
          const built = buildReview({
            pgn: game.pgn,
            gameEval: saved,
            userColor: game.userColor,
            openingCount,
          });
          setReview(built);
          setStage("ready");
          // Zusammenfassung mit aktueller Bewertungslogik auffrischen
          const summary = toStatSummary(built, game.meta);
          if (summary && !game.meta.casual) {
            saveStatSummary(game.id, summary).then(() =>
              queryClient.invalidateQueries({ queryKey: ["stats"] })
            );
          }
          return;
        } catch {
          // gespeicherte Analyse passt nicht (z. B. alte Version) → neu analysieren
        }
      }
      setNeedsEngine(true);
      setStage("analyzing");
    });
    return () => {
      cancelled = true;
    };
  }, [gameId, game, lookupDone, queryClient, openingCount]);

  // 2. Engine nur laden, wenn wirklich analysiert werden muss
  const { engine, failed: engineFailed } = useEngineWithStatus(
    needsEngine ? engineName : undefined
  );
  useEffect(() => {
    if (!engineFailed) return;
    setError(
      tx(
        "Stockfish ließ sich auf diesem Gerät nicht starten. Schließe andere Apps und versuche es noch einmal.",
        "Stockfish could not start on this device. Close other apps and try again."
      )
    );
    setStage("error");
  }, [engineFailed]);
  useEffect(
    () => (needsEngine ? subscribeEngineDownload(setDownload) : undefined),
    [needsEngine]
  );

  useEffect(() => {
    if (!engine || !game || started.current || !engine.getIsReady()) return;
    started.current = true;
    const chess = getGameFromPgn(game.pgn);
    const params = getEvaluateGameParams(chess);
    const headers = chess.getHeaders();
    engine
      .evaluateGame({
        ...params,
        depth,
        multiPv,
        workersNb,
        setEvaluationProgress: setProgress,
        playersRatings: {
          white: Number(headers.WhiteElo) || undefined,
          black: Number(headers.BlackElo) || undefined,
        },
      })
      .then(async (gameEval) => {
        setProgress(100);
        setAnalyzedDepth(depth);
        const { remote } = await saveAnalysis(
          game.id,
          gameEval,
          game.meta.casual
        );
        queryClient.invalidateQueries({ queryKey: ["summaries"] });
        const built = buildReview({
          pgn: game.pgn,
          gameEval,
          userColor: game.userColor,
          openingCount,
        });
        setReview(built);
        setStage("ready");
        const summary = toStatSummary(built, game.meta);
        remote.then(async (ok) => {
          if (ok && summary) await saveStatSummary(game.id, summary);
          queryClient.invalidateQueries({ queryKey: ["stats"] });
        });
      })
      .catch((err) => {
        console.error(err);
        setError(
          tx(
            "Die Analyse ist fehlgeschlagen. Bitte versuche es noch einmal.",
            "The analysis failed. Please try again."
          )
        );
        setStage("error");
      });
  }, [engine, game, depth, multiPv, workersNb, queryClient, openingCount]);

  // Engine beim Verlassen / nach der Analyse freigeben (Speicher!)
  useEffect(() => () => engine?.shutdown(), [engine]);

  // Engine-Ladefehler erkennen (z. B. kein WebAssembly)
  useEffect(() => {
    if (!needsEngine || engine) return;
    const t = setTimeout(() => {
      if (typeof WebAssembly === "undefined") {
        setError(
          tx(
            "Dein Browser unterstützt die Analyse-Engine nicht (WebAssembly fehlt).",
            "Your browser does not support the analysis engine (WebAssembly missing)."
          )
        );
        setStage("error");
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [needsEngine, engine]);

  /** Partie mit anderer Tiefe neu analysieren (lokale Analyse wird ersetzt) */
  const reanalyze = useCallback(
    async (newDepth: number) => {
      if (!game) return;
      await deleteLocalAnalysis(game.id);
      started.current = false;
      setDepthOverride(newDepth);
      setReview(null);
      setProgress(0);
      setNeedsEngine(true);
      setStage("analyzing");
    },
    [game]
  );

  return {
    reanalyze,
    analyzedDepth,
    game,
    stage,
    error,
    progress,
    download,
    review,
    engineReady: !!engine,
  };
};
