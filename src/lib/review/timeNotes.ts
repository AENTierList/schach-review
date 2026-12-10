/**
 * Zeit-Auswertung: Bedenkzeit je Zug einordnen und daraus Zusätze für die Zug-Kommentare
 * bilden (lange überlegt → brillant, kaum überlegt → Fehler, lange im bekannten Buch …).
 */
import { MoveClassification as C } from "@/types/enums";
import { Color } from "chess.js";
import { ClockData, formatSeconds, median } from "./clock";
import { pick } from "./chessText";
import { PlayerTime, ReviewMove } from "./types";

const BAD = new Set([C.Blunder, C.Mistake, C.Miss]);
const GREAT = new Set([C.Brilliant, C.Great]);

export interface TimeNoteContext {
  userColor?: Color;
  names: Record<Color, string>;
  /** Wie oft der Nutzer eine Eröffnung (Name) schon analysiert gespielt hat */
  openingCount?: (opening: string) => number;
}

/** Eröffnungsname ohne Variante: „Italian Game: Two Knights“ → „Italian Game“ */
export const openingFamily = (name?: string) =>
  (name ?? "").split(":")[0].trim();

export const applyTimeNotes = (
  moves: ReviewMove[],
  clock: ClockData,
  ctx: TimeNoteContext
): Record<Color, PlayerTime> => {
  const result = {} as Record<Color, PlayerTime>;
  const base = clock.base ?? 0;

  for (const color of ["w", "b"] as Color[]) {
    const mine = moves.filter((m) => m.color === color && m.timeSpent != null);
    const thinking = mine.filter((m) => m.classification !== C.Book);
    const med = median(thinking.map((m) => m.timeSpent!));
    const isUser = ctx.userColor === color;
    const name = ctx.names[color];
    const buckets = {
      fast: [] as number[],
      normal: [] as number[],
      slow: [] as number[],
    };

    for (const m of mine) {
      const t = m.timeSpent!;
      const left = m.clockAfter ?? Infinity;
      const seed = m.ply * 13 + Math.round(t);
      const cls = m.classification;
      if (cls !== C.Book && cls !== C.Forced && m.moveAccuracy != null) {
        const bucket =
          t <= Math.max(1.5, med * 0.5)
            ? "fast"
            : t >= Math.max(med * 2, med + 8)
              ? "slow"
              : "normal";
        buckets[bucket].push(m.moveAccuracy);
      }

      // In Zeitnot ein Fehler
      const lowClock = left < Math.max(10, base * 0.06);
      if (cls && BAD.has(cls) && lowClock && base >= 60) {
        m.timeNote = isUser
          ? `Zeitnot: Nur noch ${formatSeconds(left)} auf der Uhr – da passiert so etwas schnell. Versuche, früher in der Partie Zeit zu sparen.`
          : `${name} war in Zeitnot (noch ${formatSeconds(left)}) – das erklärt den Fehler.`;
        m.timeTag = "trouble";
        continue;
      }

      // Kaum nachgedacht, dann ein Fehler
      if (cls && BAD.has(cls) && t <= Math.max(2, med * 0.35) && base >= 60) {
        m.timeNote = isUser
          ? pick(seed, [
              `Nur ${formatSeconds(t)} für diesen Zug – ein zweiter Blick hätte ${m.bestSanDe ?? "den besseren Zug"} gefunden.`,
              `Hier hast du nach ${formatSeconds(t)} gezogen, normal brauchst du ${formatSeconds(med)}. Bei kritischen Stellungen lohnt sich die Extra-Zeit.`,
              `Zu schnell gezogen (${formatSeconds(t)}). Vor jedem Zug kurz prüfen: Was droht mein Gegner?`,
            ])
          : `${name} hat hier schnell gezogen (${formatSeconds(t)}) – und das rächt sich.`;
        m.timeTag = "rushed";
        continue;
      }

      // Lange überlegt und belohnt worden
      if (cls && GREAT.has(cls) && t >= Math.max(med * 2.5, med + 10, 12)) {
        m.timeNote = isUser
          ? pick(seed, [
              `Du hast dir hier ${formatSeconds(t)} Zeit genommen – deutlich länger als sonst (${formatSeconds(med)}) – und genau das hat sich ausgezahlt.`,
              `${formatSeconds(t)} Bedenkzeit, die sich gelohnt hat: So findet man solche Züge.`,
            ])
          : `${name} hat hier ${formatSeconds(t)} nachgedacht – die Zeit war gut investiert.`;
        m.timeTag = "invested";
        continue;
      }

      // Ungewöhnlich lange für einen bekannten Buchzug
      if (cls === C.Book && t >= Math.max(med * 3, 12)) {
        const family = openingFamily(m.opening);
        const seen = family && ctx.openingCount ? ctx.openingCount(family) : 0;
        m.timeNote =
          isUser && seen >= 3
            ? `Für einen Theoriezug hast du lange überlegt (${formatSeconds(t)}) – dabei hast du ${family} schon ${seen}-mal gespielt. Diese Züge kannst du schneller spielen und die Zeit für später sparen.`
            : isUser
              ? `${formatSeconds(t)} für einen bekannten Eröffnungszug – lerne die ersten Züge deiner Eröffnung, dann bleibt mehr Zeit fürs Mittelspiel.`
              : `${name} hat für diesen Buchzug ungewöhnlich lange gebraucht (${formatSeconds(t)}).`;
        m.timeTag = "slowBook";
      }
    }

    const longest = mine.reduce<ReviewMove | null>(
      (a, m) => (!a || m.timeSpent! > a.timeSpent! ? m : a),
      null
    );
    const avg = (xs: number[]) =>
      xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
    result[color] = {
      total: mine.reduce((s, m) => s + m.timeSpent!, 0),
      median: med,
      avg: avg(mine.map((m) => m.timeSpent!)) ?? 0,
      longest: longest
        ? { ply: longest.ply, seconds: longest.timeSpent! }
        : null,
      rushedErrors: mine.filter((m) => m.timeTag === "rushed").length,
      troubleErrors: mine.filter((m) => m.timeTag === "trouble").length,
      accuracyBySpeed: {
        fast: avg(buckets.fast),
        normal: avg(buckets.normal),
        slow: avg(buckets.slow),
      },
      endClock: [...mine].reverse()[0]?.clockAfter ?? null,
    };
  }
  return result;
};
