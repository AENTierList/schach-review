import LoadGameButton from "../../loadGame/loadGameButton";
import { useCallback, useEffect, useMemo } from "react";
import { useChessActions } from "@/hooks/useChessActions";
import {
  boardAtom,
  boardOrientationAtom,
  gameAtom,
  gameEvalAtom,
} from "../states";
import { useGameDatabase } from "@/hooks/useGameDatabase";
import { useAtomValue, useSetAtom } from "jotai";
import { Chess } from "chess.js";
import { useRouter } from "next/router";
import { GameEval } from "@/types/eval";
import { useOpenPgnReview } from "@/hooks/useOpenPgnReview";
import { fetchLichessGame } from "@/lib/lichess";
import { loadAnalysis, readStashedGame } from "@/lib/analysisStore";
import { tx } from "@/lib/i18n";

export default function LoadGame() {
  const router = useRouter();
  const game = useAtomValue(gameAtom);
  const { setPgn: setGamePgn } = useChessActions(gameAtom);
  const { resetToStartingPosition: resetBoard } = useChessActions(boardAtom);
  const { gameFromUrl } = useGameDatabase();
  const setEval = useSetAtom(gameEvalAtom);
  const setBoardOrientation = useSetAtom(boardOrientationAtom);
  const { open: openReview } = useOpenPgnReview();

  const joinedGameHistory = useMemo(() => game.history().join(), [game]);

  const resetAndSetGamePgn = useCallback(
    (pgn: string, orientation?: boolean, gameEval?: GameEval) => {
      const gameFromPgn = new Chess();
      gameFromPgn.loadPgn(pgn);
      if (joinedGameHistory === gameFromPgn.history().join()) return;

      resetBoard(pgn);
      setEval(gameEval);
      setGamePgn(pgn);
      setBoardOrientation(orientation ?? true);
    },
    [joinedGameHistory, resetBoard, setGamePgn, setEval, setBoardOrientation]
  );

  const { lichessGameId, orientation: orientationParam, cc } = router.query;

  // chess.com-Partie aus der Partieliste (?cc=<id>): gespeicherte Analyse verwenden,
  // sonst bewertet die Engine Zug für Zug.
  useEffect(() => {
    if (typeof cc !== "string" || !cc) return;
    const stashed = readStashedGame(cc);
    if (!stashed) return;
    let cancelled = false;
    loadAnalysis(cc).then((savedEval) => {
      if (cancelled) return;
      resetAndSetGamePgn(stashed.pgn, stashed.userColor === "white", savedEval);
    });
    return () => {
      cancelled = true;
    };
  }, [cc, resetAndSetGamePgn]);

  useEffect(() => {
    const handleLichess = async (id: string) => {
      const res = await fetchLichessGame(id);
      if (typeof res === "string") {
        resetAndSetGamePgn(res, orientationParam !== "black");
      }
    };

    if (gameFromUrl) {
      const orientation = !(
        ["ChessCheck", "Chesskit.org"].includes(gameFromUrl.site ?? "") &&
        ["Du", "You"].includes(gameFromUrl.black.name ?? "")
      );
      resetAndSetGamePgn(gameFromUrl.pgn, orientation, gameFromUrl.eval);
    } else if (typeof lichessGameId === "string" && !!lichessGameId) {
      handleLichess(lichessGameId);
    }
  }, [gameFromUrl, lichessGameId, orientationParam, resetAndSetGamePgn]);

  useEffect(() => {
    const eventHandler = (event: MessageEvent) => {
      try {
        if (!event?.data?.pgn) return;
        const { pgn, orientation } = event.data as {
          pgn: string;
          orientation?: "white" | "black";
        };
        resetAndSetGamePgn(pgn, orientation !== "black");
      } catch (error) {
        console.error("Error processing message event:", error);
      }
    };
    window.addEventListener("message", eventHandler);

    return () => {
      window.removeEventListener("message", eventHandler);
    };
  }, [resetAndSetGamePgn]);

  const isGameLoaded =
    gameFromUrl !== undefined ||
    (!!game.getHeaders().White && game.getHeaders().White !== "?") ||
    game.history().length > 0;

  return (
    <LoadGameButton
      label={
        isGameLoaded
          ? tx("Andere Partie laden", "Load another game")
          : tx("Partie / PGN laden", "Load game")
      }
      size="small"
      setGame={async (pgn, orientation) => {
        // chess.com-/Lichess-Auswahl kennt die Seite, bei PGN entscheidet der Name
        await openReview(
          pgn,
          orientation === undefined
            ? {}
            : { side: orientation ? "white" : "black", own: false }
        );
      }}
    />
  );
}
