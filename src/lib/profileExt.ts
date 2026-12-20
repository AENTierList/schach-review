/** Erweiterte Profil-Auswertung: Phasen, Eröffnungen, Motive, Zeit, Wochenrückblick. */
import { AnalyzedGame } from "./profileStats";
import { GameSummary, TimeClass, userRating } from "./chesscom/games";
import { Motif, MOTIFS } from "./review/motifs";
import { tx } from "@/lib/i18n";
import { BrilliantMove, collectBrilliants } from "./brilliants";

const mean = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
const nums = (xs: (number | null | undefined)[]) =>
  xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));

export interface OpeningStat {
  name: string;
  color: "w" | "b";
  count: number;
  win: number;
  draw: number;
  loss: number;
  avgAccuracy: number | null;
  avgBookPly: number | null;
  /** Partie, in der am frühesten die Theorie verlassen wurde */
  earliestExit: AnalyzedGame | null;
  games: AnalyzedGame[];
}

export const openingStats = (games: AnalyzedGame[]): OpeningStat[] => {
  const map = new Map<string, AnalyzedGame[]>();
  for (const g of games) {
    const name = g.ext?.opening;
    if (!name) continue;
    const key = `${g.color}|${name}`;
    map.set(key, [...(map.get(key) ?? []), g]);
  }
  return [...map.entries()]
    .map(([key, list]) => {
      const [color, name] = key.split("|") as ["w" | "b", string];
      const withBook = list.filter((g) => (g.ext?.lastBookPly ?? 0) > 0);
      return {
        name,
        color,
        count: list.length,
        win: list.filter((g) => g.outcome === "win").length,
        draw: list.filter((g) => g.outcome === "draw").length,
        loss: list.filter((g) => g.outcome === "loss").length,
        avgAccuracy: mean(list.map((g) => g.accuracy)),
        avgBookPly: mean(withBook.map((g) => g.ext!.lastBookPly)),
        earliestExit:
          [...withBook].sort(
            (a, b) => a.ext!.lastBookPly - b.ext!.lastBookPly
          )[0] ?? null,
        games: [...list].sort((a, b) => b.endTime - a.endTime),
      };
    })
    .sort((a, b) => b.count - a.count);
};

export const phaseStats = (games: AnalyzedGame[]) => {
  const p = (k: "opening" | "middlegame" | "endgame") =>
    mean(nums(games.map((g) => g.ext?.phases?.[k])));
  const res = {
    opening: p("opening"),
    middlegame: p("middlegame"),
    endgame: p("endgame"),
    games: games.filter((g) => g.ext?.phases).length,
  };
  const entries = (["opening", "middlegame", "endgame"] as const)
    .map((k) => [k, res[k]] as const)
    .filter(([, v]) => v !== null) as [string, number][];
  const weakest =
    entries.length >= 2 ? entries.sort((a, b) => a[1] - b[1])[0][0] : null;
  const strongest =
    entries.length >= 2 ? entries.sort((a, b) => b[1] - a[1])[0][0] : null;
  return { ...res, weakest, strongest };
};

export const PHASE_NAME: Record<string, string> = {
  opening: tx("Eröffnung", "Opening"),
  middlegame: tx("Mittelspiel", "Middlegame"),
  endgame: tx("Endspiel", "Endgame"),
};

export const motifStats = (games: AnalyzedGame[]) => {
  const sum = (kind: "played" | "missed" | "allowed") => {
    const out = Object.fromEntries(MOTIFS.map((m) => [m, 0])) as Record<
      Motif,
      number
    >;
    for (const g of games)
      for (const [k, v] of Object.entries(g.ext?.motifs?.[kind] ?? {}))
        if (k in out) out[k as Motif] += v;
    return out;
  };
  const missed = sum("missed");
  const allowed = sum("allowed");
  const played = sum("played");
  const weakness = MOTIFS.filter((m) => m !== "mate")
    .map((m) => ({ motif: m, n: missed[m] + allowed[m] }))
    .sort((a, b) => b.n - a.n)[0];
  return {
    played,
    missed,
    allowed,
    weakness: weakness && weakness.n >= 2 ? weakness.motif : null,
    games: games.filter((g) => g.ext?.motifs).length,
  };
};

export const timeStats = (games: AnalyzedGame[]) => {
  const t = games.map((g) => g.ext?.time).filter((x) => !!x);
  return {
    games: t.length,
    rushedErrors: t.reduce((s, x) => s + x!.rushedErrors, 0),
    troubleErrors: t.reduce((s, x) => s + x!.troubleErrors, 0),
    fast: mean(nums(t.map((x) => x!.fast))),
    normal: mean(nums(t.map((x) => x!.normal))),
    slow: mean(nums(t.map((x) => x!.slow))),
    avgMoveTime: mean(nums(t.map((x) => x!.avg))),
  };
};

// ---------- Wochenrückblick ----------

/** Montag 0:00 der Woche, in der `ms` liegt */
export const weekStart = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
};

export const weekKey = (start: number) => {
  const d = new Date(start);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

export interface WeeklyReport {
  start: number;
  end: number;
  games: number;
  win: number;
  draw: number;
  loss: number;
  ratingChanges: { timeClass: TimeClass; from: number; to: number }[];
  analyzed: number;
  avgAccuracy: number | null;
  prevAvgAccuracy: number | null;
  best: AnalyzedGame | null;
  brilliants: number;
  /** gespeicherte Brilliants der Woche zum Durchklicken, älteste zuerst */
  brilliantMoves: BrilliantMove[];
  blunders: number;
  /** häufigstes Problem (Motiv) der Woche */
  weakness: Motif | null;
  rushedErrors: number;
}

export const weeklyReport = (
  games: GameSummary[],
  analyzed: AnalyzedGame[],
  start: number
): WeeklyReport => {
  const end = start + 7 * 86400_000;
  const inWeek = games.filter((g) => g.endTime >= start && g.endTime < end);
  const aWeek = analyzed.filter((g) => g.endTime >= start && g.endTime < end);
  const aPrev = analyzed.filter(
    (g) => g.endTime >= start - 7 * 86400_000 && g.endTime < start
  );
  const ratingChanges: WeeklyReport["ratingChanges"] = [];
  for (const tc of [
    "bullet",
    "blitz",
    "rapid",
    "classical",
    "daily",
  ] as TimeClass[]) {
    const list = inWeek
      .filter((g) => g.timeClass === tc && g.rated && g.source === "chesscom")
      .sort((a, b) => a.endTime - b.endTime);
    if (list.length < 1) continue;
    // Wertung vor der ersten Partie der Woche: letzte Partie davor, sonst erste der Woche
    const before = games
      .filter(
        (g) =>
          g.timeClass === tc &&
          g.rated &&
          g.source === "chesscom" &&
          g.endTime < start
      )
      .sort((a, b) => b.endTime - a.endTime)[0];
    ratingChanges.push({
      timeClass: tc,
      from: userRating(before ?? list[0]),
      to: userRating(list[list.length - 1]),
    });
  }
  const m = motifStats(aWeek);
  return {
    start,
    end,
    games: inWeek.length,
    win: inWeek.filter((g) => g.outcome === "win").length,
    draw: inWeek.filter((g) => g.outcome === "draw").length,
    loss: inWeek.filter((g) => g.outcome === "loss").length,
    ratingChanges: ratingChanges.sort(
      (a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from)
    ),
    analyzed: aWeek.length,
    avgAccuracy: mean(aWeek.map((g) => g.accuracy)),
    prevAvgAccuracy: mean(aPrev.map((g) => g.accuracy)),
    best: [...aWeek].sort((a, b) => b.accuracy - a.accuracy)[0] ?? null,
    brilliants: aWeek.reduce((s, g) => s + (g.counts?.brilliant ?? 0), 0),
    brilliantMoves: collectBrilliants(aWeek),
    blunders: aWeek.reduce((s, g) => s + (g.counts?.blunder ?? 0), 0),
    weakness: m.weakness,
    rushedErrors: timeStats(aWeek).rushedErrors,
  };
};
