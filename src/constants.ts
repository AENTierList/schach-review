import { EngineName, MoveClassification } from "./types/enums";
import { tx } from "@/lib/i18n";

export const MAIN_THEME_COLOR = "#3B9AC6";
export const LINEAR_PROGRESS_BAR_COLOR = "#3B9AC6";

/** Farben passend zu den Icons in public/icons/classification/ */
export const CLASSIFICATION_COLORS: Record<MoveClassification, string> = {
  [MoveClassification.Brilliant]: "#1baca6",
  [MoveClassification.Great]: "#749bbf",
  [MoveClassification.Best]: "#81b64c",
  [MoveClassification.Excellent]: "#81b64c",
  [MoveClassification.Good]: "#95b776",
  [MoveClassification.Book]: "#a88865",
  [MoveClassification.Forced]: "#969696",
  [MoveClassification.Inaccuracy]: "#f7c631",
  [MoveClassification.Mistake]: "#ffa459",
  [MoveClassification.Miss]: "#ff7769",
  [MoveClassification.Blunder]: "#fa412d",
};

export const CLASSIFICATION_LABELS: Record<MoveClassification, string> = {
  [MoveClassification.Brilliant]: tx("Brillant", "Brilliant"),
  [MoveClassification.Great]: tx("Großartig", "Great"),
  [MoveClassification.Best]: tx("Bester Zug", "Best"),
  [MoveClassification.Excellent]: tx("Exzellent", "Excellent"),
  [MoveClassification.Good]: tx("Gut", "Good"),
  [MoveClassification.Book]: tx("Buchzug", "Book"),
  [MoveClassification.Forced]: tx("Erzwungen", "Forced"),
  [MoveClassification.Inaccuracy]: tx("Ungenauigkeit", "Inaccuracy"),
  [MoveClassification.Mistake]: tx("Fehler", "Mistake"),
  [MoveClassification.Miss]: tx("Verpasst", "Miss"),
  [MoveClassification.Blunder]: tx("Patzer", "Blunder"),
};

export const DEFAULT_ENGINE: EngineName = EngineName.Stockfish19;
export const STRONGEST_ENGINE: EngineName = EngineName.Stockfish19;

export const ENGINE_LABELS: Record<
  EngineName,
  { small: string; full: string; sizeMb: number }
> = {
  [EngineName.Stockfish19]: {
    full: "Stockfish 19 (95MB)",
    small: "Stockfish 19",
    sizeMb: 95,
  },
  [EngineName.Stockfish19Lite]: {
    full: "Stockfish 19 Lite (2MB)",
    small: "Stockfish 19 Lite",
    sizeMb: 2,
  },
};

export const PIECE_SETS = ["eigen"] as const satisfies string[];
