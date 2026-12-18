/**
 * Erkennung taktischer Motive in einer Zugfolge.
 *
 * Port von lichess-puzzler/tagger (cook.py, util.py) – AGPL-3.0,
 * https://github.com/ornicar/lichess-puzzler. Damit sortiert Lichess seine
 * Puzzles nach Themen. Die Regeln sind möglichst wörtlich übernommen; jede
 * Funktion liefert zusätzlich, an welchem Zug das Motiv auftritt.
 *
 * Eine „Puzzle“-Zugfolge beginnt mit dem Zug des Gegners (mainline[0]), danach
 * folgt abwechselnd die Lösung (pov) und die Antwort des Gegners.
 */
import { Color, PieceSymbol } from "chess.js";
import {
  between,
  collinear as squaresCollinear,
  distance,
  fileOf,
  KING_VALUES,
  Mv,
  other,
  Piece,
  Pos,
  RAY_TYPES,
  rankOf,
  sqIndex,
  VALUES,
} from "./board";

export type TagKind =
  | "mate"
  | "mateIn1"
  | "mateIn2"
  | "mateIn3"
  | "mateIn4"
  | "mateIn5"
  | "smotheredMate"
  | "backRankMate"
  | "anastasiaMate"
  | "hookMate"
  | "arabianMate"
  | "bodenMate"
  | "doubleBishopMate"
  | "dovetailMate"
  | "attraction"
  | "deflection"
  | "advancedPawn"
  | "doubleCheck"
  | "quietMove"
  | "defensiveMove"
  | "sacrifice"
  | "xRayAttack"
  | "fork"
  | "hangingPiece"
  | "trappedPiece"
  | "discoveredAttack"
  | "discoveredCheck"
  | "exposedKing"
  | "skewer"
  | "collinearMove"
  | "interference"
  | "intermezzo"
  | "pin"
  | "attackingF2F7"
  | "clearance"
  | "enPassant"
  | "castling"
  | "promotion"
  | "underPromotion"
  | "capturingDefender"
  /** kein bekanntes Motiv, aber die Variante gewinnt Material (nur explain.ts) */
  | "material";

export interface Tag {
  kind: TagKind;
  /** Index in der Zugfolge, an dem das Motiv auftritt */
  at: number;
  /** Beteiligte Felder (z. B. Gabel-Ziele, gefesselte Figur) */
  squares?: number[];
}

export class Puzzle {
  readonly boards: Pos[];
  readonly moves: Mv[];
  readonly pov: Color;

  constructor(fen: string, uciLine: string[]) {
    this.boards = [new Pos(fen)];
    this.moves = [];
    for (const uci of uciLine) {
      const m: Mv = {
        from: sqIndex(uci.slice(0, 2)),
        to: sqIndex(uci.slice(2, 4)),
        promotion: (uci[4] as PieceSymbol) || undefined,
      };
      const next = this.boards[this.boards.length - 1].push(m);
      if (!next) break;
      this.moves.push(m);
      this.boards.push(next);
    }
    this.pov = other(this.boards[0].turn);
  }

  get length() {
    return this.moves.length;
  }
  /** Stellung nach Zug j (j = -1: Ausgangsstellung) */
  b(j: number): Pos {
    return this.boards[j + 1];
  }
  mv(j: number): Mv {
    return this.moves[j];
  }
  /** Züge der Lösung: 1, 3, 5 … */
  get povIdx(): number[] {
    const out: number[] = [];
    for (let j = 1; j < this.length; j += 2) out.push(j);
    return out;
  }
  get oppIdx(): number[] {
    const out: number[] = [];
    for (let j = 0; j < this.length; j += 2) out.push(j);
    return out;
  }
  end(): Pos {
    return this.b(this.length - 1);
  }
}

// --- util.py ---------------------------------------------------------------

const movedType = (p: Puzzle, j: number): PieceSymbol =>
  p.b(j).pieceAt(p.mv(j).to)!.type;

const isAdvancedPawnMove = (p: Puzzle, j: number) => {
  if (p.mv(j).promotion) return true;
  if (movedType(p, j) !== "p") return false;
  const r = rankOf(p.mv(j).to);
  return p.b(j).turn === "w" ? r < 3 : r > 4;
};

const isVeryAdvancedPawnMove = (p: Puzzle, j: number) => {
  if (!isAdvancedPawnMove(p, j)) return false;
  const r = rankOf(p.mv(j).to);
  return p.b(j).turn === "w" ? r < 2 : r > 5;
};

const isKingMove = (p: Puzzle, j: number) => movedType(p, j) === "k";
const isCastling = (p: Puzzle, j: number) =>
  isKingMove(p, j) && distance(p.mv(j).from, p.mv(j).to) > 1;
const isCapture = (p: Puzzle, j: number) => p.b(j - 1).isCapture(p.mv(j));

const materialCount = (b: Pos, side: Color) =>
  b
    .pieceMap()
    .reduce((s, [, pc]) => s + (pc.color === side ? VALUES[pc.type] : 0), 0);
export const materialDiff = (b: Pos, side: Color) =>
  materialCount(b, side) - materialCount(b, other(side));

const attackedOpponentSquares = (
  b: Pos,
  from: number,
  pov: Color
): [Piece, number][] => {
  const out: [Piece, number][] = [];
  for (const s of b.attacks(from)) {
    const pc = b.pieceAt(s);
    if (pc && pc.color !== pov) out.push([pc, s]);
  }
  return out;
};

const isDefended = (b: Pos, piece: Piece, s: number) => {
  if (b.attackers(piece.color, s).length) return true;
  for (const a of b.attackers(other(piece.color), s)) {
    const ap = b.pieceAt(a)!;
    if (RAY_TYPES.includes(ap.type)) {
      if (b.without(a).attackers(piece.color, s).length) return true;
    }
  }
  return false;
};
const isHanging = (b: Pos, piece: Piece, s: number) => !isDefended(b, piece, s);

const canBeTakenByLowerPiece = (b: Pos, piece: Piece, s: number) =>
  b.attackers(other(piece.color), s).some((a) => {
    const t = b.pieceAt(a)!.type;
    return t !== "k" && VALUES[t] < VALUES[piece.type];
  });

const isInBadSpot = (b: Pos, s: number) => {
  const piece = b.pieceAt(s);
  if (!piece) return false;
  return (
    b.attackers(other(piece.color), s).length > 0 &&
    (isHanging(b, piece, s) || canBeTakenByLowerPiece(b, piece, s))
  );
};

const isTrapped = (b: Pos, s: number) => {
  if (b.isCheck() || b.isPinned(b.turn, s)) return false;
  const piece = b.pieceAt(s);
  if (!piece || piece.type === "p" || piece.type === "k") return false;
  if (!isInBadSpot(b, s)) return false;
  for (const esc of b.legalMoves()) {
    if (esc.from !== s) continue;
    const capturing = b.pieceAt(esc.to);
    if (capturing && VALUES[capturing.type] >= VALUES[piece.type]) return false;
    const after = b.push(esc);
    if (after && !isInBadSpot(after, esc.to)) return false;
  }
  return true;
};

const attackerPieces = (b: Pos, color: Color, s: number) =>
  b.attackers(color, s).map((a) => b.pieceAt(a)!);

// --- cook.py ---------------------------------------------------------------

const mateIn = (p: Puzzle): TagKind | null => {
  if (!p.end().isCheckmate()) return null;
  const n = Math.floor(p.length / 2);
  return n <= 1
    ? "mateIn1"
    : n === 2
      ? "mateIn2"
      : n === 3
        ? "mateIn3"
        : n === 4
          ? "mateIn4"
          : "mateIn5";
};

const advancedPawn = (p: Puzzle) =>
  p.povIdx.find((j) => isVeryAdvancedPawnMove(p, j)) ?? null;

const doubleCheck = (p: Puzzle) =>
  p.povIdx.find((j) => p.b(j).checkers().length > 1) ?? null;

const sacrifice = (p: Puzzle) => {
  const initial = materialDiff(p.b(0), p.pov);
  for (const j of p.povIdx.slice(1)) {
    if (materialDiff(p.b(j), p.pov) - initial <= -2) {
      const promo = p.oppIdx.slice(1).some((k) => p.mv(k).promotion);
      return promo ? null : 1;
    }
  }
  return null;
};

const xRay = (p: Puzzle) => {
  for (const j of p.povIdx.slice(1)) {
    if (!isCapture(p, j)) continue;
    const op = j - 1;
    if (p.mv(op).to !== p.mv(j).to || movedType(p, op) === "k") continue;
    const pl = j - 2;
    if (p.mv(pl).to !== p.mv(op).to) continue;
    if (between(p.mv(j).from, p.mv(j).to).includes(p.mv(op).from)) return j;
  }
  return null;
};

const fork = (p: Puzzle): Tag | null => {
  for (const j of p.povIdx.slice(0, -1)) {
    const b = p.b(j);
    if (isInBadSpot(b, p.mv(j).to)) continue;
    const targets: number[] = [];
    const moved = movedType(p, j);
    for (const [pc, s] of attackedOpponentSquares(b, p.mv(j).to, p.pov)) {
      if (pc.type === "p") continue;
      if (
        KING_VALUES[pc.type] > KING_VALUES[moved] ||
        (isHanging(b, pc, s) &&
          !b.attackers(other(p.pov), p.mv(j).to).includes(s))
      )
        targets.push(s);
    }
    if (targets.length > 1) return { kind: "fork", at: j, squares: targets };
  }
  return null;
};

const hangingPiece = (p: Puzzle): Tag | null => {
  if (p.length < 2) return null;
  const to = p.mv(1).to;
  const b0 = p.b(0);
  const captured = b0.pieceAt(to);
  if (b0.isCheck() && (!captured || captured.type === "p")) return null;
  if (captured && captured.type !== "p" && isHanging(b0, captured, to)) {
    const opMove = p.mv(0);
    const opCapture = p.b(-1).pieceAt(opMove.to);
    if (
      opCapture &&
      VALUES[opCapture.type] >= VALUES[captured.type] &&
      opMove.to === to
    )
      return null;
    if (
      p.length < 4 ||
      materialDiff(p.b(3), p.pov) >= materialDiff(p.b(1), p.pov)
    )
      return { kind: "hangingPiece", at: 1, squares: [to] };
  }
  return null;
};

const trappedPiece = (p: Puzzle): Tag | null => {
  for (const j of p.povIdx.slice(1)) {
    let s = p.mv(j).to;
    const captured = p.b(j - 1).pieceAt(s);
    if (captured && captured.type !== "p") {
      if (p.mv(j - 1).to === s) s = p.mv(j - 1).from;
      if (isTrapped(p.b(j - 2), s))
        return { kind: "trappedPiece", at: j, squares: [s] };
    }
  }
  return null;
};

const discoveredCheck = (p: Puzzle) => {
  for (const j of p.povIdx) {
    const checkers = p.b(j).checkers();
    if (checkers.length && !checkers.includes(p.mv(j).to)) return j;
  }
  return null;
};

const discoveredAttack = (p: Puzzle) => {
  for (const j of p.povIdx.slice(1)) {
    if (!isCapture(p, j)) continue;
    const btw = between(p.mv(j).from, p.mv(j).to);
    if (p.mv(j - 1).to === p.mv(j).to) return null;
    const prev = j - 2;
    if (
      btw.includes(p.mv(prev).from) &&
      p.mv(j).to !== p.mv(prev).to &&
      p.mv(j).from !== p.mv(prev).to &&
      !isCastling(p, prev)
    )
      return prev;
  }
  return null;
};

const quietMove = (p: Puzzle) => {
  for (let j = 0; j < p.length; j++) {
    if (
      p.b(j).turn !== p.pov &&
      j < p.length - 1 &&
      !p.b(j).isCheck() &&
      !p.b(j - 1).isCheck() &&
      !isCapture(p, j) &&
      !attackedOpponentSquares(p.b(j), p.mv(j).to, p.pov).length &&
      !isAdvancedPawnMove(p, j) &&
      movedType(p, j) !== "k"
    )
      return j;
  }
  return null;
};

const defensiveMove = (p: Puzzle) => {
  if (p.length < 2) return null;
  if (p.b(p.length - 2).legalMoves().length < 3) return null;
  const j = p.length - 1;
  if (p.b(j).isCheck() || isCapture(p, j)) return null;
  if (attackedOpponentSquares(p.b(j), p.mv(j).to, p.pov).length) return null;
  return isAdvancedPawnMove(p, j) ? null : j;
};

const checkEscape = (p: Puzzle) => {
  for (const j of p.povIdx) {
    if (p.b(j).isCheck() || isCapture(p, j)) return null;
    if (p.b(j - 1).legalMoves().length < 3) return null;
    if (p.b(j - 1).isCheck()) return j;
  }
  return null;
};

const attraction = (p: Puzzle): Tag | null => {
  for (let j = 1; j < p.length; j++) {
    if (p.b(j).turn === p.pov) continue;
    const firstTo = p.mv(j).to;
    const reply = j + 1;
    if (reply < p.length && p.mv(reply).to === firstTo) {
      const attracted = movedType(p, reply);
      if (attracted === "k" || attracted === "q" || attracted === "r") {
        const next = reply + 1;
        if (next < p.length) {
          const attackers = p.b(next).attackers(p.pov, firstTo);
          if (attackers.includes(p.mv(next).to)) {
            if (attracted === "k")
              return { kind: "attraction", at: j, squares: [firstTo] };
            const n3 = next + 2;
            if (n3 < p.length && p.mv(n3).to === firstTo)
              return { kind: "attraction", at: j, squares: [firstTo] };
          }
        }
      }
    }
  }
  return null;
};

const deflection = (p: Puzzle) => {
  for (const j of p.povIdx.slice(1)) {
    const capturedPiece = p.b(j - 1).pieceAt(p.mv(j).to);
    if (!capturedPiece && !p.mv(j).promotion) continue;
    const capturing = movedType(p, j);
    if (
      capturedPiece &&
      KING_VALUES[capturedPiece.type] > KING_VALUES[capturing]
    )
      continue;
    const s = p.mv(j).to;
    const prevOp = p.mv(j - 1);
    const g = j - 2;
    const prevPl = p.mv(g);
    const prevPlCapture = p.b(g - 1).pieceAt(prevPl.to);
    // cook.py vergleicht hier einen Wert mit dem Figurentyp (Zahl 1–6)
    const pyType = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 }[movedType(p, g)];
    if (
      (!prevPlCapture || VALUES[prevPlCapture.type] < pyType) &&
      s !== prevOp.to &&
      s !== prevPl.to &&
      (prevOp.to === prevPl.to || p.b(g).isCheck()) &&
      (p.b(g).attacks(prevOp.from).includes(s) ||
        (!!p.mv(j).promotion &&
          fileOf(p.mv(j).to) === fileOf(prevOp.from) &&
          p.b(g).attacks(prevOp.from).includes(p.mv(j).from))) &&
      !p
        .b(j - 1)
        .attacks(prevOp.to)
        .includes(s)
    )
      return g;
  }
  return null;
};

const exposedKing = (p: Puzzle) => {
  const board = p.b(0);
  const enemy = other(p.pov);
  const king = board.king(enemy);
  if (king === null) return null;
  const rel = p.pov === "w" ? rankOf(king) : 7 - rankOf(king);
  if (rel < 5) return null;
  const dr = p.pov === "w" ? -1 : 1;
  const f = fileOf(king);
  const r = rankOf(king);
  const sqs = [[f, r + dr]];
  if (f > 0) sqs.push([f - 1, r], [f - 1, r + dr]);
  if (f < 7) sqs.push([f + 1, r], [f + 1, r + dr]);
  for (const [sf, sr] of sqs) {
    if (sr < 0 || sr > 7) continue;
    const pc = board.pieceAt(sf + sr * 8);
    if (pc && pc.type === "p" && pc.color === enemy) return null;
  }
  for (const j of p.povIdx.slice(1, -1)) if (p.b(j).isCheck()) return j;
  return null;
};

const skewer = (p: Puzzle) => {
  for (const j of p.povIdx.slice(1)) {
    const capture = p.b(j - 1).pieceAt(p.mv(j).to);
    if (
      capture &&
      RAY_TYPES.includes(movedType(p, j)) &&
      !p.b(j).isCheckmate()
    ) {
      const btw = between(p.mv(j).from, p.mv(j).to);
      const op = p.mv(j - 1);
      if (op.to === p.mv(j).to || !btw.includes(op.from)) continue;
      if (
        KING_VALUES[movedType(p, j - 1)] > KING_VALUES[capture.type] &&
        isInBadSpot(p.b(j - 1), p.mv(j).to)
      )
        return j - 2;
    }
  }
  return null;
};

const selfInterference = (p: Puzzle) => {
  for (const j of p.povIdx.slice(1)) {
    const prev = p.b(j - 1);
    const s = p.mv(j).to;
    const capture = prev.pieceAt(s);
    if (capture && isHanging(prev, capture, s)) {
      const init = p.b(j - 2);
      const defenders = init.attackers(capture.color, s);
      const defender = defenders.length ? defenders[0] : null;
      const dp = defender !== null ? init.pieceAt(defender) : null;
      if (defender !== null && dp && RAY_TYPES.includes(dp.type)) {
        if (between(s, defender).includes(p.mv(j - 1).to)) return j - 1;
      }
    }
  }
  return null;
};

const interference = (p: Puzzle) => {
  for (const j of p.povIdx.slice(1)) {
    const prev = p.b(j - 1);
    const s = p.mv(j).to;
    const capture = prev.pieceAt(s);
    if (capture && s !== p.mv(j - 1).to && isHanging(prev, capture, s)) {
      if (j - 3 < -1) continue;
      const init = p.b(j - 3);
      const defenders = init.attackers(capture.color, s);
      const defender = defenders.length ? defenders[0] : null;
      const dp = defender !== null ? init.pieceAt(defender) : null;
      if (defender !== null && dp && RAY_TYPES.includes(dp.type)) {
        if (between(s, defender).includes(p.mv(j - 2).to)) return j - 2;
      }
    }
  }
  return null;
};

const intermezzo = (p: Puzzle) => {
  for (const j of p.povIdx.slice(1)) {
    if (!isCapture(p, j)) continue;
    const captureMove = p.mv(j);
    const s = captureMove.to;
    const op = j - 1;
    const prevPov = j - 2;
    if (!p.b(prevPov).attackers(other(p.pov), s).includes(p.mv(op).from)) {
      if (p.mv(prevPov).to !== s) {
        const prevOp = prevPov - 1;
        return p.mv(prevOp).to === s &&
          isCapture(p, prevOp) &&
          p.b(prevOp).isLegal(captureMove)
          ? prevPov
          : null;
      }
    }
  }
  return null;
};

const pinPreventsAttack = (p: Puzzle): Tag | null => {
  for (const j of p.povIdx) {
    const b = p.b(j);
    for (const [s, pc] of b.pieceMap()) {
      if (pc.color === p.pov) continue;
      const dir = b.pin(pc.color, s);
      if (!dir) continue;
      for (const a of b.attacks(s)) {
        const attacked = b.pieceAt(a);
        if (
          attacked &&
          attacked.color === p.pov &&
          !dir.has(a) &&
          (VALUES[attacked.type] > VALUES[pc.type] || isHanging(b, attacked, a))
        )
          return { kind: "pin", at: j, squares: [s] };
      }
    }
  }
  return null;
};

const pinPreventsEscape = (p: Puzzle): Tag | null => {
  for (const j of p.povIdx) {
    const b = p.b(j);
    for (const [s, pc] of b.pieceMap()) {
      if (pc.color === p.pov) continue;
      const dir = b.pin(pc.color, s);
      if (!dir) continue;
      for (const a of b.attackers(p.pov, s)) {
        if (!dir.has(a)) continue;
        const attacker = b.pieceAt(a)!;
        if (VALUES[pc.type] > VALUES[attacker.type])
          return { kind: "pin", at: j, squares: [s] };
        if (
          isHanging(b, pc, s) &&
          !b.attackers(other(p.pov), a).includes(s) &&
          b.pseudoTargets(s).some((t) => !dir.has(t))
        )
          return { kind: "pin", at: j, squares: [s] };
      }
    }
  }
  return null;
};

const attackingF2F7 = (p: Puzzle) => {
  const F2 = sqIndex("f2");
  const F7 = sqIndex("f7");
  for (const j of p.povIdx) {
    const s = p.mv(j).to;
    if (p.b(j - 1).pieceAt(s) && (s === F2 || s === F7)) {
      const king = p.b(j).pieceAt(s === F7 ? sqIndex("e8") : sqIndex("e1"));
      return king && king.type === "k" && king.color !== p.pov ? j : null;
    }
  }
  return null;
};

const clearance = (p: Puzzle) => {
  for (const j of p.povIdx.slice(1)) {
    const b = p.b(j);
    if (p.b(j - 1).pieceAt(p.mv(j).to)) continue;
    const pc = b.pieceAt(p.mv(j).to);
    if (!pc || !RAY_TYPES.includes(pc.type)) continue;
    const prev = j - 2;
    const pm = p.mv(prev);
    if (
      !pm.promotion &&
      pm.to !== p.mv(j).from &&
      pm.to !== p.mv(j).to &&
      !p.b(j - 1).isCheck() &&
      (!b.isCheck() || movedType(p, j - 1) !== "k")
    ) {
      if (
        pm.from === p.mv(j).to ||
        between(p.mv(j).from, p.mv(j).to).includes(pm.from)
      ) {
        if (
          (prev - 1 >= -1 && !p.b(prev - 1).pieceAt(pm.to)) ||
          isInBadSpot(p.b(prev), pm.to)
        )
          return prev;
      }
    }
  }
  return null;
};

const enPassant = (p: Puzzle) =>
  p.povIdx.find(
    (j) =>
      movedType(p, j) === "p" &&
      fileOf(p.mv(j).from) !== fileOf(p.mv(j).to) &&
      !p.b(j - 1).pieceAt(p.mv(j).to)
  ) ?? null;

const collinearMove = (p: Puzzle) => {
  for (const j of p.povIdx) {
    if (!RAY_TYPES.includes(movedType(p, j))) continue;
    const prev = p.b(j - 1);
    if (isCapture(p, j)) continue;
    const { from, to } = p.mv(j);
    for (const s of prev.attacks(from)) {
      const pc = prev.pieceAt(s);
      if (!pc || pc.color === p.pov || !RAY_TYPES.includes(pc.type)) continue;
      if (!squaresCollinear(from, s, to)) continue;
      const ortho = rankOf(from) === rankOf(s) || fileOf(from) === fileOf(s);
      if (ortho && pc.type === "b") continue;
      if (!ortho && pc.type === "r") continue;
      if (prev.isLegal({ from, to: s })) return j;
    }
  }
  return null;
};

const castling = (p: Puzzle) => p.povIdx.find((j) => isCastling(p, j)) ?? null;
const promotion = (p: Puzzle) =>
  p.povIdx.find((j) => !!p.mv(j).promotion) ?? null;
const underPromotion = (p: Puzzle) => {
  for (const j of p.povIdx) {
    if (p.b(j).isCheckmate()) return p.mv(j).promotion === "n" ? j : null;
    if (p.mv(j).promotion && p.mv(j).promotion !== "q") return j;
  }
  return null;
};

const capturingDefender = (p: Puzzle) => {
  for (const j of p.povIdx.slice(1)) {
    const b = p.b(j);
    const capture = p.b(j - 1).pieceAt(p.mv(j).to);
    if (
      b.isCheckmate() ||
      (capture &&
        movedType(p, j) !== "k" &&
        VALUES[capture.type] <= VALUES[movedType(p, j)] &&
        isHanging(p.b(j - 1), capture, p.mv(j).to) &&
        p.mv(j - 1).to !== p.mv(j).to)
    ) {
      const prev = j - 2;
      if (!p.b(prev).isCheck() && p.mv(prev).to !== p.mv(j).from) {
        const init = p.b(prev - 1);
        const ds = p.mv(prev).to;
        const defender = init.pieceAt(ds);
        if (
          defender &&
          init.attackers(defender.color, p.mv(j).to).includes(ds) &&
          !init.isCheck()
        )
          return j;
      }
    }
  }
  return null;
};

// --- Mattbilder ------------------------------------------------------------

const backRankMate = (p: Puzzle) => {
  const b = p.end();
  const king = b.king(other(p.pov));
  if (king === null) return false;
  const back = p.pov === "w" ? 7 : 0;
  if (!b.isCheckmate() || rankOf(king) !== back) return false;
  const dr = p.pov === "w" ? -1 : 1;
  const f = fileOf(king);
  const sqs = [king + 8 * dr];
  if (f < 7) sqs.push(king + 8 * dr + 1);
  if (f > 0) sqs.push(king + 8 * dr - 1);
  for (const s of sqs) {
    const pc = b.pieceAt(s);
    if (!pc || pc.color === p.pov || b.attackers(p.pov, s).length) return false;
  }
  return b.checkers().some((c) => rankOf(c) === back);
};

const anastasiaMate = (p: Puzzle) => {
  const b = p.end();
  const king = b.king(other(p.pov));
  const j = p.length - 1;
  if (king === null) return false;
  const kf = fileOf(king);
  if (!(kf === 0 || kf === 7) || rankOf(king) === 0 || rankOf(king) === 7)
    return false;
  if (fileOf(p.mv(j).to) !== kf || !["q", "r"].includes(movedType(p, j)))
    return false;
  const r = rankOf(king);
  const blocker = b.pieceAt((kf === 0 ? 1 : 6) + r * 8);
  if (!blocker || blocker.color === p.pov) return false;
  const knight = b.pieceAt((kf === 0 ? 3 : 4) + r * 8);
  return !!knight && knight.color === p.pov && knight.type === "n";
};

const hookMate = (p: Puzzle) => {
  const b = p.end();
  const king = b.king(other(p.pov));
  const j = p.length - 1;
  if (king === null) return false;
  if (movedType(p, j) !== "r" || distance(p.mv(j).to, king) !== 1) return false;
  for (const ns of b.attackers(p.pov, p.mv(j).to)) {
    const d = b.pieceAt(ns);
    if (d && d.type === "n" && distance(ns, king) === 1) {
      for (const ps of b.attackers(p.pov, ns)) {
        const pawn = b.pieceAt(ps);
        if (pawn && pawn.type === "p") return true;
      }
    }
  }
  return false;
};

const arabianMate = (p: Puzzle) => {
  const b = p.end();
  const king = b.king(other(p.pov));
  const j = p.length - 1;
  if (king === null) return false;
  if (
    ![0, 7].includes(fileOf(king)) ||
    ![0, 7].includes(rankOf(king)) ||
    movedType(p, j) !== "r" ||
    distance(p.mv(j).to, king) !== 1
  )
    return false;
  return b.attackers(p.pov, p.mv(j).to).some((ks) => {
    const n = b.pieceAt(ks);
    return (
      n &&
      n.type === "n" &&
      Math.abs(rankOf(ks) - rankOf(king)) === 2 &&
      Math.abs(fileOf(ks) - fileOf(king)) === 2
    );
  });
};

const bodenOrDoubleBishopMate = (p: Puzzle): TagKind | null => {
  const b = p.end();
  const king = b.king(other(p.pov));
  if (king === null) return null;
  const bishops = b.pieces("b", p.pov);
  if (bishops.length < 2) return null;
  for (let s = 0; s < 64; s++) {
    if (distance(s, king) >= 2) continue;
    if (!attackerPieces(b, p.pov, s).every((pc) => pc.type === "b"))
      return null;
  }
  return fileOf(bishops[0]) < fileOf(king) === fileOf(bishops[1]) > fileOf(king)
    ? "bodenMate"
    : "doubleBishopMate";
};

const dovetailMate = (p: Puzzle) => {
  const b = p.end();
  const king = b.king(other(p.pov));
  const j = p.length - 1;
  if (king === null) return false;
  if ([0, 7].includes(fileOf(king)) || [0, 7].includes(rankOf(king)))
    return false;
  const q = p.mv(j).to;
  if (
    movedType(p, j) !== "q" ||
    fileOf(q) === fileOf(king) ||
    rankOf(q) === rankOf(king) ||
    distance(q, king) > 1
  )
    return false;
  for (let s = 0; s < 64; s++) {
    if (distance(s, king) !== 1 || s === q) continue;
    const attackers = b.attackers(p.pov, s);
    if (attackers.length === 1 && attackers[0] === q) {
      if (b.pieceAt(s)) return false;
    } else if (attackers.length) return false;
  }
  return true;
};

const smotheredMate = (p: Puzzle) => {
  const b = p.end();
  const king = b.king(other(p.pov));
  if (king === null) return false;
  for (const c of b.checkers()) {
    if (b.pieceAt(c)!.type === "n") {
      for (let s = 0; s < 64; s++) {
        if (distance(s, king) !== 1) continue;
        const blocker = b.pieceAt(s);
        if (!blocker || blocker.color === p.pov) return false;
      }
      return true;
    }
  }
  return false;
};

// ---------------------------------------------------------------------------

/** Alle Motive einer Zugfolge (Reihenfolge wie in cook.py) */
export const cook = (p: Puzzle): Tag[] => {
  const tags: Tag[] = [];
  if (p.length < 2) return tags;
  const last = p.length - 1;
  const add = (kind: TagKind, at: number | null | undefined) => {
    if (at !== null && at !== undefined) tags.push({ kind, at });
  };
  const addTag = (t: Tag | null) => t && tags.push(t);

  const mate = mateIn(p);
  if (mate) {
    add(mate, last);
    add("mate", last);
    if (smotheredMate(p)) add("smotheredMate", last);
    else if (backRankMate(p)) add("backRankMate", last);
    else if (anastasiaMate(p)) add("anastasiaMate", last);
    else if (hookMate(p)) add("hookMate", last);
    else if (arabianMate(p)) add("arabianMate", last);
    else {
      const found = bodenOrDoubleBishopMate(p);
      if (found) add(found, last);
      else if (dovetailMate(p)) add("dovetailMate", last);
    }
  }

  // Jede Regel für sich: eine ungewöhnliche Stellung darf nicht alles abbrechen
  const safe = <T>(f: () => T): T | null => {
    try {
      return f();
    } catch {
      return null;
    }
  };
  if (p.length >= 3) {
    addTag(safe(() => attraction(p)));
    add(
      "deflection",
      safe(() => deflection(p))
    );
  }
  add(
    "advancedPawn",
    safe(() => advancedPawn(p))
  );
  add(
    "doubleCheck",
    safe(() => doubleCheck(p))
  );
  add(
    "quietMove",
    safe(() => quietMove(p))
  );
  add(
    "defensiveMove",
    safe(() => defensiveMove(p) ?? checkEscape(p))
  );
  add(
    "sacrifice",
    safe(() => sacrifice(p))
  );
  if (p.length >= 4)
    add(
      "xRayAttack",
      safe(() => xRay(p))
    );
  addTag(safe(() => fork(p)));
  addTag(safe(() => hangingPiece(p)));
  if (p.length >= 4) addTag(safe(() => trappedPiece(p)));
  const dc = safe(() => discoveredCheck(p));
  if (dc !== null) add("discoveredCheck", dc);
  else if (p.length >= 4)
    add(
      "discoveredAttack",
      safe(() => discoveredAttack(p))
    );
  add(
    "exposedKing",
    safe(() => exposedKing(p))
  );
  if (p.length >= 4)
    add(
      "skewer",
      safe(() => skewer(p))
    );
  add(
    "collinearMove",
    safe(() => collinearMove(p))
  );
  if (p.length >= 4)
    add(
      "interference",
      safe(() => selfInterference(p) ?? interference(p))
    );
  if (p.length >= 4)
    add(
      "intermezzo",
      safe(() => intermezzo(p))
    );
  addTag(safe(() => pinPreventsAttack(p) ?? pinPreventsEscape(p)));
  add(
    "attackingF2F7",
    safe(() => attackingF2F7(p))
  );
  if (p.length >= 4)
    add(
      "clearance",
      safe(() => clearance(p))
    );
  add(
    "enPassant",
    safe(() => enPassant(p))
  );
  add(
    "castling",
    safe(() => castling(p))
  );
  add(
    "promotion",
    safe(() => promotion(p))
  );
  add(
    "underPromotion",
    safe(() => underPromotion(p))
  );
  if (p.length >= 4)
    add(
      "capturingDefender",
      safe(() => capturingDefender(p))
    );
  return tags;
};

/** Einzelne Regeln für Tests */
export const rules = {
  attraction: (p: Puzzle) => !!attraction(p),
  sacrifice: (p: Puzzle) => sacrifice(p) !== null,
  defensive_move: (p: Puzzle) => defensiveMove(p) !== null,
  check_escape: (p: Puzzle) => checkEscape(p) !== null,
  capturing_defender: (p: Puzzle) => capturingDefender(p) !== null,
  fork: (p: Puzzle) => !!fork(p),
  hanging_piece: (p: Puzzle) => !!hangingPiece(p),
  trapped_piece: (p: Puzzle) => !!trappedPiece(p),
  discovered_attack: (p: Puzzle) =>
    discoveredCheck(p) !== null || discoveredAttack(p) !== null,
  deflection: (p: Puzzle) => deflection(p) !== null,
  exposed_king: (p: Puzzle) => exposedKing(p) !== null,
  skewer: (p: Puzzle) => skewer(p) !== null,
  self_interference: (p: Puzzle) => selfInterference(p) !== null,
  interference: (p: Puzzle) => interference(p) !== null,
  intermezzo: (p: Puzzle) => intermezzo(p) !== null,
  pin_prevents_attack: (p: Puzzle) => !!pinPreventsAttack(p),
  pin_prevents_escape: (p: Puzzle) => !!pinPreventsEscape(p),
  attacking_f2_f7: (p: Puzzle) => attackingF2F7(p) !== null,
  clearance: (p: Puzzle) => clearance(p) !== null,
  en_passant: (p: Puzzle) => enPassant(p) !== null,
  collinear: (p: Puzzle) => collinearMove(p) !== null,
  x_ray: (p: Puzzle) => xRay(p) !== null,
  quiet_move: (p: Puzzle) => quietMove(p) !== null,
  double_check: (p: Puzzle) => doubleCheck(p) !== null,
  back_rank_mate: (p: Puzzle) => backRankMate(p),
  anastasia_mate: (p: Puzzle) => anastasiaMate(p),
  hook_mate: (p: Puzzle) => hookMate(p),
  arabian_mate: (p: Puzzle) => arabianMate(p),
  dovetail_mate: (p: Puzzle) => dovetailMate(p),
  smothered_mate: (p: Puzzle) => smotheredMate(p),
  under_promotion: (p: Puzzle) => underPromotion(p) !== null,
  advanced_pawn: (p: Puzzle) => advancedPawn(p) !== null,
};
