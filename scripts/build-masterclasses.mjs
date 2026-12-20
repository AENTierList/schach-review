/**
 * Baut die Advanced-Kurse (Masterclasses) aus Lichess-Studien-PGNs.
 *
 *   node scripts/build-masterclasses.mjs
 *
 * Die Züge kommen 1:1 aus der PGN (jede Variante wird zu einer Lektion),
 * Kommentare bleiben im englischen Original, die deutsche Fassung kommt aus
 * <name>.de.json (englischer Text → deutscher Text). Ergebnis: ein kompakter
 * Baum in src/data/masterclasses/<name>.json, aus dem openingCourses.ts zur
 * Laufzeit die Lektionen baut.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseStudy, line } from "./opening-courses/masterclass-pgn.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(root, "scripts/opening-courses/masterclasses");
const OUT = join(root, "src/data/masterclasses");

const MASTERCLASSES = [
  {
    file: "hyperaccelerated-dragon",
    id: "mc-had",
    openingNames: true,
    title: { de: "Hyperbeschleunigter Drache", en: "Hyperaccelerated Dragon" },
    description: {
      de: "Komplette Masterclass zum Hyperbeschleunigten Drachen (1.e4 c5 2.Nf3 g6) mit Schwarz: alle Hauptlinien gegen 3.d4, dazu 3.c3, den Maróczy-Aufbau mit 3.c4, 3.Bc4, 3.g3 und die Abweichungen 2.d4, 2.c4, 2.Nc3 und 2…Nc6 3.Bb5. Mit Kommentaren, Pfeilen und Partiehinweisen aus der Studie.",
      en: "Complete masterclass on the Hyperaccelerated Dragon (1.e4 c5 2.Nf3 g6) for Black: every main line against 3.d4, plus 3.c3, the Maróczy Bind with 3.c4, 3.Bc4, 3.g3 and the deviations 2.d4, 2.c4, 2.Nc3 and 2…Nc6 3.Bb5. With the study's comments, arrows and model games.",
    },
    aliases: "Sicilian | Sizilianisch | HAD | B27 | Hyper-Accelerated Dragon",
    // Längster passender Anfang gewinnt; Reihenfolge = Reihenfolge im Kurs
    chapters: [
      [
        "1.e4 c5 2.Nf3 g6 3.d4 cxd4 4.Nxd4",
        "4. Nxd4-Variante",
        "4. Nxd4 Variation",
      ],
      [
        "1.e4 c5 2.Nf3 g6 3.d4 cxd4 4.Qxd4",
        "4. Qxd4-Variante",
        "4. Qxd4 Variation",
      ],
      ["1.e4 c5 2.Nf3 g6 3.d4 cxd4 4.c3", "4. c3-Gambit", "4. c3 Gambit"],
      [
        "1.e4 c5 2.Nf3 g6 3.d4 Bg7",
        "Hyperaccelerated Pterodactyl (3…Bg7)",
        "Hyperaccelerated Pterodactyl (3…Bg7)",
      ],
      ["1.e4 c5 2.Nf3 g6 3.c3", "3. c3-Variante", "3. c3 Variation"],
      [
        "1.e4 c5 2.Nf3 g6 3.c4",
        "3. c4-Variante (Maróczy-Aufbau)",
        "3. c4 Variation (Maróczy Bind)",
      ],
      ["1.e4 c5 2.Nf3 g6 3.Bc4", "3. Bc4-Variante", "3. Bc4 Variation"],
      ["1.e4 c5 2.Nf3 g6 3.g3", "3. g3-Variante", "3. g3 Variation"],
      ["1.e4 c5 2.d4", "2. d4 (Smith-Morra-Stil)", "2. d4 (Smith-Morra style)"],
      [
        "1.e4 c5 2.c4",
        "2. c4 (Staunton-Cochrane)",
        "2. c4 (Staunton-Cochrane)",
      ],
      [
        "1.e4 c5 2.Nc3",
        "2. Nc3 (Geschlossen / Grand Prix)",
        "2. Nc3 (Closed / Grand Prix)",
      ],
      [
        "1.e4 c5 2.Nf3 Nc6",
        "2…Nc6 3.Bb5 (Rossolimo)",
        "2…Nc6 3.Bb5 (Rossolimo)",
      ],
    ],
  },
  {
    file: "nimzo-indian",
    id: "mc-nimzo",
    openingNames: true,
    title: { de: "Nimzo-Indisch", en: "Nimzo-Indian Defence" },
    description: {
      de: "Komplettes Repertoire mit Schwarz gegen 1.d4: ein Nimzo-/Damenindisch-Hybrid mit …b6, …Bb7, …Ne4 und …f5 (Holländisch-Idee) im Kampf um das Feld e4. Dazu 3.Nf3 (Damen- und Bogo-Indisch), 3.a3, sowie Antworten auf London (2.Bf4), Jobava-London/Veresov (2.Nc3), Colle/Torre (2.Nf3), Trompowsky (2.Bg5) und 1…d5 gegen das London-System. Mit Kommentaren und Pfeilen aus der Studie.",
      en: "Complete repertoire for Black against 1.d4: a Nimzo/Queen's Indian hybrid with …b6, …Bb7, …Ne4 and …f5 (a Dutch twist) in the fight for the e4 square. Plus 3.Nf3 (Queen's and Bogo-Indian), 3.a3, and answers to the London (2.Bf4), Jobava London/Veresov (2.Nc3), Colle/Torre (2.Nf3), Trompowsky (2.Bg5) and 1…d5 against the London System. With the study's comments and arrows.",
    },
    aliases:
      "Nimzo | Nimzoindisch | Nimzo-Indian | Damenindisch | Queen's Indian | Bogo-Indian | Bogoindisch | E20 | E40 | 1.d4",
    chapters: [
      [
        "1.d4 Nf6 2.c4 e6 3.Nc3",
        "Nimzo-Indisch: 4.Nf3 (Hauptlinie)",
        "Nimzo-Indian: 4.Nf3 (main line)",
      ],
      [
        "1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.Qb3",
        "Nimzo-Indisch: 4.Qb3",
        "Nimzo-Indian: 4.Qb3",
      ],
      [
        "1.d4 Nf6 2.c4 e6 3.Nf3",
        "3.Nf3 (Damen- / Bogo-Indisch)",
        "3.Nf3 (Queen's / Bogo-Indian)",
      ],
      ["1.d4 Nf6 2.c4 e6 3.a3", "3.a3 (Horwitz)", "3.a3 (Horwitz)"],
      [
        "1.d4 Nf6 2.c4 b6",
        "2…b6 (warum nicht sofort Damenindisch)",
        "2…b6 (why not the immediate Queen's Indian)",
      ],
      [
        "1.d4 Nf6 2.Bf4",
        "2.Bf4 (Beschleunigtes London)",
        "2.Bf4 (Accelerated London)",
      ],
      [
        "1.d4 Nf6 2.Nc3",
        "2.Nc3 (Jobava-London / Veresov)",
        "2.Nc3 (Jobava London / Veresov)",
      ],
      ["1.d4 Nf6 2.Nf3", "2.Nf3 (Colle / Torre)", "2.Nf3 (Colle / Torre)"],
      ["1.d4 Nf6 2.Bg5", "2.Bg5 (Trompowsky)", "2.Bg5 (Trompowsky)"],
      [
        "1.d4 d5",
        "1…d5 gegen das London-System",
        "1…d5 against the London System",
      ],
    ],
  },
  {
    file: "e4-repertoire",
    id: "mc-e4",
    kind: "repertoire",
    // Lektionen nach der Lichess-Eröffnungsdatenbank benennen
    openingNames: true,
    title: { de: "1.e4 – Komplettes Repertoire", en: "1.e4 Full Repertoire" },
    description: {
      de: "Komplettes Weiß-Repertoire mit 1.e4 gegen alle wichtigen Antworten: Pirc und Modern, Caro-Kann, Aljechin, Skandinavisch, Französisch, Sizilianisch (2…Nc6, 2…d6, 2…e6 und Nebenvarianten), 1…e5 mit Spanisch (Hauptvariante, Berliner, Schliemann), Petrow und Nebenvarianten sowie seltene Züge wie 1…Nc6, 1…b6 und 1…a6. Mit Pfeilen, Bewertungen und Musterpartien aus der Studie.",
      en: "Complete White repertoire with 1.e4 against every important reply: Pirc and Modern, Caro-Kann, Alekhine, Scandinavian, French, Sicilian (2…Nc6, 2…d6, 2…e6 and sidelines), 1…e5 with the Ruy Lopez (main line, Berlin, Schliemann), Petrov and sidelines, plus rare moves like 1…Nc6, 1…b6 and 1…a6. With the study's arrows, evaluations and model games.",
    },
    aliases:
      "1.e4 | e4 | Repertoire | Weiß | White | Spanisch | Ruy Lopez | Sizilianisch | Sicilian | Französisch | French | Caro-Kann | Pirc | Aljechin | Alekhine | Skandinavisch | Scandinavian | Petrow | Petrov",
    chapters: [
      ["1.e4 d6", "1…d6 (Pirc)", "1…d6 (Pirc)"],
      ["1.e4 g6", "1…g6 (Modern)", "1…g6 (Modern)"],
      ["1.e4 c6", "1…c6 (Caro-Kann)", "1…c6 (Caro-Kann)"],
      ["1.e4 Nf6", "1…Nf6 (Aljechin)", "1…Nf6 (Alekhine)"],
      ["1.e4 d5", "1…d5 (Skandinavisch)", "1…d5 (Scandinavian)"],
      ["1.e4 e6", "1…e6 (Französisch)", "1…e6 (French)"],
      ["1.e4 c5 2.Nf3 Nc6", "Sizilianisch: 2…Nc6", "Sicilian: 2…Nc6"],
      ["1.e4 c5 2.Nf3 d6", "Sizilianisch: 2…d6", "Sicilian: 2…d6"],
      [
        "1.e4 c5 2.Nf3 e6",
        "Sizilianisch: 2…e6 (Kan / Taimanov)",
        "Sicilian: 2…e6 (Kan / Taimanov)",
      ],
      [
        "1.e4 c5",
        "Sizilianisch: Nebenvarianten (2…a6, 2…g6, 2…Nf6)",
        "Sicilian: sidelines (2…a6, 2…g6, 2…Nf6)",
      ],
      [
        "1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6",
        "Spanisch: Hauptvariante",
        "Ruy Lopez: main line",
      ],
      [
        "1.e4 e5 2.Nf3 Nc6 3.Bb5 Nf6",
        "Spanisch: Berliner Verteidigung",
        "Ruy Lopez: Berlin Defence",
      ],
      [
        "1.e4 e5 2.Nf3 Nc6 3.Bb5 f5",
        "Spanisch: Schliemann",
        "Ruy Lopez: Schliemann",
      ],
      ["1.e4 e5 2.Nf3 Nc6", "Spanisch: Nebenvarianten", "Ruy Lopez: sidelines"],
      ["1.e4 e5 2.Nf3 Nf6", "1…e5: Petrow", "1…e5: Petrov"],
      [
        "1.e4 e5",
        "1…e5: Nebenvarianten (Lettisch, Elefant, Philidor …)",
        "1…e5: sidelines (Latvian, Elephant, Philidor …)",
      ],
      [
        "1.e4",
        "Seltene Antworten (1…Nc6, 1…b6, 1…a6)",
        "Rare replies (1…Nc6, 1…b6, 1…a6)",
      ],
    ],
  },
];

/** Zugnummer + SAN: „7.Bf4“ bzw. „7…Nf6“ */
const num = (ply, san, first) =>
  ply % 2 === 0
    ? `${ply / 2 + 1}.${san}`
    : first
      ? `${(ply + 1) / 2}…${san}`
      : san;

// Lichess Opening Database (CC0), liegt schon in src/data/openings.ts:
// Stellung (nur Figurenstellung) → Name
const OPENING_BY_FEN = new Map();
{
  const src = readFileSync(join(root, "src/data/openings.ts"), "utf8");
  const re = /name: "((?:[^"\\]|\\.)*)",\s*fen: "([^"]+)"/g;
  for (const [, name, fen] of src.matchAll(re))
    OPENING_BY_FEN.set(fen, JSON.parse(`"${name}"`));
  if (OPENING_BY_FEN.size < 3000) throw new Error("openings.ts nicht gelesen");
}

for (const mc of MASTERCLASSES) {
  const pgn = readFileSync(join(SRC, `${mc.file}.pgn`), "utf8");
  const de = JSON.parse(readFileSync(join(SRC, `${mc.file}.de.json`), "utf8"));
  // Tippfehler-Korrekturen für die englischen Kommentare (Züge bleiben 1:1)
  const fixFile = join(SRC, `${mc.file}.en-fixes.json`);
  const fixes = existsSync(fixFile)
    ? JSON.parse(readFileSync(fixFile, "utf8"))
    : [];
  const used = new Set();
  const fixEn = (en) =>
    fixes.reduce((t, [from, to], i) => {
      if (!t.includes(from)) return t;
      used.add(i);
      return t.split(from).join(to);
    }, en);
  const { headers, nodes } = parseStudy(pgn);
  const learner = headers.Orientation === "white" ? 0 : 1;

  // Texte einmal ablegen, Knoten verweisen per Index
  const texts = [];
  const textIndex = new Map();
  const missing = [];
  const textOf = (en) => {
    if (!en) return 0;
    if (!textIndex.has(en)) {
      if (!(en in de)) missing.push(en);
      textIndex.set(en, texts.length + 1);
      texts.push([fixEn(en), de[en] ?? en]);
    }
    return textIndex.get(en);
  };

  const path = (id) => {
    const out = [];
    for (let n = id; n > 0; n = nodes[n].parent) out.unshift(n);
    return out;
  };

  // Blätter in Baumreihenfolge (Hauptfortsetzung zuerst)
  const leaves = [];
  const walk = (id) => {
    const n = nodes[id];
    if (id > 0 && !n.children.length) leaves.push(id);
    for (const c of n.children) walk(c);
  };
  walk(0);

  const chapterOf = (leaf) => {
    const l = line(nodes, leaf);
    let best = -1;
    mc.chapters.forEach(([prefix], i) => {
      if (
        (l === prefix || l.startsWith(prefix + " ")) &&
        (best < 0 || prefix.length > mc.chapters[best][0].length)
      )
        best = i;
    });
    if (best < 0) throw new Error(`Kein Kapitel für ${l}`);
    return best;
  };

  const ordered = mc.chapters.flatMap((_, ch) =>
    leaves.filter((leaf) => chapterOf(leaf) === ch)
  );
  if (ordered.length !== leaves.length) throw new Error("Blätter verloren");

  const seen = new Set();
  const names = [];
  const nameIndex = new Map();
  const lessons = ordered.map((leaf) => {
    const p = path(leaf);
    let b = p.findIndex((id) => !seen.has(id));
    if (b < 0) throw new Error(`Doppelte Linie ${line(nodes, leaf)}`);
    p.forEach((id) => seen.add(id));
    const branch = b;
    // Vorgespielt wird bis direkt vor einen eigenen Zug: Beginnt das neue
    // Stück mit einem Gegnerzug, spielst du den eigenen Zug davor nochmal
    const start = b % 2 === learner ? b : Math.max(0, b - 1);
    const warn = p
      .slice(branch)
      .some(
        (id, i) =>
          (branch + i) % 2 === learner &&
          (nodes[id].nags ?? []).some((g) => ["?", "??", "?!"].includes(g))
      );
    // tiefster Name der Lichess-Datenbank entlang der Linie (auch bei Zugumstellung)
    let name = 0;
    if (mc.openingNames) {
      for (const id of p) {
        const hit = OPENING_BY_FEN.get(nodes[id].fen.split(" ")[0]);
        if (hit) name = hit;
      }
      if (name) {
        if (!nameIndex.has(name)) {
          nameIndex.set(name, names.length + 1);
          names.push(name);
        }
        name = nameIndex.get(name);
      }
    }
    const row = [leaf, chapterOf(leaf), start, branch, warn ? 1 : 0];
    if (name) row.push(name);
    return row;
  });

  // Nur Knoten, die vorkommen (alle), kompakt als Arrays
  const out = {
    id: mc.id,
    side: learner ? "b" : "w",
    title: mc.title,
    description: mc.description,
    aliases: mc.aliases,
    kind: mc.kind ?? "opening",
    chapters: mc.chapters.map(([, d, e]) => [d, e]),
    // [parent, uci, san, text, nags, arrows, squares]
    nodes: nodes.slice(1).map((n) => {
      const row = [
        n.parent,
        n.uci,
        n.san,
        textOf(n.text),
        n.nags
          ? n.nags.map((g) => (/^[!?□]+$/.test(g) ? g : ` ${g}`)).join("")
          : 0,
        n.arrows ? n.arrows.join(",") : 0,
        n.squares ? n.squares.join(",") : 0,
      ];
      while (row.length > 3 && !row[row.length - 1]) row.pop();
      return row;
    }),
    texts,
    ...(names.length ? { names } : {}),
    // [Blatt, Kapitel, Drill-Start, Abzweig, Warnung, Name?]
    lessons,
  };
  const unused = fixes.filter((_, i) => !used.has(i));
  if (unused.length) {
    console.error(
      "Korrekturen ohne Treffer:",
      unused.map(([f]) => f)
    );
    process.exit(1);
  }
  if (missing.length) {
    console.error(`${missing.length} Texte ohne Übersetzung:`);
    for (const m of missing.slice(0, 10)) console.error(" -", m.slice(0, 80));
    process.exit(1);
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `${mc.file}.json`), JSON.stringify(out));
  const perChapter = mc.chapters.map(
    ([, d], i) => `${d}: ${lessons.filter((l) => l[1] === i).length}`
  );
  console.log(
    `${mc.id}: ${nodes.length - 1} Züge, ${lessons.length} Lektionen, ${texts.length} Texte, ${names.length} Namen, ${lessons.filter((l) => l[4]).length} Warnungen`
  );
  console.log("  " + perChapter.join("\n  "));
}
