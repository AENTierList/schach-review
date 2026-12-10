import { MoveClassification } from "@/types/enums";
import { Color, PieceSymbol, Square } from "chess.js";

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
  /** SAN mit deutschen Figurenbuchstaben */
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
}

export interface ReviewData {
  moves: ReviewMove[];
  startFen: string;
  white: ReviewPlayer;
  black: ReviewPlayer;
  result: string;
  /** Gewinnchance für Weiß je Halbzug, Index 0 = Startstellung */
  winCurve: number[];
}
