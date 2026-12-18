/** Einfache Erkennung taktischer Motive eines Zugs (für Etiketten und Profil). */
import { Chess, Color, PieceSymbol, Square } from "chess.js";
import { PIECE_VALUE, attackedTargets, loadLoose, opposite } from "./chessText";
import { tx } from "@/lib/i18n";

export type Motif =
  | "fork"
  | "pin"
  | "skewer"
  | "discovered"
  | "backrank"
  | "freepiece"
  | "mate";

/** Englische Namen wie die Lichess-Puzzle-Themen */
export const MOTIF_NAME: Record<Motif, string> = {
  fork: tx("Gabel", "Fork"),
  pin: tx("Fesselung", "Pin"),
  skewer: tx("Spieß", "Skewer"),
  discovered: tx("Abzugsschach", "Discovered attack"),
  backrank: tx("Grundreihenmatt", "Back rank mate"),
  freepiece: tx("Freie Figur", "Hanging piece"),
  mate: tx("Matt", "Mate"),
};

/** Mehrzahl für Sätze wie „Du übersiehst oft Gabeln“ */
export const MOTIF_PLURAL: Record<Motif, string> = {
  fork: tx("Gabeln", "forks"),
  pin: tx("Fesselungen", "pins"),
  skewer: tx("Spieße", "skewers"),
  discovered: tx("Abzugsschachs", "discovered attacks"),
  backrank: tx("Grundreihenmatts", "back rank mates"),
  freepiece: tx("freie Figuren", "hanging pieces"),
  mate: tx("Mattangriffe", "mating attacks"),
};

export const MOTIFS: Motif[] = Object.keys(MOTIF_NAME) as Motif[];

const DIRS: Record<"b" | "r", [number, number][]> = {
  b: [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ],
  r: [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ],
};

const sq = (f: number, r: number): Square | null =>
  f < 0 || f > 7 || r < 0 || r > 7
    ? null
    : ((String.fromCharCode(97 + f) + (r + 1)) as Square);

/** Strahlen einer Langschrittfigur: je Richtung die ersten zwei Figuren. */
const rays = (board: Chess, from: Square, type: PieceSymbol) => {
  const dirs =
    type === "q" ? [...DIRS.b, ...DIRS.r] : type === "b" ? DIRS.b : DIRS.r;
  const f0 = from.charCodeAt(0) - 97;
  const r0 = Number(from[1]) - 1;
  return dirs.map(([df, dr]) => {
    const hits: { square: Square; type: PieceSymbol; color: Color }[] = [];
    for (let k = 1; k < 8 && hits.length < 2; k++) {
      const s = sq(f0 + df * k, r0 + dr * k);
      if (!s) break;
      const p = board.get(s);
      if (p) hits.push({ square: s, type: p.type, color: p.color });
    }
    return hits;
  });
};

const value = (t: PieceSymbol) => (t === "k" ? 100 : PIECE_VALUE[t]);

export const detectMotifs = (fen: string, uci: string): Motif[] => {
  let board: Chess;
  let move;
  try {
    board = new Chess(fen);
    move = board.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4] || undefined,
    });
  } catch {
    return [];
  }
  const me = move.color;
  const them = opposite(me);
  const out = new Set<Motif>();

  if (board.isCheckmate()) {
    out.add("mate");
    const kingSq = board
      .board()
      .flat()
      .find((p) => p?.type === "k" && p.color === them)?.square;
    const backRank = them === "w" ? "1" : "8";
    if (
      kingSq?.[1] === backRank &&
      (move.piece === "r" || move.piece === "q") &&
      move.to[1] === backRank
    )
      out.add("backrank");
  }

  // Abzugsschach: Schach, aber nicht von der gezogenen Figur
  if (board.inCheck()) {
    const kingSq = board
      .board()
      .flat()
      .find((p) => p?.type === "k" && p.color === them)?.square;
    if (kingSq) {
      const checkers = board.attackers(kingSq, me);
      if (checkers.some((s) => s !== move.to)) out.add("discovered");
    }
  }

  // Freie Figur: ungedeckte Figur (mind. Leichtfigur) geschlagen
  if (move.captured && move.captured !== "p") {
    const before = loadLoose(fen);
    const defenders = before.attackers(move.to, them);
    if (!defenders.length || value(move.captured) > value(move.piece) + 1)
      out.add("freepiece");
  }

  // Gabel: die gezogene Figur greift ≥ 2 lohnende Ziele an (König zählt mit)
  if (!board.isCheckmate()) {
    const targets = attackedTargets(board.fen(), move.to, me).filter(
      (t) =>
        t.piece !== "p" && (!t.defended || value(t.piece) > value(move.piece))
    );
    const givesCheckByPiece =
      board.inCheck() &&
      board.attackers(kingSquare(board, them), me).includes(move.to);
    if (targets.length + (givesCheckByPiece ? 1 : 0) >= 2) out.add("fork");
  }

  // Fesselung / Spieß durch die gezogene Langschrittfigur
  if (move.piece === "b" || move.piece === "r" || move.piece === "q") {
    for (const hits of rays(board, move.to, move.piece)) {
      if (hits.length < 2 || hits[0].color !== them || hits[1].color !== them)
        continue;
      const [front, back] = hits;
      if (front.type === "p" || front.type === "k") {
        if (front.type === "k" && back.type !== "p" && value(back.type) >= 3)
          out.add("skewer");
        continue;
      }
      if (back.type === "k" || value(back.type) > value(front.type))
        out.add("pin");
      else if (front.type === "q" && back.type !== "p" && value(back.type) >= 3)
        out.add("skewer");
    }
  }

  return [...out];
};

const kingSquare = (board: Chess, color: Color): Square =>
  board
    .board()
    .flat()
    .find((p) => p?.type === "k" && p.color === color)!.square;
