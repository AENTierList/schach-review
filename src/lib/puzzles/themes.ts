/** Puzzle-Themen von Lichess (Namen und Erklärungen aus den Lichess-Übersetzungen, AGPL-3.0). */
import data from "@/data/puzzleThemes.json";
import { isEnglish } from "@/lib/i18n";

export interface PuzzleTheme {
  key: string;
  /** zwei Zeichen, so steht das Thema in den Puzzle-Dateien */
  code: string;
  name: string;
  desc: string;
}

export const THEME_CATEGORIES: {
  key: string;
  name: string;
  themes: PuzzleTheme[];
}[] = data.map((c) => ({
  key: c.key,
  name: isEnglish() ? c.en : c.de,
  themes: c.themes.map((t) => ({
    key: t.key,
    code: t.code,
    name: isEnglish() ? t.en : t.de,
    desc: isEnglish() ? t.descEn : t.descDe,
  })),
}));

export const THEMES = THEME_CATEGORIES.flatMap((c) => c.themes);
const byKey = new Map(THEMES.map((t) => [t.key, t]));
const byCode = new Map(THEMES.map((t) => [t.code, t]));

export const themeOf = (key: string) => byKey.get(key);
export const themeName = (key: string) => byKey.get(key)?.name ?? key;

/** "aaaf" → ["opening", …] */
export const decodeThemes = (codes: string): string[] =>
  (codes.match(/../g) ?? []).flatMap((c) => byCode.get(c)?.key ?? []);
export const encodeThemes = (keys: string[]): string =>
  keys.map((k) => byKey.get(k)?.code ?? "").join("");

const MATES = new Set(
  data
    .filter((c) => c.key === "mates" || c.key === "mateThemes")
    .flatMap((c) => c.themes.map((t) => t.key))
);
/** Themen, die die Lösung fast verraten – zählen kaum für die Wertung */
const OBVIOUS = new Set([
  "enPassant",
  "attackingF2F7",
  "doubleCheck",
  "castling",
  ...MATES,
]);
/** Themen, die nichts über die Lösung verraten */
const NEUTRAL = new Set(
  data
    .filter((c) => c.key === "phases" || c.key === "origin")
    .flatMap((c) => c.themes.map((t) => t.key))
);

/** Wie stark ein Ergebnis die Wertung bewegt (dieselben Gewichte wie bei Lichess). */
export const ratingWeight = (theme: string | null, win: boolean): number => {
  if (!theme) return 1;
  if (OBVIOUS.has(theme)) return win ? 0.1 : 0.4;
  if (!NEUTRAL.has(theme)) return win ? 0.2 : 0.7;
  return win ? 0.7 : 0.8;
};

/** "Sicilian_Defense_Najdorf_Variation" → "Sicilian Defense Najdorf Variation" */
export const openingName = (tag: string) => tag.replace(/_/g, " ");
/** Eröffnungsname aus der Review → Schlüssel der Puzzle-Eröffnung */
export const openingTag = (name: string) =>
  name
    .replace(/['’.,:]/g, "")
    .trim()
    .replace(/[\s-]+/g, "_");
