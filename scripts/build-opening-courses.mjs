// Baut src/data/openingCourses.json aus drei Quellen:
//  - chess-opening-coach (MIT, deutsch, PGN mit Tipps) – nur die Kurse aus COACH
//  - OpenRep (CC BY-SA 4.0) und Opening Gym (MIT) – englisch, übersetzt über
//    opening-courses/i18n/de.json (Schlüssel = sha1 des englischen Textes)
// Doppelte Eröffnungen sind in opening-courses/selection.mjs aussortiert.
import { readFileSync, writeFileSync } from "node:fs";
import { Chess } from "chess.js";
import { COACH } from "./opening-courses/selection.mjs";
import { keyOf, selectedCourses } from "./opening-courses/selected.mjs";

// ---------- chess-opening-coach ----------

const COACH_META = {
  sizilianisch: {
    file: "sicilian.pgn",
    title: "Gegen Sizilianisch",
    sub: "1. e4 c5 – mit d4 das Zentrum öffnen",
    aliases: "Sicilian Open Sicilian B20-B99",
  },
  franzoesisch: {
    file: "french.pgn",
    title: "Gegen Französisch",
    sub: "1. e4 e6 – Vorstoßvariante mit e5",
    aliases: "French Advance C02",
  },
  "caro-kann": {
    file: "caro-kann.pgn",
    title: "Gegen Caro-Kann",
    sub: "1. e4 c6 – Vorstoßvariante mit e5",
    aliases: "Caro-Kann Advance B12",
  },
};

const parseGames = (text) =>
  text
    .split(/\n(?=\[Event )/)
    .map((g) => g.trim())
    .filter(Boolean);

// Die Coach-Texte nutzen deutsche Kürzel (Sf3, Lc4 …) – die App zeigt überall
// die klassische Notation N, B, R, Q, K.
const ENGLISH_PIECE = { S: "N", L: "B", T: "R", D: "Q", K: "K" };
const englishSan = (text) =>
  text
    ?.replace(
      /(^|[\s(.\-/„"…])((?:\d+\.+\s?)?)([SLTDK])([a-h]?[1-8]?x?[a-h][1-8])/g,
      (_, pre, num, p, rest) => pre + num + ENGLISH_PIECE[p] + rest
    )
    .replace(/=([SLTD])/g, (_, p) => "=" + ENGLISH_PIECE[p]);

const parseCoachGame = (raw) => {
  const headers = {};
  for (const m of raw.matchAll(/^\[(\w+) "([^"]*)"\]$/gm)) headers[m[1]] = m[2];
  const body = raw.replace(/^\[.*\]$/gm, "").trim();
  const tokens = [...body.matchAll(/\{([^}]*)\}|(\d+\.(?:\.\.)?)|([^\s{}]+)/g)];
  const chess = new Chess();
  const moves = [];
  for (const t of tokens) {
    if (t[1] !== undefined) {
      const last = moves[moves.length - 1];
      if (!last)
        throw new Error(`Kommentar vor dem ersten Zug: ${headers.LessonId}`);
      let c = t[1];
      const h1 = c.match(/\[%hint1 ([^\]]*)\]/);
      const h2 = c.match(/\[%hint2 ([^\]]*)\]/);
      c = c
        .replace(/\[%hint[12] [^\]]*\]/g, "")
        .replace(/\s+/g, " ")
        .trim();
      last.comment = englishSan(c);
      if (h1) last.hint1 = englishSan(h1[1].trim());
      if (h2) last.hint2 = englishSan(h2[1].trim());
    } else if (t[2] !== undefined) {
      continue;
    } else {
      const san = t[3];
      if (["*", "1-0", "0-1", "1/2-1/2"].includes(san)) continue;
      const m = chess.move(san); // wirft bei ungültigem Zug
      moves.push({ san: m.san, uci: m.from + m.to + (m.promotion ?? "") });
    }
  }
  return {
    id: headers.LessonId,
    title: englishSan(headers.LessonTitle),
    goal: englishSan(headers.LessonGoal),
    eco: headers.ECO,
    side: headers.TrainingSide === "Black" ? "b" : "w",
    drillStartPly: Number(headers.DrillStartPly) || 0,
    category: headers.OpponentCategory,
    weight: Number(headers.RealisticWeight) || 0,
    moves,
  };
};

const coachCourses = COACH.map((id) => {
  const meta = COACH_META[id];
  const text = readFileSync(
    new URL(`./opening-courses/${meta.file}`, import.meta.url),
    "utf8"
  );
  return {
    id,
    title: meta.title,
    sub: meta.sub,
    side: "w",
    source: "coach",
    aliases: meta.aliases,
    lessons: parseGames(text).map(parseCoachGame),
  };
});

// ---------- OpenRep / Opening Gym ----------

const de = JSON.parse(
  readFileSync(
    new URL("./opening-courses/i18n/de.json", import.meta.url),
    "utf8"
  )
);
const missing = new Set();
const t = (s) => {
  if (!s) return undefined;
  const v = de[keyOf(s)];
  if (v === undefined) missing.add(s);
  return v;
};

const TITLE_OVERRIDE = {
  "e4-vs-everything-else": "1.e4 gegen Skandinavisch, Pirc und Aljechin",
};
const TAG = { trap: "Falle", warning: "Warnung", alternative: "Nebenvariante" };

const PIECE = {
  p: "einem Bauern",
  n: "dem Springer",
  b: "dem Läufer",
  r: "dem Turm",
  q: "der Dame",
  k: "dem König",
};
const PIECE_NOM = {
  p: "Bauer",
  n: "Springer",
  b: "Läufer",
  r: "Turm",
  q: "Dame",
  k: "König",
};
const ARTICLE = { p: "Der", n: "Der", b: "Der", r: "Der", q: "Die", k: "Der" };

/** Automatische Tipps: Stufe 1 = welche Figur, Stufe 2 = von welchem Feld */
const autoHints = (move) => {
  if (move.san.startsWith("O-O")) {
    return {
      hint1: "Bring deinen König in Sicherheit.",
      hint2: move.san === "O-O-O" ? "Lange Rochade." : "Kurze Rochade.",
    };
  }
  const verb = move.captured ? "Schlage" : "Ziehe";
  return {
    hint1: `${verb} mit ${PIECE[move.piece]}.`,
    hint2: `${ARTICLE[move.piece]} ${PIECE_NOM[move.piece]} auf ${move.from} ist dran.`,
  };
};

const commonPrefix = (a, b) => {
  let i = 0;
  while (i < a.length && i < b.length && a[i].uci === b[i].uci) i++;
  return i;
};

/** Gemeinsamen Anfang mit früheren Lektionen vorspielen (endet vor einem Zug des Lernenden) */
const drillStart = (lesson, earlier) => {
  const learner = lesson.side === "w" ? 0 : 1;
  let p = Math.max(
    0,
    ...earlier.map((e) => commonPrefix(e.moves, lesson.moves))
  );
  if (p % 2 !== learner) p -= 1;
  p = Math.max(0, p);
  const hasLearnerMove = lesson.moves.some(
    (_, i) => i >= p && i % 2 === learner
  );
  return hasLearnerMove ? p : 0;
};

const sideOf = (lessons) => {
  const s = new Set(lessons.map((l) => l.side));
  return s.size === 1 ? [...s][0] : "both";
};

const importedCourses = selectedCourses().map((c) => {
  const prefix = c.source === "openrep" ? "or" : "og";
  const lessons = [];
  for (const l of c.lessons) {
    const chess = new Chess();
    const learner = l.side === "w" ? 0 : 1;
    const moves = l.moves.map((m, i) => {
      const mv = chess.move(m.san);
      const out = { san: m.san, uci: m.uci };
      const comment = t(m.comment);
      if (comment) out.comment = comment;
      if (i % 2 === learner) Object.assign(out, autoHints(mv));
      return out;
    });
    const lesson = {
      id: l.id,
      title: t(l.title),
      goal: t(l.goal) ?? "",
      side: l.side,
      drillStartPly: 0,
      weight: 0,
      moves,
    };
    const chapter = t(l.chapter);
    if (chapter) lesson.chapter = chapter;
    const intro = t(l.intro);
    if (intro) lesson.intro = intro;
    if (TAG[l.kind]) lesson.tag = TAG[l.kind];
    lesson.drillStartPly = drillStart(lesson, lessons);
    lessons.push(lesson);
  }
  const course = {
    id: `${prefix}-${c.slug}`,
    title: TITLE_OVERRIDE[c.slug] ?? t(c.title),
    sub: t(c.summary) ?? "",
    side: sideOf(lessons),
    source: c.source,
    lessons,
  };
  // Suchbegriffe: englischer Originalname und ECO-Codes
  course.aliases = [c.title, c.slug.replace(/-/g, " "), c.eco]
    .flat()
    .filter(Boolean)
    .join(" | ");
  const description = t(c.description);
  if (description) course.description = description;
  const ideas = (c.ideas ?? []).map(t).filter(Boolean);
  if (ideas.length) course.ideas = ideas;
  return course;
});

if (missing.size) {
  console.error(
    `Übersetzung fehlt für ${missing.size} Texte, z. B.:`,
    [...missing].slice(0, 5)
  );
  process.exit(1);
}

// Weiß zuerst, dann Schwarz, dann gemischte Kurse
const order = { w: 0, b: 1, both: 2 };
const all = [...importedCourses, ...coachCourses];
const out = all
  .map((c, i) => ({ c, i }))
  .sort((a, b) => order[a.c.side] - order[b.c.side] || a.i - b.i)
  .map(({ c }) => c);

const ids = new Set();
for (const c of out)
  for (const l of [c, ...c.lessons]) {
    if (ids.has(l.id)) throw new Error(`Doppelte ID: ${l.id}`);
    ids.add(l.id);
  }

writeFileSync(
  new URL("../src/data/openingCourses.json", import.meta.url),
  JSON.stringify(out) + "\n"
);
const lessons = out.reduce((n, c) => n + c.lessons.length, 0);
console.log(`${out.length} Kurse, ${lessons} Lektionen`);
for (const c of out)
  console.log(c.side.padEnd(4), c.id.padEnd(34), c.lessons.length);
