/**
 * Sätze (Deutsch/Englisch) aus den Lichess-Motiven einer Engine-Variante.
 * Die englischen Motivnamen folgen den Lichess-Puzzle-Themen.
 *
 * Die Engine liefert nach jedem Zug ihre beste Fortsetzung. Daraus wird ein
 * „Puzzle“ wie bei Lichess gebaut (Zug des Gegners + Lösung) und mit dem
 * portierten Tagger untersucht. Erwähnt wird ein Motiv nur, wenn die Variante
 * wirklich etwas bringt: Matt oder mindestens zwei Bauerneinheiten Material.
 */
import { Chess, Color } from "chess.js";
import { Motif } from "../motifs";
import { COLOR_NAME, PIECE_ACC, PIECE_NOM, toDisplaySan } from "../chessText";
import { sqName } from "./board";
import { cook, materialDiff, Puzzle, Tag, TagKind } from "./cook";
import { isEnglish, tx } from "@/lib/i18n";

export interface Tactic {
  /** wichtigstes Motiv */
  main: Tag;
  tags: Tag[];
  puzzle: Puzzle;
  /** gewonnenes Material in Bauerneinheiten (0 bei Matt) */
  gain: number;
  mate: boolean;
  /** SAN der Variante ab dem ersten Lösungszug */
  san: string[];
  /** Zugnummer-Text für jeden Zug der Variante („14.“ / „14…“) */
  numbers: string[];
}

/** Reihenfolge: das Wichtigste zuerst */
const PRIORITY: TagKind[] = [
  "smotheredMate",
  "backRankMate",
  "anastasiaMate",
  "hookMate",
  "arabianMate",
  "bodenMate",
  "doubleBishopMate",
  "dovetailMate",
  "fork",
  "skewer",
  "pin",
  "doubleCheck",
  "discoveredCheck",
  "discoveredAttack",
  "trappedPiece",
  "deflection",
  "attraction",
  "capturingDefender",
  "hangingPiece",
  "mate",
];
// Räumung, Verstellung, Röntgen, Zwischenzug u. ä. erkennt der Tagger nur in
// echten Puzzle-Lösungen zuverlässig – in Engine-Varianten gäbe es Fehlalarme.

/** Das Motiv muss in den ersten beiden Zügen der Lösung auftreten */
const MAX_AT = 3;

/** Motive für die Profil-Statistik */
export const TAG_TO_MOTIF: Partial<Record<TagKind, Motif>> = {
  fork: "fork",
  pin: "pin",
  skewer: "skewer",
  discoveredAttack: "discovered",
  discoveredCheck: "discovered",
  doubleCheck: "discovered",
  backRankMate: "backrank",
  hangingPiece: "freepiece",
  mate: "mate",
};

export const tacticMotifs = (t: Tactic | null): Motif[] =>
  t
    ? [
        ...new Set(
          t.tags.map((g) => TAG_TO_MOTIF[g.kind]).filter((m): m is Motif => !!m)
        ),
      ]
    : [];

/**
 * Variante untersuchen. `fen` ist die Stellung vor dem Zug des Gegners,
 * `line` beginnt mit diesem Zug, danach folgt die Lösung.
 */
export const findTactic = (
  fen: string,
  line: string[],
  /** Engine-Bewertung der Variante aus Sicht der lösenden Seite */
  povEval?: { cp?: number; mate?: number },
  maxSolutionPlies = 7
): Tactic | null => {
  if (line.length < 2) return null;
  // Die Engine muss den Vorteil bestätigen – sonst ist es keine echte Taktik
  if (
    povEval &&
    !(povEval.mate !== undefined && povEval.mate > 0) &&
    (povEval.cp ?? 0) < 150
  )
    return null;
  let full: Puzzle;
  try {
    full = new Puzzle(fen, line.slice(0, maxSolutionPlies + 1));
  } catch {
    return null;
  }
  if (full.length < 2) return null;
  const pov = full.pov;

  // Wo hat die Lösung ihr Ziel erreicht? Matt – oder der größte Materialgewinn
  // (nach der Antwort des Gegners gemessen, damit Rückschlagen zählt)
  let end = -1;
  let mate = false;
  for (let j = 1; j < full.length; j += 2) {
    if (full.b(j).isCheckmate()) {
      end = j;
      mate = true;
      break;
    }
  }
  // gemessen ab der Stellung vor dem Zug des Gegners: Zurückschlagen ist kein Gewinn
  const base = materialDiff(full.b(-1), pov);
  let gain = 0;
  if (!mate) {
    // nur Stellungen, nach denen der Gegner noch geantwortet hat (Zurückschlagen)
    for (let j = 1; j + 1 < full.length; j += 2) {
      const settled = Math.min(
        materialDiff(full.b(j), pov),
        materialDiff(full.b(j + 1), pov)
      );
      if (settled - base > gain) {
        gain = settled - base;
        end = j;
      }
    }
    if (gain < 2) return null;
  }

  const puzzle = mate ? full : new Puzzle(fen, line.slice(0, end + 1));
  let tags: Tag[];
  try {
    tags = cook(puzzle);
  } catch {
    return null;
  }
  const main =
    PRIORITY.map((k) =>
      tags.find((t) => t.kind === k && (t.at <= MAX_AT || k === "mate" || mate))
    ).find((t): t is Tag => !!t) ??
    (!mate && gain >= 2 ? ({ kind: "material", at: 1 } as Tag) : undefined);
  if (!main) return null;

  // SAN und Zugnummern der Lösung (ohne den Zug des Gegners)
  const san: string[] = [];
  const numbers: string[] = [];
  for (let j = 1; j < puzzle.length; j++) {
    const before = puzzle.b(j - 1);
    try {
      const c = new Chess(before.fen);
      const m = puzzle.mv(j);
      const moved = c.move({
        from: sqName(m.from),
        to: sqName(m.to),
        promotion: m.promotion,
      });
      const [, turn, , , , full] = before.fen.split(" ");
      san.push(toDisplaySan(moved.san));
      numbers.push(`${full}${turn === "w" ? "." : "…"}`);
    } catch {
      break;
    }
  }
  return { main, tags, puzzle, gain, mate, san, numbers };
};

const gainText = (gain: number) =>
  gain >= 9
    ? tx("die Dame", "the queen")
    : gain >= 5
      ? tx("einen Turm", "a rook")
      : gain >= 3
        ? tx("eine Figur", "a piece")
        : tx("Material", "material");

const listAcc = (items: string[]) =>
  items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} ${tx("und", "and")} ${items[items.length - 1]}`;

const MATE_NAME: Partial<Record<TagKind, string>> = {
  smotheredMate: tx("ein ersticktes Matt", "a smothered mate"),
  backRankMate: tx("ein Grundreihenmatt", "a back rank mate"),
  anastasiaMate: tx("ein Anastasia-Matt", "an Anastasia's mate"),
  hookMate: tx("ein Hakenmatt", "a hook mate"),
  arabianMate: tx("ein arabisches Matt", "an Arabian mate"),
  bodenMate: tx("ein Boden-Matt", "a Boden's mate"),
  doubleBishopMate: tx("ein Matt mit dem Läuferpaar", "a double bishop mate"),
  dovetailMate: tx("ein Schwalbenschwanz-Matt", "a dovetail mate"),
};

/** Zug der Lösung an Index j (Puzzle-Index) als „14. Nf7+“ */
const moveAt = (t: Tactic, j: number) => {
  const k = Math.max(0, j - 1);
  return t.san[k] ? `${t.numbers[k]} ${t.san[k]}` : "";
};

/** Kurzbeschreibung des Motivs, z. B. „eine Gabel: 14. Nf7+ greift König und Dame an“ */
export const motifPhrase = (
  t: Tactic,
  nominative = false,
  /** der Zug wurde schon genannt – nicht wiederholen */
  short = false
): string => {
  const p = motifPhraseAcc(t, short);
  return nominative && !isEnglish() ? p.replace(/^einen /, "ein ") : p;
};

const motifPhraseAcc = (t: Tactic, short: boolean): string => {
  const { main, puzzle } = t;
  const full = moveAt(t, main.at);
  // „mit 14. Nf7+“ – oder nichts, wenn der Zug schon genannt ist
  const withMove = short ? "" : ` ${tx("mit", "with")} ${full}`;
  const move = full;
  const pieceOn = (s: number) => puzzle.b(main.at).pieceAt(s);
  switch (main.kind) {
    case "fork": {
      const targets = (main.squares ?? [])
        .map((s) => pieceOn(s))
        .filter((p) => !!p)
        .sort((a, b) => (b!.type === "k" ? 1 : 0) - (a!.type === "k" ? 1 : 0))
        .map((p) => PIECE_ACC[p!.type]);
      return short
        ? tx(
            `eine Gabel gegen ${listAcc(targets)}`,
            `a fork against ${listAcc(targets)}`
          )
        : tx(
            `eine Gabel: ${move} greift ${listAcc(targets)} gleichzeitig an`,
            `a fork: ${move} attacks ${listAcc(targets)} at the same time`
          );
    }
    case "pin": {
      const s = main.squares?.[0];
      const p = s !== undefined ? pieceOn(s) : null;
      return p
        ? tx(
            `eine Fesselung: ${PIECE_NOM[p.type]} auf ${sqName(s!)} ist gefesselt`,
            `a pin: ${PIECE_NOM[p.type]} on ${sqName(s!)} is pinned`
          )
        : tx("eine Fesselung", "a pin");
    }
    case "skewer":
      return tx(`einen Spieß${withMove}`, `a skewer${withMove}`);
    case "doubleCheck":
      return tx(`ein Doppelschach${withMove}`, `a double check${withMove}`);
    case "discoveredCheck":
      return tx(`ein Abzugsschach${withMove}`, `a discovered check${withMove}`);
    case "discoveredAttack":
      return tx(
        `einen Abzugsangriff${withMove}`,
        `a discovered attack${withMove}`
      );
    case "trappedPiece": {
      const s = main.squares?.[0];
      const p = s !== undefined ? puzzle.b(main.at - 2).pieceAt(s) : null;
      return p
        ? tx(
            `eine Jagd auf ${PIECE_ACC[p.type]} auf ${sqName(s!)}, ${p.type === "q" ? "die" : "der"} nicht mehr entkommen kann`,
            `a hunt for ${PIECE_ACC[p.type]} on ${sqName(s!)}, which can no longer escape`
          )
        : tx(
            "eine Jagd auf eine eingesperrte Figur",
            "a hunt for a trapped piece"
          );
    }
    case "deflection":
      return tx(`eine Ablenkung${withMove}`, `a deflection${withMove}`);
    case "attraction":
      return tx(`eine Hinlenkung${withMove}`, `an attraction${withMove}`);
    case "capturingDefender":
      return tx(
        `das Schlagen des Verteidigers${withMove}`,
        `capturing the defender${withMove}`
      );
    case "interference":
      return tx(`eine Verstellung${withMove}`, `an interference${withMove}`);
    case "clearance":
      return tx(`eine Räumung${withMove}`, `a clearance${withMove}`);
    case "xRayAttack":
      return tx(
        `einen Röntgenangriff${withMove}`,
        `an X-ray attack${withMove}`
      );
    case "intermezzo":
      return tx(`einen Zwischenzug${withMove}`, `an intermezzo${withMove}`);
    case "hangingPiece": {
      const s = main.squares?.[0];
      const p = s !== undefined ? puzzle.b(0).pieceAt(s) : null;
      return p
        ? tx(
            `eine ungedeckte Figur: ${PIECE_NOM[p.type]} auf ${sqName(s!)}`,
            `a hanging piece: ${PIECE_NOM[p.type]} on ${sqName(s!)}`
          )
        : tx("eine ungedeckte Figur", "a hanging piece");
    }
    case "attackingF2F7":
      return tx(
        `einen Angriff auf ${puzzle.pov === "w" ? "f7" : "f2"}${withMove}`,
        `an attack on ${puzzle.pov === "w" ? "f7" : "f2"}${withMove}`
      );
    case "underPromotion":
      return tx(
        `eine Unterverwandlung${withMove}`,
        `an underpromotion${withMove}`
      );
    case "promotion":
      return tx(`eine Bauernumwandlung${withMove}`, `a promotion${withMove}`);
    default:
      return MATE_NAME[main.kind] ?? "";
  }
};

/** Was am Ende herauskommt: „… und gewinnt die Dame“ / „… und setzt matt“ */
const outcome = (t: Tactic) => {
  if (t.mate) {
    const n = Math.ceil(t.san.length / 2);
    const pattern = PRIORITY.slice(0, 8)
      .map((k) => t.tags.find((g) => g.kind === k))
      .find((g) => g);
    if (pattern && pattern !== t.main)
      return tx(
        `– am Ende steht ${MATE_NAME[pattern.kind]}`,
        `– ending in ${MATE_NAME[pattern.kind]}`
      );
    return n <= 1
      ? tx("– das ist sofort Matt", "– that's mate at once")
      : tx(`– Matt in ${n}`, `– mate in ${n}`);
  }
  if (t.main.kind === "hangingPiece") return "";
  return tx(
    `– das gewinnt ${gainText(t.gain)}`,
    `– winning ${gainText(t.gain)}`
  );
};

const cap = (x: string) => x[0].toUpperCase() + x.slice(1);

/** „der Turm auf e4“, wenn das Hauptmotiv eine ungedeckte Figur ist */
const hangingOf = (t: Tactic) => {
  if (t.main.kind !== "hangingPiece") return null;
  const s = t.main.squares?.[0];
  const p = s !== undefined ? t.puzzle.b(0).pieceAt(s) : null;
  return p
    ? tx(
        `${PIECE_NOM[p.type]} auf ${sqName(s!)}`,
        `${PIECE_NOM[p.type]} on ${sqName(s!)}`
      )
    : null;
};

const lineText = (t: Tactic, max = 5) => {
  const parts: string[] = [];
  t.san.slice(0, max).forEach((s, i) => {
    const n = t.numbers[i];
    if (i === 0 || n.endsWith(".")) parts.push(`${n} ${s}`);
    else parts.push(s);
  });
  return parts.join(" ") + (t.san.length > max ? " …" : "");
};

const mateSentence = (t: Tactic, lead: string) => {
  const n = Math.ceil(t.san.length / 2);
  const name = MATE_NAME[t.main.kind];
  return name
    ? `${lead} ${name} in ${n}: ${lineText(t)}`
    : `${lead} ${tx("Matt", "mate")} in ${n}: ${lineText(t)}`;
};

/**
 * Satz für einen Zug, der dem Gegner eine Taktik erlaubt.
 * `victim` ist die Seite, die den Fehler gemacht hat.
 */
export const allowedText = (
  t: Tactic,
  victim: Color,
  isUser: boolean
): string => {
  const them = isUser
    ? tx("deinem Gegner", "your opponent")
    : COLOR_NAME[victim === "w" ? "b" : "w"];
  if (t.mate || t.main.kind === "mate") {
    const lead = tx(`Das erlaubt ${them}`, `This allows ${them}`);
    return mateSentence(t, lead);
  }
  const hanging = hangingOf(t);
  if (hanging)
    return tx(
      `Danach hängt ${hanging} – ${lineText(t, 3)} schlägt zu`,
      `Then ${hanging} is hanging – ${lineText(t, 3)} strikes`
    );
  if (t.main.kind === "material")
    return tx(
      `Danach ${isUser ? "verlierst du" : `verliert ${COLOR_NAME[victim]}`} ${gainText(t.gain)}: ${lineText(t)}`,
      `Then ${isUser ? "you lose" : `${COLOR_NAME[victim]} loses`} ${gainText(t.gain)}: ${lineText(t)}`
    );
  return tx(
    `Das erlaubt ${them} ${motifPhrase(t)} ${outcome(t)} (${lineText(t)})`,
    `This allows ${them} ${motifPhrase(t)} ${outcome(t)} (${lineText(t)})`
  );
};

/** Satz für eine verpasste Taktik: „Möglich war … “ */
export const missedText = (t: Tactic): string => {
  const first = `${t.numbers[0]} ${t.san[0]}`;
  if (t.mate || t.main.kind === "mate")
    return mateSentence(t, tx(`Mit ${first} gab es`, `${first} had`));
  const hanging = hangingOf(t);
  if (hanging)
    return tx(
      `${cap(hanging)} stand ungedeckt – ${first} schlägt einfach zu`,
      `${cap(hanging)} was undefended – ${first} simply takes it`
    );
  if (t.main.kind === "material")
    return tx(
      `Besser war ${first} – das gewinnt ${gainText(t.gain)} (${lineText(t)})`,
      `${first} was better – it wins ${gainText(t.gain)} (${lineText(t)})`
    );
  return tx(
    `Möglich war ${first} – ${motifPhrase(t, true, t.main.at === 1)} ${outcome(t)} (${lineText(t)})`,
    `${first} was possible – ${motifPhrase(t, true, t.main.at === 1)} ${outcome(t)} (${lineText(t)})`
  );
};

/** Satz für einen gut gespielten Zug, der eine Taktik einleitet */
export const playedText = (t: Tactic): string | null => {
  // Matt nennt schon die Bewertung; nur besondere Mattbilder erwähnen
  if (t.mate || t.main.kind === "mate") {
    const pattern = PRIORITY.slice(0, 8)
      .map((k) => t.tags.find((g) => g.kind === k))
      .find((g) => g);
    return pattern
      ? tx(
          `Das läuft auf ${MATE_NAME[pattern.kind]} hinaus: ${lineText(t)}`,
          `This leads to ${MATE_NAME[pattern.kind]}: ${lineText(t)}`
        )
      : null;
  }
  // Schlagen einer ungedeckten Figur beschreibt der Zug selbst
  if (t.main.kind === "hangingPiece" || t.main.kind === "material") return null;
  return t.main.at === 1
    ? tx(
        `Das ist ${motifPhrase(t, true, true)} ${outcome(t)} (${lineText(t)})`,
        `This is ${motifPhrase(t, true, true)} ${outcome(t)} (${lineText(t)})`
      )
    : tx(
        `Damit beginnt ${motifPhrase(t, true)} ${outcome(t)} (${lineText(t)})`,
        `This starts ${motifPhrase(t, true)} ${outcome(t)} (${lineText(t)})`
      );
};
