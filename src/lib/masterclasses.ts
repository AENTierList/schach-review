/**
 * Advanced-Kurse (Masterclasses): kompakte Zugbäume aus Lichess-Studien,
 * gebaut von scripts/build-masterclasses.mjs. Jede Variante der Studie ist
 * eine Lektion; Züge werden pro Knoten nur einmal angelegt und geteilt.
 */
import type { Course, CourseMove, Lesson } from "@/lib/openingCourses";
import had from "@/data/masterclasses/hyperaccelerated-dragon.json";
import nimzo from "@/data/masterclasses/nimzo-indian.json";
import e4 from "@/data/masterclasses/e4-repertoire.json";

/** [parent, uci, san, text, nags, arrows, squares] – hinten Fehlendes weggelassen */
type NodeRow = (string | number)[];

interface MasterclassData {
  id: string;
  side: "w" | "b";
  title: { de: string; en: string };
  description: { de: string; en: string };
  aliases: string;
  kind: "opening" | "repertoire";
  chapters: [string, string][];
  nodes: NodeRow[];
  texts: [string, string][];
  /** Eröffnungsnamen aus der Lichess-Datenbank (nur bei manchen Kursen) */
  names?: string[];
  /** [Blatt, Kapitel, Drill-Start, Abzweig, Warnung, Name?] */
  lessons: number[][];
}

export const MASTERCLASS_DATA = [
  had,
  nimzo,
  e4,
] as unknown as MasterclassData[];

/** Pfeil- und Feldfarben wie auf Lichess */
export const STUDY_COLORS: Record<string, string> = {
  G: "#15781B",
  R: "#882020",
  Y: "#e68f00",
  B: "#003088",
};

const PIECE_DE: Record<string, [string, string]> = {
  p: ["einem Bauern", "Der Bauer"],
  n: ["dem Springer", "Der Springer"],
  b: ["dem Läufer", "Der Läufer"],
  r: ["dem Turm", "Der Turm"],
  q: ["der Dame", "Die Dame"],
  k: ["dem König", "Der König"],
};
const PIECE_EN: Record<string, [string, string]> = {
  p: ["a pawn", "pawn"],
  n: ["the knight", "knight"],
  b: ["the bishop", "bishop"],
  r: ["the rook", "rook"],
  q: ["the queen", "queen"],
  k: ["the king", "king"],
};

/** Tipps wie bei den Basic-Kursen: Stufe 1 = Figur, Stufe 2 = Startfeld */
const hintsFor = (san: string, uci: string, en: boolean) => {
  if (san.startsWith("O-O")) {
    const long = san.startsWith("O-O-O");
    return en
      ? [
          "Bring your king to safety.",
          long ? "Castle queenside." : "Castle kingside.",
        ]
      : [
          "Bring deinen König in Sicherheit.",
          long ? "Lange Rochade." : "Kurze Rochade.",
        ];
  }
  const piece = /^[NBRQK]/.test(san) ? san[0].toLowerCase() : "p";
  const from = uci.slice(0, 2);
  const capture = san.includes("x");
  if (en) {
    const [obj, nom] = PIECE_EN[piece];
    return [
      capture ? `Capture with ${obj}.` : `Move ${obj}.`,
      `The ${nom} on ${from} is the one to move.`,
    ];
  }
  const [obj, nom] = PIECE_DE[piece];
  return [
    `${capture ? "Schlage" : "Ziehe"} mit ${obj}.`,
    `${nom} auf ${from} ist dran.`,
  ];
};

/** „7.Bf4“ bzw. „7…Nf6“ (Index = Halbzug ab 0) */
const numbered = (i: number, san: string, first: boolean) =>
  i % 2 === 0 ? `${i / 2 + 1}.${san}` : first ? `${(i + 1) / 2}…${san}` : san;

export const buildMasterclass = (d: MasterclassData, en: boolean): Course => {
  const learner = d.side === "w" ? 0 : 1;
  const depth: number[] = [];
  const moves: CourseMove[] = [];
  d.nodes.forEach((row, k) => {
    const [parent, uci, san, text, nag, arrows, squares] = row as [
      number,
      string,
      string,
      number?,
      (string | 0)?,
      (string | 0)?,
      (string | 0)?,
    ];
    const ply = parent ? depth[parent - 1] + 1 : 0;
    depth[k] = ply;
    const m: CourseMove = { san, uci };
    if (text) m.comment = d.texts[text - 1][en ? 0 : 1];
    if (nag) m.nag = nag;
    if (arrows) m.arrows = arrows.split(",");
    if (squares) m.squares = squares.split(",");
    if (ply % 2 === learner) [m.hint1, m.hint2] = hintsFor(san, uci, en);
    moves.push(m);
  });

  const lessons: Lesson[] = d.lessons.map(
    ([leaf, chapter, start, branch, warn, name], k) => {
      const path: number[] = [];
      for (let n = leaf; n > 0; n = d.nodes[n - 1][0] as number)
        path.unshift(n);
      const lm = path.map((n) => moves[n - 1]);
      const label = (i: number, first: boolean) =>
        numbered(i, lm[i].san + (lm[i].nag ?? ""), first);
      const moveTitle = lm
        .slice(branch, branch + 3)
        .map((_, j) => label(branch + j, j === 0))
        .join(" ");
      const last = label(lm.length - 1, true);
      const until = en ? `Line until ${last}` : `Linie bis ${last}`;
      // Mit Eröffnungsname: Name als Titel, die Züge wandern in die Unterzeile
      const opening = name ? d.names?.[name - 1] : undefined;
      const lesson: Lesson = {
        id: `${d.id}-${String(k + 1).padStart(3, "0")}`,
        title: opening ?? moveTitle,
        goal: opening ? `${moveTitle} · ${until}` : until,
        side: d.side,
        drillStartPly: start,
        weight: 0,
        chapter: d.chapters[chapter][en ? 1 : 0],
        moves: lm,
      };
      if (warn) lesson.tag = en ? "Warning" : "Warnung";
      return lesson;
    }
  );

  return {
    id: d.id,
    title: en ? d.title.en : d.title.de,
    sub: en
      ? `Masterclass · ${d.chapters.length} chapters · ${lessons.length} lines`
      : `Masterclass · ${d.chapters.length} Kapitel · ${lessons.length} Linien`,
    side: d.side,
    source: "masterclass",
    level: "advanced",
    kind: d.kind,
    description: en ? d.description.en : d.description.de,
    // beide Sprachen bleiben suchbar
    aliases: [d.aliases, en ? d.title.de : d.title.en].join(" | "),
    lessons,
  };
};
