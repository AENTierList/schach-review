/**
 * Puzzle-Fortschritt: Wertung, gelöste Aufgaben, Bestleistungen. Liegt auf dem
 * Gerät und wird mit dem Konto abgeglichen (mergeState).
 */
import { blend, DEFAULT_GLICKO, Glicko, rate } from "./glicko";
import { Puzzle, toRow } from "./data";
import { decodeThemes, encodeThemes, ratingWeight } from "./themes";

/** [Puzzle, Zeit, gelöst, Puzzle-Wertung, Themen, eigene Wertung danach, nachgeholt] */
export type Round = [string, number, 0 | 1, number, string, number, 0 | 1];

export interface Run {
  t: number;
  score: number;
  /** Storm: gespielte Züge, Fehler, beste Combo, schwerstes gelöstes Puzzle, Sekunden */
  moves?: number;
  errors?: number;
  combo?: number;
  best?: number;
  secs?: number;
  /** Rennen: Platz und Teilnehmer */
  rank?: number;
  of?: number;
}

export type RunKind = "storm" | "streak" | "racer";

export interface PuzzleState {
  v: 1;
  glicko: Glicko;
  /** Zeitpunkt der letzten Wertungsänderung */
  ratedAt: number;
  rounds: Round[];
  /** zuletzt falsch gelöste Aufgaben komplett, zum Wiederholen (id → Zeile) */
  failed: Record<string, string>;
  storm: Run[];
  streak: Run[];
  racer: Run[];
}

export const MAX_ROUNDS = 2500;
const MAX_FAILED = 200;
const MAX_RUNS = 300;

export const emptyState = (): PuzzleState => ({
  v: 1,
  glicko: DEFAULT_GLICKO,
  ratedAt: 0,
  rounds: [],
  failed: {},
  storm: [],
  streak: [],
  racer: [],
});

/** Gespeicherte Daten prüfen und Fehlendes ergänzen */
export const readState = (raw: unknown): PuzzleState => {
  const s = raw as Partial<PuzzleState> | null;
  if (!s || typeof s !== "object" || s.v !== 1 || !Array.isArray(s.rounds))
    return emptyState();
  const e = emptyState();
  return {
    ...e,
    ...s,
    glicko: Number.isFinite(s.glicko?.r) ? s.glicko! : e.glicko,
  };
};

const keepFailed = (state: PuzzleState): PuzzleState => {
  const open = new Map(
    state.rounds.filter((r) => !r[2] && !r[6]).map((r) => [r[0], r[1]])
  );
  const ids = Object.keys(state.failed)
    .filter((id) => open.has(id))
    .sort((a, b) => open.get(b)! - open.get(a)!)
    .slice(0, MAX_FAILED);
  return {
    ...state,
    failed: Object.fromEntries(ids.map((id) => [id, state.failed[id]])),
  };
};

export interface RecordOptions {
  /** Thema, unter dem geübt wurde (zählt dann weniger für die Wertung) */
  theme?: string | null;
  rated?: boolean;
  now?: number;
}

/** Ergebnis eintragen. Schon einmal gespielte Aufgaben ändern die Wertung nicht mehr. */
export const recordRound = (
  state: PuzzleState,
  puzzle: Puzzle,
  win: boolean,
  { theme = null, rated = true, now = Date.now() }: RecordOptions = {}
): { state: PuzzleState; diff: number } => {
  const i = state.rounds.findIndex((r) => r[0] === puzzle.id);
  const failed = win
    ? state.failed
    : { ...state.failed, [puzzle.id]: toRow(puzzle) };
  if (i >= 0) {
    const rounds = [...state.rounds];
    const old = rounds[i];
    if (win && !old[2]) rounds[i] = [...old.slice(0, 6), 1] as Round;
    return { state: keepFailed({ ...state, rounds, failed }), diff: 0 };
  }
  const glicko = rated
    ? blend(
        state.glicko,
        rate(state.glicko, puzzle.rating, win),
        ratingWeight(theme, win)
      )
    : state.glicko;
  const round: Round = [
    puzzle.id,
    now,
    win ? 1 : 0,
    puzzle.rating,
    encodeThemes(puzzle.themes),
    Math.round(glicko.r),
    0,
  ];
  return {
    state: keepFailed({
      ...state,
      glicko,
      ratedAt: rated ? now : state.ratedAt,
      rounds: [...state.rounds, round].slice(-MAX_ROUNDS),
      failed,
    }),
    diff: Math.round(glicko.r) - Math.round(state.glicko.r),
  };
};

export const addRun = (
  state: PuzzleState,
  kind: RunKind,
  run: Run
): PuzzleState => ({
  ...state,
  [kind]: limitRuns([...state[kind], run]),
});

/** Älteste Läufe weglassen, den besten aber immer behalten */
const limitRuns = (runs: Run[]): Run[] => {
  if (runs.length <= MAX_RUNS) return runs;
  const best = runs.reduce((a, b) => (b.score > a.score ? b : a));
  const tail = runs.slice(-MAX_RUNS);
  return tail.includes(best) ? tail : [best, ...tail.slice(1)];
};

/** Zwei Geräte zusammenführen: Vereinigung der Runden, Wertung vom neueren Stand. */
export const mergeState = (a: PuzzleState, b: PuzzleState): PuzzleState => {
  const rounds = new Map<string, Round>();
  for (const r of [...a.rounds, ...b.rounds]) {
    const old = rounds.get(r[0]);
    if (!old) rounds.set(r[0], r);
    else {
      const first = old[1] <= r[1] ? old : r;
      rounds.set(r[0], [
        ...first.slice(0, 6),
        old[6] || r[6] || (!first[2] && (old[2] || r[2])) ? 1 : 0,
      ] as Round);
    }
  }
  const runs = (k: RunKind) =>
    limitRuns(
      [...new Map([...a[k], ...b[k]].map((r) => [r.t, r])).values()].sort(
        (x, y) => x.t - y.t
      )
    );
  const newer = a.ratedAt >= b.ratedAt ? a : b;
  return keepFailed({
    v: 1,
    glicko: newer.glicko,
    ratedAt: newer.ratedAt,
    rounds: [...rounds.values()].sort((x, y) => x[1] - y[1]).slice(-MAX_ROUNDS),
    failed: { ...a.failed, ...b.failed },
    storm: runs("storm"),
    streak: runs("streak"),
    racer: runs("racer"),
  });
};

const DAY = 86400_000;
export const highscores = (runs: Run[], now = Date.now()) => {
  const best = (since: number) =>
    runs.reduce((m, r) => (r.t >= since ? Math.max(m, r.score) : m), 0);
  const today = new Date(now).setHours(0, 0, 0, 0);
  return {
    day: best(today),
    week: best(now - 7 * DAY),
    month: best(now - 30 * DAY),
    all: best(0),
  };
};

export interface ThemeResult {
  theme: string;
  n: number;
  wins: number;
  fixed: number;
  /** offen zum Wiederholen */
  open: number;
  /** Leistung wie bei Lichess: Ø Puzzle-Wertung − 500 + 1000 × Quote */
  performance: number;
}

const result = (theme: string, rounds: Round[]): ThemeResult => {
  const n = rounds.length;
  const wins = rounds.filter((r) => r[2]).length;
  const fixed = rounds.filter((r) => !r[2] && r[6]).length;
  return {
    theme,
    n,
    wins,
    fixed,
    open: n - wins - fixed,
    performance: n
      ? Math.round(
          rounds.reduce((s, r) => s + r[3], 0) / n - 500 + (1000 * wins) / n
        )
      : 0,
  };
};

/** Themen ohne Aussage über Stärken (Länge, Ziel, Herkunft) */
const NOT_A_SKILL = new Set([
  "oneMove",
  "short",
  "long",
  "veryLong",
  "mate",
  "equality",
  "advantage",
  "crushing",
  "master",
  "masterVsMaster",
  "superGM",
]);

export const dashboard = (
  state: PuzzleState,
  days: number,
  now = Date.now()
) => {
  const rounds = state.rounds.filter((r) => r[1] >= now - days * DAY);
  const byTheme = new Map<string, Round[]>();
  for (const r of rounds)
    for (const t of decodeThemes(r[4]))
      byTheme.set(t, [...(byTheme.get(t) ?? []), r]);
  const themes = [...byTheme]
    .map(([t, list]) => result(t, list))
    .sort((a, b) => b.n - a.n);
  const all = result("", rounds);
  const min = Math.max(3, Math.floor(rounds.length / 40));
  const skills = themes.filter((t) => t.n >= min && !NOT_A_SKILL.has(t.theme));
  return {
    all,
    themes,
    skills,
    weak: skills
      .filter((t) => t.wins < t.n && t.performance < all.performance)
      .sort((a, b) => a.performance - b.performance)
      .slice(0, 5),
    strong: skills
      .filter((t) => t.wins > 0 && t.performance > all.performance)
      .sort((a, b) => b.performance - a.performance)
      .slice(0, 5),
  };
};

/** Noch nicht nachgeholte Fehlversuche, neueste zuerst */
export const openMistakes = (state: PuzzleState, theme?: string): string[] =>
  state.rounds
    .filter(
      (r) => !r[2] && !r[6] && (!theme || decodeThemes(r[4]).includes(theme))
    )
    .map((r) => r[0])
    .reverse();
