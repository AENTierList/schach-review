/** Brillante Züge aus den gespeicherten Partie-Zusammenfassungen (Wochenrückblick). */
import { Chess } from "chess.js";
import { AnalyzedGame } from "./profileStats";

export interface BrilliantMove {
  gameId: string;
  ply: number;
  /** gespeicherte SAN (ältere Einträge mit deutschen Buchstaben) */
  san: string;
  opponent: string;
  color: "w" | "b";
  endTime: number;
  pgn?: string;
}

/** Alle gespeicherten Brilliants der Partien, älteste Partie zuerst. */
export const collectBrilliants = (games: AnalyzedGame[]): BrilliantMove[] =>
  [...games]
    .sort((a, b) => a.endTime - b.endTime)
    .flatMap((g) =>
      [...(g.ext?.brilliants ?? [])]
        .sort((a, b) => a.ply - b.ply)
        .map((b) => ({
          gameId: g.gameId,
          ply: b.ply,
          san: b.san,
          opponent: g.opponent,
          color: g.color,
          endTime: g.endTime,
          pgn: g.ext?.pgn,
        }))
    );

export interface BrilliantPosition {
  fenBefore: string;
  fenAfter: string;
  from: string;
  to: string;
  san: string;
  /** Zugnummer, z. B. 13 */
  moveNo: number;
}

/** Stellung vor und nach dem Zug Nr. `ply` (1 = erster Zug von Weiß) der Partie. */
export const brilliantPosition = (
  pgn: string | undefined,
  ply: number
): BrilliantPosition | null => {
  if (!pgn || ply < 1) return null;
  try {
    const game = new Chess();
    game.loadPgn(pgn);
    const m = game.history({ verbose: true })[ply - 1];
    if (!m) return null;
    return {
      fenBefore: m.before,
      fenAfter: m.after,
      from: m.from,
      to: m.to,
      san: m.san,
      moveNo: Math.ceil(ply / 2),
    };
  } catch {
    return null;
  }
};
