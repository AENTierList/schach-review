/** Kurzform einer Review aus Sicht des Nutzers – wird fürs Profil im Konto abgelegt. */
import { GameStatSummary, SummaryExt, TrainingItem } from "@/lib/api";
import { OpenGamePayload } from "@/lib/analysisStore";
import { MoveClassification as C } from "@/types/enums";
import { openingFamily } from "./timeNotes";
import { ReviewData } from "./types";

/** Version der Zusatzdaten – höher setzen, wenn sich die Berechnung ändert */
export const SUMMARY_EXT_VERSION = 2;

const TRAIN = new Set<string>([C.Blunder, C.Mistake, C.Miss]);
const MAX_PGN = 14_000;

const tally = (lists: string[][]) => {
  const out: Record<string, number> = {};
  for (const l of lists) for (const k of l) out[k] = (out[k] ?? 0) + 1;
  return out;
};

export const toStatSummary = (
  review: ReviewData,
  meta: OpenGamePayload
): GameStatSummary | null => {
  if (!meta.source || !meta.outcome || !meta.endTime) return null;
  const color = meta.userColor === "white" ? "w" : "b";
  const me = color === "w" ? review.white : review.black;
  const opp = color === "w" ? review.black : review.white;
  const mine = review.moves.filter((m) => m.color === color);

  const mistakes: TrainingItem[] = mine
    .filter(
      (m) =>
        m.classification &&
        TRAIN.has(m.classification) &&
        m.bestUci &&
        m.bestSan
    )
    .slice(0, 8)
    .map((m) => ({
      id: `${meta.id}:${m.ply}`,
      gameId: meta.id,
      ply: m.ply,
      fen: m.fenBefore,
      color,
      played: m.uci,
      playedSan: m.sanDe,
      best: m.bestUci!,
      bestSan: m.bestSanDe ?? m.bestSan!,
      good: m.goodUcis.filter((u) => u !== m.uci),
      cls: m.classification!,
      missed: m.missedMotifs,
    }));

  const t = me.time;
  const ext: SummaryExt = {
    phases: { ...me.phases },
    opening: openingFamily(review.opening) || undefined,
    lastBookPly: mine
      .filter((m) => m.classification === C.Book)
      .reduce((a, m) => Math.max(a, m.ply), 0),
    motifs: {
      played: tally(
        mine
          .filter(
            (m) =>
              m.classification !== C.Blunder && m.classification !== C.Mistake
          )
          .map((m) => m.motifs)
      ),
      missed: tally(mine.map((m) => m.missedMotifs)),
      allowed: tally(mine.map((m) => m.allowedMotifs)),
    },
    time: t
      ? {
          avg: Math.round(t.avg * 10) / 10,
          median: Math.round(t.median * 10) / 10,
          rushedErrors: t.rushedErrors,
          troubleErrors: t.troubleErrors,
          fast: t.accuracyBySpeed.fast,
          normal: t.accuracyBySpeed.normal,
          slow: t.accuracyBySpeed.slow,
        }
      : null,
    mistakes,
    brilliants: mine
      .filter((m) => m.classification === C.Brilliant)
      .map((m) => ({ ply: m.ply, san: m.sanDe })),
    pgn: meta.pgn.length <= MAX_PGN ? meta.pgn : undefined,
    url: meta.url,
    timeControl: meta.timeControl,
  };

  return {
    v: 1,
    extV: SUMMARY_EXT_VERSION,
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
    moves: mine.length,
    counts: { ...me.counts },
    ext,
  };
};
