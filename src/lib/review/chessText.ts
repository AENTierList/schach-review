/** Sprach- und Brett-Hilfen für die Zugkommentare (Deutsch/Englisch). */
import { Chess, Color, PieceSymbol, Square } from "chess.js";
import { tx } from "@/lib/i18n";

export const PIECE_VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

/** Nominativ mit Artikel: „der Springer“ */
export const PIECE_NOM: Record<PieceSymbol, string> = {
  p: tx("der Bauer", "the pawn"),
  n: tx("der Springer", "the knight"),
  b: tx("der Läufer", "the bishop"),
  r: tx("der Turm", "the rook"),
  q: tx("die Dame", "the queen"),
  k: tx("der König", "the king"),
};

/** Akkusativ mit Artikel: „den Springer“ */
export const PIECE_ACC: Record<PieceSymbol, string> = {
  p: tx("den Bauern", "the pawn"),
  n: tx("den Springer", "the knight"),
  b: tx("den Läufer", "the bishop"),
  r: tx("den Turm", "the rook"),
  q: tx("die Dame", "the queen"),
  k: tx("den König", "the king"),
};

/** Ohne Artikel, für Aufzählungen: „Springer“ (englisch klein, steht mitten im Satz) */
export const PIECE_NAME: Record<PieceSymbol, string> = {
  p: tx("Bauer", "pawn"),
  n: tx("Springer", "knight"),
  b: tx("Läufer", "bishop"),
  r: tx("Turm", "rook"),
  q: tx("Dame", "queen"),
  k: tx("König", "king"),
};

export const COLOR_NAME: Record<Color, string> = {
  w: tx("Weiß", "White"),
  b: tx("Schwarz", "Black"),
};

/**
 * SAN in englischer Notation anzeigen (N, B, R, Q, K). Ältere gespeicherte Züge
 * mit deutschen Buchstaben (S, L, T, D) werden dabei zurückübersetzt – Linien
 * sind immer Kleinbuchstaben, daher eindeutig.
 */
export const toDisplaySan = (san: string): string =>
  san.replace(/[SLTD]/g, (c) => ({ S: "N", L: "B", T: "R", D: "Q" })[c]!);

export const opposite = (c: Color): Color => (c === "w" ? "b" : "w");

/** Stellung laden, ohne die Gültigkeitsprüfung (für „wer wäre am Zug“-Tricks). */
export const loadLoose = (fen: string): Chess =>
  new Chess(fen, { skipValidation: true });

/** Dieselbe Stellung, aber `color` am Zug (ohne en passant). */
export const withTurn = (fen: string, color: Color): Chess => {
  const parts = fen.split(" ");
  parts[1] = color;
  parts[3] = "-";
  return loadLoose(parts.join(" "));
};

export interface AttackTarget {
  square: Square;
  piece: PieceSymbol;
  defended: boolean;
}

/** Was greift die Figur auf `square` (Farbe `color`) in dieser Stellung an? */
export const attackedTargets = (
  fen: string,
  square: Square,
  color: Color
): AttackTarget[] => {
  const board = withTurn(fen, color);
  const piece = board.get(square);
  if (!piece || piece.color !== color) return [];
  const targets: AttackTarget[] = [];
  const seen = new Set<string>();
  // Pseudo-legale Schlagzüge der Figur; den König behandeln wir über „Schach“ separat
  for (const m of board.moves({ square, verbose: true })) {
    if (!m.captured || seen.has(m.to)) continue;
    seen.add(m.to);
    const defenders = board
      .attackers(m.to, opposite(color))
      .filter((s) => s !== m.to);
    targets.push({
      square: m.to,
      piece: m.captured,
      defended: defenders.length > 0,
    });
  }
  return targets;
};

/** Hängt die Figur auf `square` (gehört `color`)? Angegriffen und nicht oder zu teuer gedeckt. */
export const isHanging = (
  fen: string,
  square: Square,
  color: Color
): boolean => {
  const board = loadLoose(fen);
  const piece = board.get(square);
  if (!piece || piece.color !== color || piece.type === "k") return false;
  const attackers = board.attackers(square, opposite(color));
  if (!attackers.length) return false;
  const defenders = board.attackers(square, color);
  if (!defenders.length) return true;
  const cheapestAttacker = Math.min(
    ...attackers.map((s) => PIECE_VALUE[board.get(s)!.type])
  );
  return cheapestAttacker < PIECE_VALUE[piece.type];
};

/** Material ohne Könige und Bauern (beide Seiten) – fürs Erkennen des Endspiels. */
export const nonPawnMaterial = (fen: string): number =>
  loadLoose(fen)
    .board()
    .flat()
    .reduce(
      (sum, sq) =>
        sq && sq.type !== "p" && sq.type !== "k"
          ? sum + PIECE_VALUE[sq.type]
          : sum,
      0
    );

/** UCI-Zug in einer Stellung ausführen; null, wenn ungültig. */
export const playUci = (fen: string, uci: string) => {
  try {
    const board = new Chess(fen);
    return board.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4] || undefined,
    });
  } catch {
    return null;
  }
};

/** Mehrere UCI-Züge ab einer Stellung als (deutsche) SAN-Liste. */
export const uciLineToSan = (
  fen: string,
  uciMoves: string[],
  max = 6
): string[] => {
  const board = new Chess(fen);
  const out: string[] = [];
  for (const uci of uciMoves.slice(0, max)) {
    try {
      const m = board.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci[4] || undefined,
      });
      out.push(m.san);
    } catch {
      break;
    }
  }
  return out;
};

/** Deterministische Auswahl, damit derselbe Zug immer denselben Satz bekommt. */
export const pick = <T>(seed: number, options: T[]): T =>
  options[Math.abs(Math.imul(seed + 1, 2654435761)) % options.length];
