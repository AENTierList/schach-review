/**
 * Zeit-Auswertung: Bedenkzeit je Zug einordnen und daraus Zusätze für die Zug-Kommentare
 * bilden (lange überlegt → brillant, kaum überlegt → Fehler, lange im bekannten Buch …).
 */
import { MoveClassification as C } from "@/types/enums";
import { Color } from "chess.js";
import { ClockData, formatSeconds, median } from "./clock";
import { pick } from "./chessText";
import { PlayerTime, ReviewMove } from "./types";
import { tx } from "@/lib/i18n";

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
          ? tx(
              `Zeitnot: Nur noch ${formatSeconds(left)} auf der Uhr – da passiert so etwas schnell. Versuche, früher in der Partie Zeit zu sparen.`,
              `Time trouble: only ${formatSeconds(left)} left on the clock – that's when this happens. Try to save time earlier in the game.`
            )
          : tx(
              `${name} war in Zeitnot (noch ${formatSeconds(left)}) – das erklärt den Fehler.`,
              `${name} was in time trouble (${formatSeconds(left)} left) – that explains the mistake.`
            );
        m.timeTag = "trouble";
        continue;
      }

      // Kaum nachgedacht, dann ein Fehler
      if (cls && BAD.has(cls) && t <= Math.max(2, med * 0.35) && base >= 60) {
        m.timeNote = isUser
          ? pick(seed, [
              tx(
                `Nur ${formatSeconds(t)} für diesen Zug – ein zweiter Blick hätte ${m.bestSanDe ?? "den besseren Zug"} gefunden.`,
                `Only ${formatSeconds(t)} for this move – a second look would have found ${m.bestSanDe ?? "the better move"}.`
              ),
              tx(
                `Hier hast du nach ${formatSeconds(t)} gezogen, normal brauchst du ${formatSeconds(med)}. Bei kritischen Stellungen lohnt sich die Extra-Zeit.`,
                `You moved here after ${formatSeconds(t)}; you normally take ${formatSeconds(med)}. Critical positions are worth the extra time.`
              ),
              tx(
                `Zu schnell gezogen (${formatSeconds(t)}). Vor jedem Zug kurz prüfen: Was droht mein Gegner?`,
                `Moved too fast (${formatSeconds(t)}). Before every move, quickly check: what is my opponent threatening?`
              ),
            ])
          : tx(
              `${name} hat hier schnell gezogen (${formatSeconds(t)}) – und das rächt sich.`,
              `${name} moved quickly here (${formatSeconds(t)}) – and pays for it.`
            );
        m.timeTag = "rushed";
        continue;
      }

      // Lange überlegt und belohnt worden
      if (cls && GREAT.has(cls) && t >= Math.max(med * 2.5, med + 10, 12)) {
        m.timeNote = isUser
          ? pick(seed, [
              tx(
                `Du hast dir hier ${formatSeconds(t)} Zeit genommen – deutlich länger als sonst (${formatSeconds(med)}) – und genau das hat sich ausgezahlt.`,
                `You took ${formatSeconds(t)} here – much longer than usual (${formatSeconds(med)}) – and it paid off.`
              ),
              tx(
                `${formatSeconds(t)} Bedenkzeit, die sich gelohnt hat: So findet man solche Züge.`,
                `${formatSeconds(t)} of thinking that paid off: that's how you find moves like this.`
              ),
            ])
          : tx(
              `${name} hat hier ${formatSeconds(t)} nachgedacht – die Zeit war gut investiert.`,
              `${name} thought for ${formatSeconds(t)} here – time well spent.`
            );
        m.timeTag = "invested";
        continue;
      }

      // Ungewöhnlich lange für einen bekannten Buchzug
      if (cls === C.Book && t >= Math.max(med * 3, 12)) {
        const family = openingFamily(m.opening);
        const seen = family && ctx.openingCount ? ctx.openingCount(family) : 0;
        m.timeNote =
          isUser && seen >= 3
            ? tx(
                `Für einen Theoriezug hast du lange überlegt (${formatSeconds(t)}) – dabei hast du ${family} schon ${seen}-mal gespielt. Diese Züge kannst du schneller spielen und die Zeit für später sparen.`,
                `You thought long about a theory move (${formatSeconds(t)}) – and you have already played the ${family} ${seen} times. You can play these moves faster and save the time for later.`
              )
            : isUser
              ? tx(
                  `${formatSeconds(t)} für einen bekannten Eröffnungszug – lerne die ersten Züge deiner Eröffnung, dann bleibt mehr Zeit fürs Mittelspiel.`,
                  `${formatSeconds(t)} for a known opening move – learn the first moves of your opening and you'll have more time for the middlegame.`
                )
              : tx(
                  `${name} hat für diesen Buchzug ungewöhnlich lange gebraucht (${formatSeconds(t)}).`,
                  `${name} took unusually long for this book move (${formatSeconds(t)}).`
                );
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
