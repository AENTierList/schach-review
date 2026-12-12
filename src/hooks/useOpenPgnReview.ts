import { api } from "@/lib/api";
import { stashGameForAnalysis } from "@/lib/analysisStore";
import { toImportRow } from "@/lib/importedGames";
import { importPayload, parsePgn } from "@/lib/pgnImport";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/router";
import { useCallback, useMemo } from "react";
import { useAuth } from "./useAuth";

interface Options {
  /** vom Nutzer gewählte Seite; sonst über den Namen erraten (Standard: Weiß) */
  side?: "white" | "black";
  /**
   * Eigene Partie: kommt in die Partieliste und zählt in der Statistik.
   * Ohne Angabe nur, wenn der eigene Name in der PGN steht.
   */
  own?: boolean;
}

/** PGN mit der vollen Review öffnen (Übersicht, Zugarten, Animationen). */
export const useOpenPgnReview = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const names = useMemo(
    () =>
      [user?.chesscomUsername, user?.lichessUsername, user?.username]
        .filter((n): n is string => !!n)
        .map((n) => n.toLowerCase()),
    [user]
  );

  const open = useCallback(
    (pgn: string, { side, own }: Options = {}) => {
      const game = parsePgn(pgn);
      const isWhite = names.includes(game.white.toLowerCase());
      const isBlack = names.includes(game.black.toLowerCase());
      const isOwn = own ?? (isWhite || isBlack);
      const userColor = side ?? (isBlack && !isWhite ? "black" : "white");

      const payload = {
        ...importPayload(game, userColor),
        casual: !isOwn || undefined,
      };
      stashGameForAnalysis(payload);

      // auch in der Partieliste speichern (im Hintergrund)
      if (user && isOwn)
        api
          .addImported([
            { ...toImportRow(game.pgn, null, userColor), id: payload.id },
          ])
          .then(() => queryClient.invalidateQueries({ queryKey: ["imported"] }))
          .catch(() => undefined);

      return router.push(`/review?cc=${encodeURIComponent(payload.id)}`);
    },
    [names, user, queryClient, router]
  );

  return { open, names };
};
