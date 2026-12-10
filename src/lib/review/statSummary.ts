/** Kurzform einer Review aus Sicht des Nutzers – wird fürs Profil im Konto abgelegt. */
import { GameStatSummary } from "@/lib/api";
import { OpenGamePayload } from "@/lib/analysisStore";
import { ReviewData } from "./types";

export const toStatSummary = (
  review: ReviewData,
  meta: OpenGamePayload
): GameStatSummary | null => {
  if (!meta.source || !meta.outcome || !meta.endTime) return null;
  const color = meta.userColor === "white" ? "w" : "b";
  const me = color === "w" ? review.white : review.black;
  const opp = color === "w" ? review.black : review.white;
  return {
    v: 1,
    source: meta.source,
    color,
    timeClass: meta.timeClass ?? "rapid",
    endTime: meta.endTime,
    outcome: meta.outcome,
    opponent: opp.name,
    rating: me.rating,
    opponentRating: opp.rating,
    accuracy: Math.round(me.accuracy * 10) / 10,
    opponentAccuracy: Math.round(opp.accuracy * 10) / 10,
    estimatedElo: me.estimatedElo ? Math.round(me.estimatedElo) : undefined,
    moves: review.moves.filter((m) => m.color === color).length,
    counts: { ...me.counts },
  };
};
