/** Auswertung aller analysierten Partien fürs Profil (beide Plattformen zusammen). */
import { GameStatSummary, StatsEntry } from "@/lib/api";
import { GameSummary, TimeClass, userRating } from "@/lib/chesscom/games";
import { MoveClassification } from "@/types/enums";

export interface AnalyzedGame extends GameStatSummary {
  gameId: string;
}

export interface ProfileStats {
  count: number;
  avgAccuracy: number | null;
  best: AnalyzedGame | null;
  worst: AnalyzedGame | null;
  avgByOutcome: Record<"win" | "loss" | "draw", number | null>;
  byTimeClass: { timeClass: string; count: number; avg: number }[];
  totals: Record<MoveClassification, number>;
  totalMoves: number;
  avgEstimatedElo: number | null;
  /** Genauigkeit der letzten Partien, älteste zuerst */
  trend: { t: number; accuracy: number }[];
  bySource: Record<"chesscom" | "lichess", number>;
  /** Partien ohne gespeicherte Zusammenfassung (können noch nachberechnet werden) */
  missing: string[];
}

const mean = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;

export const toAnalyzedGames = (entries: StatsEntry[]): AnalyzedGame[] =>
  entries
    .filter((e) => e.summary?.v === 1)
    .map((e) => ({ ...(e.summary as GameStatSummary), gameId: e.gameId }))
    .filter((g) => Number.isFinite(g.accuracy));

export const aggregateProfile = (entries: StatsEntry[]): ProfileStats => {
  const games = toAnalyzedGames(entries);

  const totals = Object.fromEntries(
    Object.values(MoveClassification).map((c) => [c, 0])
  ) as Record<MoveClassification, number>;
  for (const g of games)
    for (const [k, v] of Object.entries(g.counts ?? {}))
      if (k in totals && Number.isFinite(v))
        totals[k as MoveClassification] += v;

  const sortedByAcc = [...games].sort((a, b) => b.accuracy - a.accuracy);
  const byTc = new Map<string, number[]>();
  for (const g of games) {
    const list = byTc.get(g.timeClass) ?? [];
    list.push(g.accuracy);
    byTc.set(g.timeClass, list);
  }
  const outcomeAvg = (o: "win" | "loss" | "draw") =>
    mean(games.filter((g) => g.outcome === o).map((g) => g.accuracy));

  return {
    count: games.length,
    avgAccuracy: mean(games.map((g) => g.accuracy)),
    best: sortedByAcc[0] ?? null,
    worst: sortedByAcc.length > 1 ? sortedByAcc[sortedByAcc.length - 1] : null,
    avgByOutcome: {
      win: outcomeAvg("win"),
      loss: outcomeAvg("loss"),
      draw: outcomeAvg("draw"),
    },
    byTimeClass: [...byTc.entries()]
      .map(([timeClass, xs]) => ({
        timeClass,
        count: xs.length,
        avg: mean(xs)!,
      }))
      .sort((a, b) => b.count - a.count),
    totals,
    totalMoves: games.reduce((s, g) => s + (g.moves || 0), 0),
    avgEstimatedElo: mean(
      games
        .map((g) => g.estimatedElo)
        .filter((x): x is number => typeof x === "number" && x > 0)
    ),
    trend: [...games]
      .sort((a, b) => a.endTime - b.endTime)
      .slice(-30)
      .map((g) => ({ t: g.endTime, accuracy: g.accuracy })),
    bySource: {
      chesscom: games.filter((g) => g.source === "chesscom").length,
      lichess: games.filter((g) => g.source === "lichess").length,
    },
    missing: entries.filter((e) => e.summary?.v !== 1).map((e) => e.gameId),
  };
};

/** Wertungsverlauf je Modus aus den geladenen Partien (älteste zuerst). */
export const ratingSeriesFromGames = (
  games: GameSummary[],
  timeClass: TimeClass
): { t: number; rating: number }[] =>
  games
    .filter((g) => g.timeClass === timeClass && g.rated && userRating(g) > 0)
    .sort((a, b) => a.endTime - b.endTime)
    .map((g) => ({ t: g.endTime, rating: userRating(g) }));

/** Länderkürzel (z. B. aus „…/country/DE“) → Flaggen-Emoji */
export const flagEmoji = (code?: string): string => {
  const cc = (code ?? "").split("/").pop()?.toUpperCase() ?? "";
  if (!/^[A-Z]{2}$/.test(cc) || cc === "XX") return "";
  return String.fromCodePoint(
    ...[...cc].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)
  );
};
