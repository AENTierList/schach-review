import { MoveClassification } from "@/types/enums";
import { Color, PieceSymbol, Square } from "chess.js";
import { Motif } from "./motifs";

export interface MoveComment {
  /** z. B. „Lxf7+ ist brillant!!“ */
  title: string;
  /** ein bis drei Sätze */
  text: string;
}

export interface ReviewMove {
  /** Halbzug, ab 1 */
  ply: number;
  moveNumber: number;
  color: Color;
  san: string;
  /** SAN in englischer Notation (N, B, R, Q, K) */
  sanDe: string;
  uci: string;
  from: Square;
  to: Square;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  isCheck: boolean;
  isMate: boolean;
  isCastle: boolean;
  fenBefore: string;
  fenAfter: string;
  classification?: MoveClassification;
  /** Gewinnchance für Weiß in % vor/nach dem Zug */
  winBefore: number;
  winAfter: number;
  /** Bewertung nach dem Zug aus Sicht von Weiß */
  evalAfter: { cp?: number; mate?: number };
  /** z. B. „+1.4“, „-M3“ */
  evalLabel: string;
  /** Bewertung vor dem Zug als Text */
  evalLabelBefore: string;
  /** Bester Zug in der Stellung vor diesem Zug */
  bestUci?: string;
  bestSan?: string;
  bestSanDe?: string;
  /** Beste Fortsetzung ab der Stellung vor dem Zug (UCI) */
  bestLineUci: string[];
  isBestPlayed: boolean;
  opening?: string;
  comment: MoveComment;
  /** Genauigkeit dieses einen Zugs (0–100) */
  moveAccuracy?: number;
  /** Züge, die fast so gut wie der beste sind (UCI, inkl. bestem Zug) */
  goodUcis: string[];
  /** Bei brillanten Zügen: welche Figuren geopfert werden */
  sacrifice?: {
    pieces: { square: Square; type: PieceSymbol }[];
    /** die gezogene Figur selbst steht geopfert da */
    movedPiece: boolean;
  };
  /** Taktische Motive des gespielten Zugs */
  motifs: Motif[];
  /** Motive des besseren Zugs, die verpasst wurden (bei Fehlern) */
  missedMotifs: Motif[];
  /** Motive der besten Antwort des Gegners, die der Zug erlaubt hat */
  allowedMotifs: Motif[];
  /** Bedenkzeit in Sekunden (aus der PGN-Uhr) */
  timeSpent?: number;
  /** Restzeit nach dem Zug in Sekunden */
  clockAfter?: number;
  /** Zusatz zum Kommentar aus der Zeit-Auswertung */
  timeNote?: string;
  timeTag?: "rushed" | "trouble" | "invested" | "slowBook";
}

export interface PlayerTime {
  total: number;
  median: number;
  avg: number;
  longest: { ply: number; seconds: number } | null;
  /** Fehler nach sehr kurzem Nachdenken */
  rushedErrors: number;
  /** Fehler in Zeitnot */
  troubleErrors: number;
  /** Ø Genauigkeit nach Bedenkzeit (schnell / normal / lange) */
  accuracyBySpeed: {
    fast: number | null;
    normal: number | null;
    slow: number | null;
  };
  endClock: number | null;
}

export type ClassificationCounts = Record<MoveClassification, number>;

export interface PhaseAccuracy {
  opening: number | null;
  middlegame: number | null;
  endgame: number | null;
}

export interface ReviewPlayer {
  name: string;
  rating?: number;
  accuracy: number;
  estimatedElo?: number;
  counts: ClassificationCounts;
  phases: PhaseAccuracy;
  time?: PlayerTime;
}

export interface ReviewData {
  moves: ReviewMove[];
  startFen: string;
  white: ReviewPlayer;
  black: ReviewPlayer;
  result: string;
  /** Gewinnchance für Weiß je Halbzug, Index 0 = Startstellung */
  winCurve: number[];
  /** Zeitkontrolle (null ohne Uhrdaten) */
  clock: { base: number; inc: number } | null;
  opening?: string;
  /** Letzter Halbzug, der noch im Eröffnungsbuch war */
  lastBookPly: number;
}
