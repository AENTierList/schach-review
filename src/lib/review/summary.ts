import { MoveClassification as C } from "@/types/enums";
import { Color } from "chess.js";
import { ReviewData } from "./types";

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** Kurzes Fazit für den Kopf der Zusammenfassung (aus Sicht des Nutzers, sonst neutral). */
export const summaryText = (review: ReviewData, userColor?: Color): string => {
  const color = userColor ?? "w";
  const me = color === "w" ? review.white : review.black;
  const you = !!userColor;
  const acc = me.accuracy;
  const c = me.counts;
  const won =
    (review.result === "1-0" && color === "w") ||
    (review.result === "0-1" && color === "b");
  const lost =
    (review.result === "0-1" && color === "w") ||
    (review.result === "1-0" && color === "b");

  const head =
    acc >= 90
      ? "Eine herausragende Partie!"
      : acc >= 80
        ? "Starke Partie!"
        : acc >= 70
          ? "Solide gespielt."
          : acc >= 55
            ? "Da war mehr drin."
            : "Eine schwierige Partie.";

  const parts = [head];
  const subj = you ? "Du hattest" : `${me.name} hatte`;
  if (c[C.Brilliant] > 0)
    parts.push(
      `${subj} ${plural(c[C.Brilliant], "brillanten Zug", "brillante Züge")}!`
    );
  else if (c[C.Great] > 0)
    parts.push(
      `${subj} ${plural(c[C.Great], "großartigen Zug", "großartige Züge")}.`
    );

  if (c[C.Blunder] > 0)
    parts.push(
      `${plural(c[C.Blunder], "Patzer hat", "Patzer haben")} ${won ? "es spannend gemacht" : "Punkte gekostet"}.`
    );
  else if (c[C.Mistake] > 0)
    parts.push(
      `Ohne Patzer, aber mit ${plural(c[C.Mistake], "Fehler", "Fehlern")}.`
    );
  else parts.push("Kein einziger Patzer – sauber!");

  if (c[C.Miss] > 0)
    parts.push(
      `${plural(c[C.Miss], "Chance wurde", "Chancen wurden")} verpasst.`
    );
  if (won && acc < 60) parts.push("Am Ende zählt der Sieg.");
  else if (lost && acc >= 80)
    parts.push("Knapp – nur Kleinigkeiten haben gefehlt.");
  return parts.join(" ");
};
