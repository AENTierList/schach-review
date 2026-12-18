/** App-Einstellungen, die im Browser gespeichert werden. */
import { atomWithStorage } from "jotai/utils";

export type AnalysisLevel = "fast" | "normal" | "deep";

export const ANALYSIS_LEVELS: Record<
  AnalysisLevel,
  { label: string; depth: number; hint: string }
> = {
  fast: { label: "Schnell", depth: 12, hint: "Tiefe 12 – ideal unterwegs" },
  normal: {
    label: "Normal",
    depth: 16,
    hint: "Tiefe 16 – erkennt Opfer zuverlässiger",
  },
  deep: { label: "Gründlich", depth: 20, hint: "Tiefe 20 – am besten im WLAN" },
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
  gruen: { label: "Turnier", light: "#eeeed2", dark: "#769656" },
  braun: { label: "Holz", light: "#f0d9b5", dark: "#b58863" },
  lila: { label: "Lila", light: "#e9e1f4", dark: "#9478b5" },
  marmor: { label: "Marmor", light: "#e8e6e1", dark: "#7c7a76" },
  niki: { label: "Niki", light: "#f3eef1", dark: "#eb93a3" },
} as const;
export type BoardThemeKey = keyof typeof BOARD_THEMES;
export const boardThemeAtom = atomWithStorage<BoardThemeKey>(
  "boardTheme",
  "standard"
);
