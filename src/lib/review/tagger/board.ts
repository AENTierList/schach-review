/**
 * Kleines Brettmodell für den Motiv-Tagger (Port des Lichess-Puzzle-Taggers).
 * Felder als Zahl 0–63 wie in python-chess: a1 = 0, h1 = 7, a8 = 56.
 * Angriffe werden selbst berechnet (unabhängig vom Zugrecht), Legalität,
 * Schach und Matt kommen von chess.js.
 */
import { Chess, Color, PieceSymbol, Square } from "chess.js";

export interface Piece {
  type: PieceSymbol;
  color: Color;
}

export interface Mv {
  from: number;
  to: number;
  promotion?: PieceSymbol;
}

export const fileOf = (s: number) => s & 7;
export const rankOf = (s: number) => s >> 3;
export const sqIndex = (name: string) =>
  name.charCodeAt(0) - 97 + (name.charCodeAt(1) - 49) * 8;
export const sqName = (s: number) =>
  (String.fromCharCode(97 + fileOf(s)) + (rankOf(s) + 1)) as Square;
export const distance = (a: number, b: number) =>
  Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)));
export const other = (c: Color): Color => (c === "w" ? "b" : "w");

export const VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};
export const KING_VALUES: Record<PieceSymbol, number> = {
  ...VALUES,
  k: 99,
};
export const RAY_TYPES: PieceSymbol[] = ["q", "r", "b"];

const ORTHO = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const DIAG = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const KNIGHT = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
];

const at = (f: number, r: number) =>
  f >= 0 && f < 8 && r >= 0 && r < 8 ? f + r * 8 : -1;

/** Felder strikt zwischen a und b, wenn sie auf einer Linie liegen (sonst leer) */
export const between = (a: number, b: number): number[] => {
  const df = fileOf(b) - fileOf(a);
  const dr = rankOf(b) - rankOf(a);
  if (a === b) return [];
  if (df !== 0 && dr !== 0 && Math.abs(df) !== Math.abs(dr)) return [];
  const sf = Math.sign(df);
  const sr = Math.sign(dr);
  const out: number[] = [];
  let f = fileOf(a) + sf;
  let r = rankOf(a) + sr;
  while (f !== fileOf(b) || r !== rankOf(b)) {
    out.push(at(f, r));
    f += sf;
    r += sr;
  }
  return out;
};

export const collinear = (a: number, b: number, c: number) => {
  const [r1, f1, r2, f2, r3, f3] = [
    rankOf(a),
    fileOf(a),
    rankOf(b),
    fileOf(b),
    rankOf(c),
    fileOf(c),
  ];
  if (r1 === r2 && r2 === r3) return true;
  if (f1 === f2 && f2 === f3) return true;
  if (r1 - f1 === r2 - f2 && r2 - f2 === r3 - f3) return true;
  if (r1 + f1 === r2 + f2 && r2 + f2 === r3 + f3) return true;
  return false;
};

export class Pos {
  readonly squares: (Piece | null)[];
  readonly turn: Color;
  readonly fen: string;
  private chess?: Chess;

  constructor(fen: string, squares?: (Piece | null)[]) {
    this.fen = fen;
    this.turn = fen.split(" ")[1] === "b" ? "b" : "w";
    if (squares) {
      this.squares = squares;
      return;
    }
    this.squares = new Array(64).fill(null);
    const rows = fen.split(" ")[0].split("/");
    rows.forEach((row, i) => {
      let f = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) f += Number(ch);
        else {
          const lower = ch.toLowerCase() as PieceSymbol;
          this.squares[f + (7 - i) * 8] = {
            type: lower,
            color: ch === lower ? "b" : "w",
          };
          f++;
        }
      }
    });
  }

  get game(): Chess {
    if (!this.chess) this.chess = new Chess(this.fen);
    return this.chess;
  }

  pieceAt(s: number): Piece | null {
    return s >= 0 && s < 64 ? this.squares[s] : null;
  }

  /** Brett ohne die Figur auf s (nur für Angriffsberechnungen) */
  without(s: number): Pos {
    const sq = [...this.squares];
    sq[s] = null;
    return new Pos(this.fen, sq);
  }

  /** Felder, die die Figur auf s angreift */
  attacks(s: number): number[] {
    const p = this.pieceAt(s);
    if (!p) return [];
    const f = fileOf(s);
    const r = rankOf(s);
    const out: number[] = [];
    const steps = (dirs: number[][], slide: boolean) => {
      for (const [df, dr] of dirs) {
        let nf = f + df;
        let nr = r + dr;
        let t = at(nf, nr);
        while (t >= 0) {
          out.push(t);
          if (!slide || this.squares[t]) break;
          nf += df;
          nr += dr;
          t = at(nf, nr);
        }
      }
    };
    switch (p.type) {
      case "p": {
        const dr = p.color === "w" ? 1 : -1;
        for (const df of [-1, 1]) {
          const t = at(f + df, r + dr);
          if (t >= 0) out.push(t);
        }
        break;
      }
      case "n":
        steps(KNIGHT, false);
        break;
      case "k":
        steps([...ORTHO, ...DIAG], false);
        break;
      case "b":
        steps(DIAG, true);
        break;
      case "r":
        steps(ORTHO, true);
        break;
      case "q":
        steps([...ORTHO, ...DIAG], true);
        break;
    }
    return out;
  }

  /** Felder mit Figuren von `color`, die s angreifen */
  attackers(color: Color, s: number): number[] {
    const out: number[] = [];
    for (let i = 0; i < 64; i++) {
      const p = this.squares[i];
      if (p && p.color === color && this.attacks(i).includes(s)) out.push(i);
    }
    return out;
  }

  king(color: Color): number | null {
    const i = this.squares.findIndex(
      (p) => p && p.type === "k" && p.color === color
    );
    return i < 0 ? null : i;
  }

  pieces(type: PieceSymbol, color: Color): number[] {
    const out: number[] = [];
    this.squares.forEach((p, i) => {
      if (p && p.type === type && p.color === color) out.push(i);
    });
    return out;
  }

  pieceMap(): [number, Piece][] {
    const out: [number, Piece][] = [];
    this.squares.forEach((p, i) => p && out.push([i, p]));
    return out;
  }

  checkers(): number[] {
    const k = this.king(this.turn);
    return k === null ? [] : this.attackers(other(this.turn), k);
  }

  isCheck() {
    return this.checkers().length > 0;
  }

  isCheckmate() {
    try {
      return this.game.isCheckmate();
    } catch {
      return false;
    }
  }

  legalMoves(): Mv[] {
    try {
      return this.game.moves({ verbose: true }).map((m) => ({
        from: sqIndex(m.from),
        to: sqIndex(m.to),
        promotion: m.promotion as PieceSymbol | undefined,
      }));
    } catch {
      return [];
    }
  }

  isLegal(m: Mv) {
    return this.legalMoves().some(
      (l) =>
        l.from === m.from &&
        l.to === m.to &&
        (l.promotion ?? "") === (m.promotion ?? "")
    );
  }

  /** Zug ausführen – null, wenn er nicht legal ist */
  push(m: Mv): Pos | null {
    try {
      const c = new Chess(this.fen);
      c.move({
        from: sqName(m.from),
        to: sqName(m.to),
        promotion: m.promotion,
      });
      return new Pos(c.fen());
    } catch {
      return null;
    }
  }

  isCapture(m: Mv): boolean {
    if (this.pieceAt(m.to)) return true;
    const p = this.pieceAt(m.from);
    return !!p && p.type === "p" && fileOf(m.from) !== fileOf(m.to);
  }

  /**
   * Fesselung an den eigenen König: die Linie König → Fesselnder (inkl. dessen
   * Feld), oder null, wenn die Figur auf s nicht gefesselt ist.
   */
  pin(color: Color, s: number): Set<number> | null {
    const k = this.king(color);
    if (k === null || k === s) return null;
    const line = between(k, s);
    const aligned =
      fileOf(k) === fileOf(s) ||
      rankOf(k) === rankOf(s) ||
      Math.abs(fileOf(k) - fileOf(s)) === Math.abs(rankOf(k) - rankOf(s));
    if (!aligned || line.some((t) => this.squares[t])) return null;
    const diagonal = fileOf(k) !== fileOf(s) && rankOf(k) !== rankOf(s);
    const df = Math.sign(fileOf(s) - fileOf(k));
    const dr = Math.sign(rankOf(s) - rankOf(k));
    let t = at(fileOf(s) + df, rankOf(s) + dr);
    while (t >= 0) {
      const p = this.squares[t];
      if (p) {
        const fits =
          p.color !== color &&
          (p.type === "q" || p.type === (diagonal ? "b" : "r"));
        if (!fits) return null;
        return new Set([...line, s, ...between(s, t), t]);
      }
      t = at(fileOf(t) + df, rankOf(t) + dr);
    }
    return null;
  }

  isPinned(color: Color, s: number) {
    return this.pin(color, s) !== null;
  }

  /** grob: pseudo-legale Zielfelder der Figur auf s (für Fesselungen) */
  pseudoTargets(s: number): number[] {
    const p = this.pieceAt(s);
    if (!p) return [];
    if (p.type !== "p")
      return this.attacks(s).filter((t) => this.squares[t]?.color !== p.color);
    const dr = p.color === "w" ? 1 : -1;
    const out = this.attacks(s).filter(
      (t) => this.squares[t] && this.squares[t]!.color !== p.color
    );
    const one = at(fileOf(s), rankOf(s) + dr);
    if (one >= 0 && !this.squares[one]) out.push(one);
    return out;
  }
}
