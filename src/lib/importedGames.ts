/** Per PGN importierte Partien: zerlegen, dem Nutzer zuordnen und als Listeneintrag darstellen. */
import { Chess } from "chess.js";
import { formatTimeControl, GameSummary, Outcome } from "@/lib/chesscom/games";
import { pgnId, timeClassFor } from "@/lib/pgnImport";
import { tx } from "@/lib/i18n";

export interface ImportedRow {
  id: string;
  pgn: string;
  userColor: "white" | "black";
  endTime: number;
}

/** Mehrere Partien in einem Text auftrennen (je Partie ein Header-Block mit Zügen). */
export const splitPgnGames = (text: string): string[] => {
  const games: string[] = [];
  let cur: string[] = [];
  let hasMoves = false;
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    const isHeader = /^\s*\[\w+\s+".*"\]\s*$/.test(line);
    // neuer Header nach Zügen → nächste Partie
    if (isHeader && hasMoves) {
      games.push(cur.join("\n").trim());
      cur = [];
      hasMoves = false;
    }
    if (!isHeader && line.trim()) hasMoves = true;
    cur.push(line);
  }
  if (cur.join("").trim()) games.push(cur.join("\n").trim());
  return games.filter((g) =>
    /\d+\.\s*\S/.test(g.replace(/^\s*\[.*\]\s*$/gm, ""))
  );
};

const header = (pgn: string, name: string) =>
  pgn.match(new RegExp(`^\\[${name} "([^"]*)"\\]`, "m"))?.[1] ?? "";

/** Wer kommt in allen Partien am häufigsten vor? (→ vermutlich der Nutzer) */
export const mostFrequentPlayer = (games: string[]): string | null => {
  const count = new Map<string, { name: string; n: number }>();
  for (const g of games)
    for (const n of [header(g, "White"), header(g, "Black")]) {
      if (!n || n === "?") continue;
      const k = n.toLowerCase();
      count.set(k, {
        name: count.get(k)?.name ?? n,
        n: (count.get(k)?.n ?? 0) + 1,
      });
    }
  const best = [...count.values()].sort((a, b) => b.n - a.n)[0];
  return best && best.n >= Math.max(2, games.length / 2) ? best.name : null;
};

/** Zeitpunkt der Partie aus den Headern (UTCDate/UTCTime, sonst Date). */
export const pgnTime = (pgn: string): number | null => {
  const d = (header(pgn, "UTCDate") || header(pgn, "Date")).replace(/\./g, "-");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const t = header(pgn, "UTCTime") || header(pgn, "StartTime");
  const iso = /^\d{2}:\d{2}(:\d{2})?$/.test(t)
    ? `${d}T${t}Z`
    : `${d}T12:00:00Z`;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
};

export const toImportRow = (
  pgn: string,
  player: string | null,
  fallback: "white" | "black" = "white"
): ImportedRow => {
  const p = player?.toLowerCase();
  const userColor =
    p && header(pgn, "Black").toLowerCase() === p
      ? "black"
      : p && header(pgn, "White").toLowerCase() === p
        ? "white"
        : fallback;
  return {
    id: pgnId(pgn.trim()),
    pgn: pgn.trim(),
    userColor,
    endTime: pgnTime(pgn) ?? Date.now(),
  };
};

/** Gespeicherte Import-Partie → Eintrag der Partieliste */
export const importedToSummary = (r: ImportedRow): GameSummary | null => {
  const c = new Chess();
  try {
    c.loadPgn(r.pgn);
  } catch {
    return null;
  }
  const h = c.getHeaders();
  const result = h.Result ?? "*";
  const outcome: Outcome =
    result === "1-0"
      ? r.userColor === "white"
        ? "win"
        : "loss"
      : result === "0-1"
        ? r.userColor === "black"
          ? "win"
          : "loss"
        : "draw";
  const tc = h.TimeControl && h.TimeControl !== "-" ? h.TimeControl : "";
  const site = h.Site ?? "";
  const plies = c.history().length;
  return {
    id: r.id,
    source: "pgn",
    url: /^https?:\/\//.test(site) ? site : "",
    pgn: r.pgn,
    endTime: r.endTime,
    timeClass: timeClassFor(tc || undefined),
    timeControl: tc ? formatTimeControl(tc) : "–",
    rules: "chess",
    rated: /rated/i.test(h.Event ?? ""),
    white: {
      username: h.White || tx("Weiß", "White"),
      rating: Number(h.WhiteElo) || 0,
    },
    black: {
      username: h.Black || tx("Schwarz", "Black"),
      rating: Number(h.BlackElo) || 0,
    },
    userColor: r.userColor,
    outcome,
    reason: c.isCheckmate()
      ? tx("Schachmatt", "Checkmate")
      : outcome === "draw"
        ? c.isStalemate()
          ? tx("Patt", "Stalemate")
          : tx("Remis", "Draw")
        : h.Termination
          ? h.Termination
          : tx("Beendet", "Finished"),
    moves: Math.ceil(plies / 2),
  };
};
