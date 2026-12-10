import { EngineName, MoveClassification } from "./types/enums";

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
  [MoveClassification.Brilliant]: "Brillant",
  [MoveClassification.Great]: "Großartig",
  [MoveClassification.Best]: "Bester Zug",
  [MoveClassification.Excellent]: "Exzellent",
  [MoveClassification.Good]: "Gut",
  [MoveClassification.Book]: "Buchzug",
  [MoveClassification.Forced]: "Erzwungen",
  [MoveClassification.Inaccuracy]: "Ungenauigkeit",
  [MoveClassification.Mistake]: "Fehler",
  [MoveClassification.Miss]: "Verpasst",
  [MoveClassification.Blunder]: "Patzer",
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

export const PIECE_SETS = [
  "eigen",
  "alpha",
  "anarcandy",
  "caliente",
  "california",
  "cardinal",
  "cburnett",
  "celtic",
  "chess7",
  "chessnut",
  "chicago",
  "companion",
  "cooke",
  "dubrovny",
  "fantasy",
  "firi",
  "fresca",
  "gioco",
  "governor",
  "icpieces",
  "iowa",
  "kiwen-suwi",
  "kosal",
  "leipzig",
  "letter",
  "maestro",
  "merida",
  "monarchy",
  "mpchess",
  "oslo",
  "pirouetti",
  "pixel",
  "reillycraig",
  "rhosgfx",
  "riohacha",
  "shapes",
  "spatial",
  "staunty",
  "symmetric",
  "tatiana",
  "xkcd",
] as const satisfies string[];
