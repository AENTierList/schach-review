import {
  loadAnalysis,
  OpenGamePayload,
  saveStatSummary,
} from "@/lib/analysisStore";
import { GameSummary } from "@/lib/chesscom/games";
import { buildReview } from "@/lib/review/buildReview";
import { toStatSummary } from "@/lib/review/statSummary";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

const MAX_PER_VISIT = 25;

/**
 * Ältere Analysen (vor dem Profil-Update gespeichert) haben noch keine Zusammenfassung.
 * Ist die Partie in der geladenen Liste, wird sie aus der Analyse nachberechnet.
 */
export const useStatsBackfill = (missing: string[], games: GameSummary[]) => {
  const queryClient = useQueryClient();
  const done = useRef(new Set<string>());

  useEffect(() => {
    const byId = new Map(games.map((g) => [g.id, g]));
    const todo = missing
      .filter((id) => byId.has(id) && !done.current.has(id))
      .slice(0, MAX_PER_VISIT);
    if (!todo.length) return;
    todo.forEach((id) => done.current.add(id));
    // läuft bewusst zu Ende, auch wenn sich die Liste zwischendurch ändert
    (async () => {
      let changed = false;
      for (const id of todo) {
        const g = byId.get(id)!;
        const saved = await loadAnalysis(id);
        if (!saved) continue;
        const meta: OpenGamePayload = {
          id,
          pgn: g.pgn,
          userColor: g.userColor,
          source: g.source,
          timeClass: g.timeClass,
          endTime: g.endTime,
          outcome: g.outcome,
        };
        try {
          const review = buildReview({
            pgn: g.pgn,
            gameEval: saved,
            userColor: g.userColor === "white" ? "w" : "b",
          });
          const summary = toStatSummary(review, meta);
          if (summary) {
            await saveStatSummary(id, summary);
            changed = true;
          }
        } catch {
          // Analyse passt nicht zur Partie – überspringen
        }
      }
      if (changed) queryClient.invalidateQueries({ queryKey: ["stats"] });
    })();
  }, [missing, games, queryClient]);
};
