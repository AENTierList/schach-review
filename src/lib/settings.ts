/** App-Einstellungen, die im Browser gespeichert werden. */
import { atomWithStorage } from "jotai/utils";
import { tx } from "@/lib/i18n";

export type AnalysisLevel = "fast" | "normal" | "deep";

export const ANALYSIS_LEVELS: Record<
  AnalysisLevel,
  { label: string; depth: number; hint: string }
> = {
  fast: {
    label: tx("Schnell", "Fast"),
    depth: 12,
    hint: tx("Tiefe 12 – ideal unterwegs", "Depth 12 – ideal on the go"),
  },
  normal: {
    label: tx("Normal", "Normal"),
    depth: 16,
    hint: tx(
      "Tiefe 16 – erkennt Opfer zuverlässiger",
      "Depth 16 – spots sacrifices more reliably"
    ),
  },
  deep: {
    label: tx("Gründlich", "Thorough"),
    depth: 20,
    hint: tx("Tiefe 20 – am besten im WLAN", "Depth 20 – best on Wi-Fi"),
  },
};

export const analysisLevelAtom = atomWithStorage<AnalysisLevel>(
  "analysisLevel",
  "normal"
);

export interface AutoAnalyzeSettings {
  enabled: boolean;
}

export const autoAnalyzeAtom = atomWithStorage<AutoAnalyzeSettings>(
  "autoAnalyze",
  { enabled: true }
);

/** Benachrichtigung, sobald eine Partie im Hintergrund analysiert wurde */
export const notifyAtom = atomWithStorage("notifyAnalysis", false);

export type ThemeMode = "dark" | "light" | "system";
export const themeModeAtom = atomWithStorage<ThemeMode>("themeMode", "dark");

export const BOARD_THEMES = {
  standard: { label: "Standard", light: "#f2f6fa", dark: "#5596f2" },
  gruen: {
    label: tx("Turnier", "Tournament"),
    light: "#eeeed2",
    dark: "#769656",
  },
  braun: { label: tx("Holz", "Wood"), light: "#f0d9b5", dark: "#b58863" },
  lila: { label: tx("Lila", "Purple"), light: "#e9e1f4", dark: "#9478b5" },
  marmor: { label: tx("Marmor", "Marble"), light: "#e8e6e1", dark: "#7c7a76" },
  niki: { label: "Niki", light: "#f3eef1", dark: "#eb93a3" },
} as const;
export type BoardThemeKey = keyof typeof BOARD_THEMES;
export const boardThemeAtom = atomWithStorage<BoardThemeKey>(
  "boardTheme",
  "standard"
);

/** Puzzles: Schwierigkeit relativ zur eigenen Wertung, Farbe, Wertung an/aus */
export interface PuzzleSettings {
  difficulty: number;
  color: "w" | "b" | null;
  rated: boolean;
  autoNext: boolean;
}

export const puzzleSettingsAtom = atomWithStorage<PuzzleSettings>(
  "puzzleSettings",
  { difficulty: 0, color: null, rated: true, autoNext: false }
);
