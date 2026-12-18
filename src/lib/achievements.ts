/** Erfolge: werden aus den analysierten Partien (und dem Training) berechnet. */
import { AnalyzedGame } from "./profileStats";
import { tx } from "@/lib/i18n";

export interface AchievementInput {
  games: AnalyzedGame[];
  trainingSolved: number;
  friends: number;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  color: string;
  /** Fortschritt 0..1 */
  progress: (i: AchievementInput) => number;
}

const count = (games: AnalyzedGame[], key: string) =>
  games.reduce((s, g) => s + (g.counts?.[key] ?? 0), 0);
const ratio = (have: number, need: number) => Math.min(1, have / need);

const longestWinStreak = (games: AnalyzedGame[]) => {
  let best = 0;
  let cur = 0;
  for (const g of [...games].sort((a, b) => a.endTime - b.endTime)) {
    cur = g.outcome === "win" ? cur + 1 : 0;
    best = Math.max(best, cur);
  }
  return best;
};

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: "first_brilliant",
    title: tx("Erster Geniestreich", "First Stroke of Genius"),
    description: tx(
      "Spiele deinen ersten brillanten Zug.",
      "Play your first brilliant move."
    ),
    icon: "mdi:diamond-stone",
    color: "#1baca6",
    progress: ({ games }) => ratio(count(games, "brilliant"), 1),
  },
  {
    id: "brilliant_10",
    title: tx("Brillanz-Sammler", "Brilliance Collector"),
    description: tx("Sammle 10 brillante Züge.", "Collect 10 brilliant moves."),
    icon: "mdi:diamond",
    color: "#1baca6",
    progress: ({ games }) => ratio(count(games, "brilliant"), 10),
  },
  {
    id: "great_10",
    title: tx("Großartig!", "Great!"),
    description: tx("Finde 10 großartige Züge.", "Find 10 great moves."),
    icon: "mdi:exclamation-thick",
    color: "#5c8bb0",
    progress: ({ games }) => ratio(count(games, "great"), 10),
  },
  {
    id: "acc_90",
    title: tx("Präzisionsarbeit", "Precision Work"),
    description: tx(
      "Erreiche 90 % Genauigkeit in einer Partie.",
      "Reach 90% accuracy in a game."
    ),
    icon: "mdi:bullseye-arrow",
    color: "#81b64c",
    progress: ({ games }) => (games.some((g) => g.accuracy >= 90) ? 1 : 0),
  },
  {
    id: "acc_95",
    title: tx("Fast wie die Engine", "Almost an Engine"),
    description: tx(
      "Erreiche 95 % Genauigkeit (mind. 20 Züge).",
      "Reach 95% accuracy (at least 20 moves)."
    ),
    icon: "mdi:robot-happy",
    color: "#81b64c",
    progress: ({ games }) =>
      games.some((g) => g.accuracy >= 95 && g.moves >= 20) ? 1 : 0,
  },
  {
    id: "clean_10",
    title: tx("Sauberes Spiel", "Clean Play"),
    description: tx("10 Partien ohne Patzer.", "10 games without a blunder."),
    icon: "mdi:shield-check",
    color: "#96bc4b",
    progress: ({ games }) =>
      ratio(games.filter((g) => (g.counts?.blunder ?? 0) === 0).length, 10),
  },
  {
    id: "flawless",
    title: tx("Fehlerfrei", "Flawless"),
    description: tx(
      "Eine Partie (mind. 20 Züge) ohne Fehler, Patzer oder verpasste Chance.",
      "A game (at least 20 moves) without a mistake, blunder or miss."
    ),
    icon: "mdi:check-decagram",
    color: "#96bc4b",
    progress: ({ games }) =>
      games.some(
        (g) =>
          g.moves >= 20 &&
          !(g.counts?.blunder ?? 0) &&
          !(g.counts?.mistake ?? 0) &&
          !(g.counts?.miss ?? 0)
      )
        ? 1
        : 0,
  },
  {
    id: "upset",
    title: tx("David gegen Goliath", "David vs. Goliath"),
    description: tx(
      "Besiege jemanden mit mind. 200 Punkten mehr.",
      "Beat someone rated at least 200 points higher."
    ),
    icon: "mdi:sword-cross",
    color: "#e6912c",
    progress: ({ games }) =>
      games.some(
        (g) =>
          g.outcome === "win" &&
          g.rating &&
          g.opponentRating &&
          g.opponentRating - g.rating >= 200
      )
        ? 1
        : 0,
  },
  {
    id: "streak_5",
    title: tx("Siegesserie", "Winning Streak"),
    description: tx(
      "5 analysierte Siege in Folge.",
      "5 analysed wins in a row."
    ),
    icon: "mdi:fire",
    color: "#e2453b",
    progress: ({ games }) => ratio(longestWinStreak(games), 5),
  },
  {
    id: "endgame",
    title: tx("Endspielkönner", "Endgame Expert"),
    description: tx(
      "5 Partien mit mind. 90 % Genauigkeit im Endspiel.",
      "5 games with at least 90% accuracy in the endgame."
    ),
    icon: "mdi:chess-king",
    color: "#a88865",
    progress: ({ games }) =>
      ratio(games.filter((g) => (g.ext?.phases?.endgame ?? 0) >= 90).length, 5),
  },
  {
    id: "analyst_10",
    title: tx("Analytiker", "Analyst"),
    description: tx("Analysiere 10 Partien.", "Analyse 10 games."),
    icon: "mdi:magnify-scan",
    color: "#a7a6a2",
    progress: ({ games }) => ratio(games.length, 10),
  },
  {
    id: "analyst_100",
    title: tx("Großmeister der Analyse", "Grandmaster of Analysis"),
    description: tx("Analysiere 100 Partien.", "Analyse 100 games."),
    icon: "mdi:telescope",
    color: "#f7c631",
    progress: ({ games }) => ratio(games.length, 100),
  },
  {
    id: "training_25",
    title: tx("Fleißig trainiert", "Hard Worker"),
    description: tx(
      "Löse 25 Übungen aus deinen Fehlern.",
      "Solve 25 exercises from your mistakes."
    ),
    icon: "mdi:school",
    color: "#7f5af0",
    progress: ({ trainingSolved }) => ratio(trainingSolved, 25),
  },
  {
    id: "both",
    title: tx("Zweigleisig", "Two Tracks"),
    description: tx(
      "Analysiere Partien von chess.com und Lichess.",
      "Analyse games from chess.com and Lichess."
    ),
    icon: "mdi:source-branch",
    color: "#5c8bb0",
    progress: ({ games }) =>
      games.some((g) => g.source === "chesscom") &&
      games.some((g) => g.source === "lichess")
        ? 1
        : 0,
  },
  {
    id: "friend",
    title: tx("Nicht allein", "Not Alone"),
    description: tx(
      "Füge deinen ersten Freund hinzu.",
      "Add your first friend."
    ),
    icon: "mdi:account-heart",
    color: "#e273a8",
    progress: ({ friends }) => ratio(friends, 1),
  },
];

const SEEN_KEY = "achievementsSeen";

export const seenAchievements = (): Set<string> => {
  if (typeof window === "undefined") return new Set();
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]"));
  } catch {
    return new Set();
  }
};

export const markSeen = (ids: string[]) => {
  const seen = seenAchievements();
  ids.forEach((i) => seen.add(i));
  localStorage.setItem(SEEN_KEY, JSON.stringify([...seen]));
};
