/**
 * Figurensicherheit – Grundlage für „Brillant“ und „Großartig“.
 *
 * Angelehnt an die Logik von WintrChess (GPL-3.0, github.com/WintrCat/wintrchess),
 * einem quelloffenen Nachbau der chess.com-Auswertung: Ein Zug ist ein Opfer, wenn
 * danach eine eigene Figur (kein Bauer, kein König) ungeschützt angegriffen steht,
 * der Gegner sie also mit Gewinn schlagen könnte.
 *
 * Gegenüber dem Original werden gefesselte Angreifer nicht mitgezählt (sie dürfen
 * gar nicht schlagen).
 */
import { Chess, Color, PieceSymbol, Square } from "chess.js";

export const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

export interface BoardPiece {
  square: Square;
  type: PieceSymbol;
  color: Color;
}

const other = (c: Color): Color => (c === "w" ? "b" : "w");

/** Stellung mit anderem Zugrecht (ohne en passant) – null, falls ungültig */
const withTurn = (fen: string, turn: Color): Chess | null => {
  const parts = fen.split(" ");
  parts[1] = turn;
  parts[3] = "-";
  try {
    return new Chess(parts.join(" "));
  } catch {
    try {
      return new Chess(parts.join(" "), { skipValidation: true });
    } catch {
      return null;
    }
  }
};

/**
 * Figuren von `by`, die `square` direkt schlagen könnten. Gefesselte Figuren
 * zählen nicht, wenn sich das über die legalen Züge prüfen lässt.
 */
export const directAttackers = (
  fen: string,
  square: Square,
  by: Color
): BoardPiece[] => {
  const board = new Chess(fen);
  const raw = board.attackers(square, by).map((sq) => {
    const p = board.get(sq)!;
    return { square: sq, type: p.type, color: p.color };
  });
  if (!raw.length) return raw;
  const target = board.get(square);
  // nur wenn dort eine gegnerische Figur steht, sind es echte Schlagzüge
  if (!target || target.color === by) return raw;
  // ist `by` wirklich am Zug, gelten die echten legalen Züge (auch im Schach);
  // sonst wird das Zugrecht nur gedacht getauscht
  const realTurn = board.turn() === by;
  const turnBoard = realTurn ? board : withTurn(fen, by);
  if (!turnBoard) return raw;
  try {
    // gedachtes Zugrecht und Schach → Zugliste wäre verzerrt
    if (!realTurn && turnBoard.inCheck()) return raw;
    const legalFrom = new Set(
      turnBoard
        .moves({ verbose: true })
        .filter((m) => m.to === square)
        .map((m) => m.from)
    );
    return raw.filter((a) => legalFrom.has(a.square));
  } catch {
    return raw;
  }
};

/**
 * Alle Angreifer inklusive Batterien/Röntgen: Nach Wegnahme eines Angreifers
 * können dahinterstehende Langschrittler auf das Feld wirken.
 */
const attackersWithXray = (
  fen: string,
  square: Square,
  by: Color,
  first: BoardPiece[]
): BoardPiece[] => {
  const result = [...first];
  const seen = new Set(first.map((a) => a.square));
  const board = new Chess(fen);
  let frontier = first;
  for (let depth = 0; depth < 4 && frontier.length; depth++) {
    for (const a of frontier) board.remove(a.square);
    const next: BoardPiece[] = [];
    for (const sq of board.attackers(square, by)) {
      if (seen.has(sq)) continue;
      seen.add(sq);
      const p = board.get(sq)!;
      next.push({ square: sq, type: p.type, color: p.color });
    }
    result.push(...next);
    frontier = next;
  }
  return result;
};

/** Verteidiger einer Figur: eigene Figuren, die nach einem Schlagen zurückschlagen könnten */
const defendersOf = (fen: string, square: Square, color: Color) => {
  const board = new Chess(fen);
  const piece = board.get(square);
  if (!piece) return [];
  // Figur kurz in eine gegnerische verwandeln, damit „eigene“ Angriffe zählen
  board.remove(square);
  board.put(
    { type: piece.type === "k" ? "q" : piece.type, color: other(color) },
    square
  );
  const fenX = board.fen();
  const direct = board.attackers(square, color).map((sq) => {
    const p = board.get(sq)!;
    return { square: sq, type: p.type, color: p.color };
  });
  return attackersWithXray(fenX, square, color, direct);
};

/**
 * Steht die Figur auf `square` sicher? (aus Sicht ihres Besitzers, egal wer am Zug ist)
 *
 * @param capturedValue Wert der Figur, die der eigene Zug gerade geschlagen hat –
 *   für den Sonderfall „Turm gegen Springer + Bauer“.
 */
export const isPieceSafe = (
  fen: string,
  square: Square,
  capturedType?: PieceSymbol
): boolean => {
  const board = new Chess(fen);
  const piece = board.get(square);
  if (!piece) return true;
  const value = PIECE_VALUES[piece.type];
  const enemy = other(piece.color);

  const direct = directAttackers(fen, square, enemy);
  if (!direct.length) return true;
  const attackers = attackersWithXray(fen, square, enemy, direct);
  const defenders = defendersOf(fen, square, piece.color);

  // Turm hat einen Springer geschlagen und wird nur von einem Springer bedroht
  if (
    capturedType === "n" &&
    piece.type === "r" &&
    attackers.length === 1 &&
    attackers[0].type === "n" &&
    defenders.length > 0
  )
    return true;

  // billigerer Angreifer → Figur geht verloren
  if (direct.some((a) => PIECE_VALUES[a.type] < value)) return false;
  // mindestens so viele Verteidiger wie Angreifer
  if (attackers.length <= defenders.length) return true;

  const lowestAttacker = Math.min(...direct.map((a) => PIECE_VALUES[a.type]));
  if (
    value < lowestAttacker &&
    defenders.some((d) => PIECE_VALUES[d.type] < lowestAttacker)
  )
    return true;
  if (defenders.some((d) => d.type === "p")) return true;
  return false;
};

/**
 * Ungeschützte eigene Figuren (ohne Bauern und König). Figuren, die nicht mehr
 * wert sind als das gerade Geschlagene, zählen nicht – das wäre ein Tausch.
 */
export const getUnsafePieces = (
  fen: string,
  color: Color,
  captured?: PieceSymbol
): BoardPiece[] => {
  const board = new Chess(fen);
  const capturedValue = captured ? PIECE_VALUES[captured] : 0;
  const result: BoardPiece[] = [];
  for (const row of board.board())
    for (const p of row) {
      if (!p || p.color !== color || p.type === "p" || p.type === "k") continue;
      if (PIECE_VALUES[p.type] <= capturedValue) continue;
      if (!isPieceSafe(fen, p.square, captured))
        result.push({ square: p.square, type: p.type, color: p.color });
    }
  return result;
};

/**
 * „Gegendrohung“: Schlägt der Gegner die Figur, verliert er dabei selbst eine
 * mindestens gleich wertvolle Figur. Dann ist es kein echtes Opfer.
 */
const captureLosesMore = (fen: string, piece: BoardPiece): boolean => {
  const takers = directAttackers(fen, piece.square, other(piece.color));
  if (!takers.length) return false;
  const value = PIECE_VALUES[piece.type];
  return takers.every((t) => {
    const b = withTurn(fen, t.color);
    if (!b) return false;
    try {
      b.move({ from: t.square, to: piece.square, promotion: "q" });
    } catch {
      return true; // Schlagen nicht legal → kein Verlust möglich
    }
    const after = b.fen();
    // eine Figur des Schlagenden steht danach mindestens gleich wertvoll ungeschützt
    for (const row of b.board())
      for (const p of row) {
        if (!p || p.color !== t.color || p.type === "p" || p.type === "k")
          continue;
        if (PIECE_VALUES[p.type] < value) continue;
        if (!isPieceSafe(after, p.square)) return true;
      }
    return false;
  });
};

/** Eingesperrt: steht unsicher und jedes Ausweichfeld ist ebenfalls unsicher */
const isTrapped = (fen: string, piece: BoardPiece): boolean => {
  if (isPieceSafe(fen, piece.square)) return false;
  const b = withTurn(fen, piece.color);
  if (!b) return false;
  let moves;
  try {
    moves = b.moves({ square: piece.square, verbose: true });
  } catch {
    return false;
  }
  return moves.every((m) => {
    // Steht der Gegner im Schach, ist bei gedachtem Zugrecht auch „König schlagen“
    // dabei – die Figur ist dann nicht eingesperrt, sie gibt ja Schach
    if (m.captured === "k") return false;
    const c = new Chess(b.fen());
    try {
      c.move(m.san);
    } catch {
      return true;
    }
    return !isPieceSafe(c.fen(), m.to as Square);
  });
};

export interface SacrificeInfo {
  /** Figuren, die nach dem Zug geopfert dastehen */
  pieces: BoardPiece[];
  /** Die gezogene Figur selbst wird geopfert */
  movedPieceSacrificed: boolean;
}

/**
 * Ist der Zug ein echtes Figurenopfer? Liefert die geopferten Figuren oder null.
 * Kein Opfer: Umwandlungen, Züge die Figuren in Sicherheit bringen, Opfer, bei
 * denen das Schlagen mehr kostet, und Figuren, die ohnehin verloren waren.
 */
export const getSacrifice = (
  fenBefore: string,
  uci: string
): SacrificeInfo | null => {
  // Eine ungewöhnliche Stellung darf nie die ganze Bewertung abbrechen
  try {
    return findSacrifice(fenBefore, uci);
  } catch (error) {
    console.warn("Opfer-Erkennung fehlgeschlagen", fenBefore, uci, error);
    return null;
  }
};

const findSacrifice = (
  fenBefore: string,
  uci: string
): SacrificeInfo | null => {
  const game = new Chess(fenBefore);
  let move;
  try {
    move = game.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4],
    });
  } catch {
    return null;
  }
  if (move.promotion) return null;
  const color = move.color;
  const fenAfter = game.fen();

  const before = getUnsafePieces(fenBefore, color);
  const after = getUnsafePieces(fenAfter, color, move.captured);
  if (!after.length) return null;
  if (!game.inCheck() && after.length < before.length) return null;

  // jede ungeschützte Figur ist durch eine Gegendrohung gedeckt
  if (after.every((p) => captureLosesMore(fenAfter, p))) return null;

  const trappedBefore = before.filter((p) => isTrapped(fenBefore, p));
  const trappedAfter = after.filter((p) => isTrapped(fenAfter, p));
  // die gezogene Figur war ohnehin verloren (Desperado)
  if (trappedBefore.some((p) => p.square === move.from)) return null;
  if (trappedAfter.length === after.length) return null;
  if (trappedAfter.length < trappedBefore.length) return null;

  const pieces = after.filter((p) => !trappedAfter.includes(p));
  return {
    pieces,
    movedPieceSacrificed: pieces.some((p) => p.square === move.to),
  };
};
