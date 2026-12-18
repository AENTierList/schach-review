// Wandelt die Eröffnungskurse (PGN mit Kommentaren und Tipps) in JSON für die App um.
import { readFileSync, writeFileSync } from "node:fs";
import { Chess } from "chess.js";

const COURSES = [
  { id: "italienisch", file: "italian.pgn", title: "Italienisch", sub: "1. e4 e5 2. Sf3 Sc6 3. Lc4 – der klassische Aufbau mit Weiß" },
  { id: "sizilianisch", file: "sicilian.pgn", title: "Gegen Sizilianisch", sub: "1. e4 c5 – mit d4 das Zentrum öffnen" },
  { id: "franzoesisch", file: "french.pgn", title: "Gegen Französisch", sub: "1. e4 e6 – Vorstoßvariante mit e5" },
  { id: "caro-kann", file: "caro-kann.pgn", title: "Gegen Caro-Kann", sub: "1. e4 c6 – Vorstoßvariante mit e5" },
];

const parseGames = (text) =>
  text.split(/\n(?=\[Event )/).map((g) => g.trim()).filter(Boolean);

const parseGame = (raw) => {
  const headers = {};
  for (const m of raw.matchAll(/^\[(\w+) "([^"]*)"\]$/gm)) headers[m[1]] = m[2];
  const body = raw.replace(/^\[.*\]$/gm, "").trim();
  const tokens = [...body.matchAll(/\{([^}]*)\}|(\d+\.(?:\.\.)?)|([^\s{}]+)/g)];
  const chess = new Chess();
  const moves = [];
  for (const t of tokens) {
    if (t[1] !== undefined) {
      const last = moves[moves.length - 1];
      if (!last) throw new Error(`Kommentar vor dem ersten Zug: ${headers.LessonId}`);
      let c = t[1];
      const h1 = c.match(/\[%hint1 ([^\]]*)\]/);
      const h2 = c.match(/\[%hint2 ([^\]]*)\]/);
      c = c.replace(/\[%hint[12] [^\]]*\]/g, "").replace(/\s+/g, " ").trim();
      last.comment = c;
      if (h1) last.hint1 = h1[1].trim();
      if (h2) last.hint2 = h2[1].trim();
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
    title: headers.LessonTitle,
    goal: headers.LessonGoal,
    eco: headers.ECO,
    side: headers.TrainingSide === "Black" ? "b" : "w",
    drillStartPly: Number(headers.DrillStartPly) || 0,
    category: headers.OpponentCategory,
    weight: Number(headers.RealisticWeight) || 0,
    moves,
  };
};

const out = COURSES.map((c) => {
  const text = readFileSync(new URL(`./opening-courses/${c.file}`, import.meta.url), "utf8");
  const lessons = parseGames(text).map(parseGame);
  return { id: c.id, title: c.title, sub: c.sub, lessons };
});
writeFileSync(
  new URL("../src/data/openingCourses.json", import.meta.url),
  JSON.stringify(out, null, 1) + "\n"
);
for (const c of out)
  console.log(c.id, c.lessons.length, "Lektionen,", c.lessons.reduce((n, l) => n + l.moves.length, 0), "Züge");
