import { useEngine } from "@/hooks/useEngine";
import {
  loadAnalysis,
  readStashedGame,
  saveAnalysis,
} from "@/lib/analysisStore";
import { getEvaluateGameParams, getGameFromPgn } from "@/lib/chess";
import {
  EngineDownloadProgress,
  subscribeEngineDownload,
} from "@/lib/engine/stockfish19";
import { buildReview } from "@/lib/review/buildReview";
import { ReviewData } from "@/lib/review/types";
import {
  engineDepthAtom,
  engineMultiPvAtom,
  engineNameAtom,
  engineWorkersNbAtom,
} from "@/sections/analysis/states";
import { useQueryClient } from "@tanstack/react-query";
import { Color } from "chess.js";
import { useAtomValue } from "jotai";
import { useEffect, useMemo, useRef, useState } from "react";

export type ReviewStage = "loading" | "analyzing" | "ready" | "error";

export interface ReviewGame {
  id: string;
  pgn: string;
  userColor: Color;
}

/**
 * Lädt eine chess.com-Partie (aus der Partieliste übergeben), nimmt eine vorhandene
 * Analyse (lokal/Konto) oder analysiert sie mit Stockfish und speichert das Ergebnis.
 */
export const useGameReview = (gameId: string | undefined) => {
  const queryClient = useQueryClient();
  const engineName = useAtomValue(engineNameAtom);
  const depth = useAtomValue(engineDepthAtom);
  const multiPv = useAtomValue(engineMultiPvAtom);
  const workersNb = useAtomValue(engineWorkersNbAtom);

  const [stage, setStage] = useState<ReviewStage>("loading");
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [download, setDownload] = useState<EngineDownloadProgress | null>(null);
  const [review, setReview] = useState<ReviewData | null>(null);
  const [needsEngine, setNeedsEngine] = useState(false);
  const started = useRef(false);

  const game: ReviewGame | null = useMemo(() => {
    if (!gameId) return null;
    const stashed = readStashedGame(gameId);
    return stashed
      ? {
          id: gameId,
          pgn: stashed.pgn,
          userColor: stashed.userColor === "white" ? "w" : "b",
        }
      : null;
  }, [gameId]);

  // 1. gespeicherte Analyse?
  useEffect(() => {
    if (!gameId) return;
    if (!game) {
      setError(
        "Diese Partie ist nicht mehr geladen. Öffne sie bitte erneut aus deiner Partieliste."
      );
      setStage("error");
      return;
    }
    let cancelled = false;
    loadAnalysis(game.id).then((saved) => {
      if (cancelled) return;
      if (saved) {
        try {
          setReview(
            buildReview({
              pgn: game.pgn,
              gameEval: saved,
              userColor: game.userColor,
            })
          );
          setStage("ready");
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
  }, [gameId, game]);

  // 2. Engine nur laden, wenn wirklich analysiert werden muss
  const engine = useEngine(needsEngine ? engineName : undefined);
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
        await saveAnalysis(game.id, gameEval);
        queryClient.invalidateQueries({ queryKey: ["summaries"] });
        setReview(
          buildReview({ pgn: game.pgn, gameEval, userColor: game.userColor })
        );
        setStage("ready");
      })
      .catch((err) => {
        console.error(err);
        setError(
          "Die Analyse ist fehlgeschlagen. Bitte versuche es noch einmal."
        );
        setStage("error");
      });
  }, [engine, game, depth, multiPv, workersNb, queryClient]);

  // Engine beim Verlassen / nach der Analyse freigeben (Speicher!)
  useEffect(() => () => engine?.shutdown(), [engine]);

  // Engine-Ladefehler erkennen (z. B. kein WebAssembly)
  useEffect(() => {
    if (!needsEngine || engine) return;
    const t = setTimeout(() => {
      if (typeof WebAssembly === "undefined") {
        setError(
          "Dein Browser unterstützt die Analyse-Engine nicht (WebAssembly fehlt)."
        );
        setStage("error");
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [needsEngine, engine]);

  return {
    game,
    stage,
    error,
    progress,
    download,
    review,
    engineReady: !!engine,
  };
};
