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
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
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
];

/** Zugnummer + SAN: „7.Bf4“ bzw. „7…Nf6“ */
const num = (ply, san, first) =>
  ply % 2 === 0
    ? `${ply / 2 + 1}.${san}`
    : first
      ? `${(ply + 1) / 2}…${san}`
      : san;

for (const mc of MASTERCLASSES) {
  const pgn = readFileSync(join(SRC, `${mc.file}.pgn`), "utf8");
  const de = JSON.parse(readFileSync(join(SRC, `${mc.file}.de.json`), "utf8"));
  // Tippfehler-Korrekturen für die englischen Kommentare (Züge bleiben 1:1)
  const fixes = JSON.parse(
    readFileSync(join(SRC, `${mc.file}.en-fixes.json`), "utf8")
  );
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
          (nodes[id].nags ?? []).some((g) => g.includes("?"))
      );
    return [leaf, chapterOf(leaf), start, branch, warn ? 1 : 0];
  });

  // Nur Knoten, die vorkommen (alle), kompakt als Arrays
  const out = {
    id: mc.id,
    side: learner ? "b" : "w",
    title: mc.title,
    description: mc.description,
    aliases: mc.aliases,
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
    // [Blatt, Kapitel, Drill-Start, Abzweig, Warnung]
    lessons,
  };
  const unused = fixes.filter((_, i) => !used.has(i));
  if (unused.length) {
    console.error("Korrekturen ohne Treffer:", unused.map(([f]) => f));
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
    `${mc.id}: ${nodes.length - 1} Züge, ${lessons.length} Lektionen, ${texts.length} Texte`
  );
  console.log("  " + perChapter.join("\n  "));
}
