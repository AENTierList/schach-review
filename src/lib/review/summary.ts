import { MoveClassification as C } from "@/types/enums";
import { Color } from "chess.js";
import { ReviewData } from "./types";
import { isEnglish, tx } from "@/lib/i18n";

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;
const en = () => isEnglish();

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
      ? tx("Eine herausragende Partie!", "An outstanding game!")
      : acc >= 80
        ? tx("Starke Partie!", "Strong game!")
        : acc >= 70
          ? tx("Solide gespielt.", "Solidly played.")
          : acc >= 55
            ? tx("Da war mehr drin.", "There was more in it.")
            : tx("Eine schwierige Partie.", "A tough game.");

  const parts = [head];
  const subj = you
    ? tx("Du hattest", "You had")
    : tx(`${me.name} hatte`, `${me.name} had`);
  if (c[C.Brilliant] > 0)
    parts.push(
      en()
        ? `${subj} ${plural(c[C.Brilliant], "brilliant move", "brilliant moves")}!`
        : `${subj} ${plural(c[C.Brilliant], "brillanten Zug", "brillante Züge")}!`
    );
  else if (c[C.Great] > 0)
    parts.push(
      en()
        ? `${subj} ${plural(c[C.Great], "great move", "great moves")}.`
        : `${subj} ${plural(c[C.Great], "großartigen Zug", "großartige Züge")}.`
    );

  if (c[C.Blunder] > 0)
    parts.push(
      en()
        ? `${plural(c[C.Blunder], "blunder", "blunders")} ${won ? "made it exciting" : "cost points"}.`
        : `${plural(c[C.Blunder], "Patzer hat", "Patzer haben")} ${won ? "es spannend gemacht" : "Punkte gekostet"}.`
    );
  else if (c[C.Mistake] > 0)
    parts.push(
      en()
        ? `No blunders, but ${plural(c[C.Mistake], "mistake", "mistakes")}.`
        : `Ohne Patzer, aber mit ${plural(c[C.Mistake], "Fehler", "Fehlern")}.`
    );
  else
    parts.push(
      tx("Kein einziger Patzer – sauber!", "Not a single blunder – clean!")
    );

  if (c[C.Miss] > 0)
    parts.push(
      en()
        ? `${plural(c[C.Miss], "chance was", "chances were")} missed.`
        : `${plural(c[C.Miss], "Chance wurde", "Chancen wurden")} verpasst.`
    );
  if (won && acc < 60)
    parts.push(
      tx("Am Ende zählt der Sieg.", "In the end, the win is what counts.")
    );
  else if (lost && acc >= 80)
    parts.push(
      tx(
        "Knapp – nur Kleinigkeiten haben gefehlt.",
        "Close – only small things were missing."
      )
    );
  return parts.join(" ");
};
