/** Eingefügte PGN (z. B. Turnierpartie) für die Review vorbereiten. */
import { Chess } from "chess.js";
import { OpenGamePayload } from "./analysisStore";
import { parseTimeControl } from "./review/clock";
import { tx } from "@/lib/i18n";

export const pgnId = (pgn: string) => {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < pgn.length; i++) {
    const c = pgn.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ c, 2246822507);
  }
  return `pgn-${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}`;
};

export const timeClassFor = (tc?: string) => {
  const { base, inc } = parseTimeControl(tc);
  if (base === null) return "classical";
  const total = base + 40 * inc;
  return total < 180
    ? "bullet"
    : total < 600
      ? "blitz"
      : total < 1800
        ? "rapid"
        : "classical";
};

export interface ParsedPgn {
  pgn: string;
  white: string;
  black: string;
  result: string;
  moves: number;
  headers: Record<string, string | null>;
}

export const parsePgn = (text: string): ParsedPgn => {
  const c = new Chess();
  // Mehrere Partien: nur die erste nehmen
  const first = text.trim().split(/\n\s*\n(?=\[Event )/)[0];
  c.loadPgn(first);
  if (!c.history().length)
    throw new Error(
      tx("Die PGN enthält keine Züge.", "The PGN contains no moves.")
    );
  const h = c.getHeaders();
  return {
    pgn: first,
    white: h.White || tx("Weiß", "White"),
    black: h.Black || tx("Schwarz", "Black"),
    result: h.Result || "*",
    moves: c.history().length,
    headers: h,
  };
};

export const importPayload = (
  p: ParsedPgn,
  userColor: "white" | "black"
): OpenGamePayload => {
  const r = p.result;
  const outcome =
    r === "1/2-1/2"
      ? "draw"
      : r === "1-0"
        ? userColor === "white"
          ? "win"
          : "loss"
        : r === "0-1"
          ? userColor === "black"
            ? "win"
            : "loss"
          : "draw";
  const dateHeader = (p.headers.Date ?? "").replace(/\./g, "-");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateHeader)
    ? Date.parse(dateHeader)
    : NaN;
  return {
    id: pgnId(p.pgn),
    pgn: p.pgn,
    userColor,
    source: "pgn",
    timeClass: timeClassFor(p.headers.TimeControl ?? undefined),
    endTime: Number.isFinite(date) ? date : Date.now(),
    outcome,
    timeControl: p.headers.TimeControl ?? undefined,
  };
};
