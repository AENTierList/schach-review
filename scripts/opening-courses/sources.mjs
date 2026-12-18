// Liest OpenRep (PGN, CC BY-SA 4.0) und Opening Gym (JSON-Baum, MIT) in ein
// gemeinsames Format: { source, id, title, side, summary, lessons: [{ id,
// title, goal, side, moves: [{ san, uci, comment? }] }] }. Texte bleiben hier
// englisch; die Übersetzung passiert in build-opening-courses.mjs.
import { readFileSync, readdirSync } from "node:fs";
import { Chess } from "chess.js";

const here = (p) => new URL(p, import.meta.url);

/** Pfeil-/Feld-Markierungen aus Kommentaren entfernen */
export const cleanComment = (c) =>
  c
    .replace(/\[%[a-z]+[^\]]*\]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const splitGames = (text) =>
  text
    .split(/\n\s*\n(?=\[Title )/)
    .map((g) => g.trim())
    .filter((g) => g.startsWith("[Title"));

const parsePgnLine = (raw, where) => {
  const headers = {};
  for (const m of raw.matchAll(/^\[(\w+) "([^"]*)"\]$/gm)) headers[m[1]] = m[2];
  const body = raw.replace(/^\[.*\]$/gm, "").trim();
  const chess = new Chess();
  const moves = [];
  let intro;
  const tokens = body.matchAll(/\{([^}]*)\}|(\d+\.(?:\.\.)?)|([^\s{}]+)/g);
  for (const t of tokens) {
    if (t[1] !== undefined) {
      const c = cleanComment(t[1]);
      if (!c) continue;
      const last = moves[moves.length - 1];
      if (last) last.comment = last.comment ? `${last.comment} ${c}` : c;
      else intro = c;
    } else if (t[2] !== undefined) continue;
    else {
      const tok = t[3];
      if (["*", "1-0", "0-1", "1/2-1/2"].includes(tok)) continue;
      if (/^\$\d+$/.test(tok)) continue;
      const san = tok.replace(/[?!]+$/, "");
      let m;
      try {
        m = chess.move(san);
      } catch {
        throw new Error(`Ungültiger Zug ${tok} in ${where} (${headers.Title})`);
      }
      moves.push({ san: m.san, uci: m.from + m.to + (m.promotion ?? "") });
    }
  }
  return { headers, intro, moves };
};

export const loadOpenRep = () => {
  const dir = here("./openrep/");
  const out = [];
  for (const slug of readdirSync(dir)) {
    let meta;
    try {
      meta = JSON.parse(
        readFileSync(new URL(`${slug}/course.json`, dir), "utf8")
      );
    } catch {
      continue;
    }
    const lessons = [];
    for (const ch of meta.chapters) {
      const text = readFileSync(new URL(`${slug}/${ch.file}`, dir), "utf8");
      const chSide = (ch.side ?? meta.side) === "black" ? "b" : "w";
      for (const g of splitGames(text)) {
        const { headers, intro, moves } = parsePgnLine(g, `${slug}/${ch.file}`);
        lessons.push({
          id: `or-${slug}-${headers.Id}`,
          title: headers.Title,
          goal: headers.Summary ?? "",
          intro,
          chapter: ch.title,
          kind: headers.Kind ?? "main",
          side: chSide,
          moves,
        });
      }
    }
    out.push({
      source: "openrep",
      slug,
      title: meta.title,
      side: meta.side,
      level: meta.level,
      eco: meta.eco,
      summary: meta.tagline,
      description: meta.description,
      lessons,
    });
  }
  return out;
};

export const loadOpeningGym = () => {
  const data = JSON.parse(
    readFileSync(here("./opening-gym/courses.json"), "utf8")
  );
  return data.map((c) => {
    const side = c.side === "black" ? "b" : "w";
    const lessons = c.lines.map((l) => {
      const chess = new Chess();
      const moves = [];
      let nodes = c.tree;
      for (const san of l.sans) {
        const node = nodes?.find((n) => n.san === san);
        const m = chess.move(san);
        const mv = { san: m.san, uci: m.from + m.to + (m.promotion ?? "") };
        if (node?.note) mv.comment = node.note;
        moves.push(mv);
        nodes = node?.children;
      }
      // Kurse für „beide Farben“ (Fallen): Du spielst die Seite, die mit dem
      // letzten Zug gewinnt – in Opening Gym sind dort alle Züge „trainiert“.
      const lineSide =
        c.side === "both" ? (l.sans.length % 2 === 1 ? "w" : "b") : side;
      return {
        id: `og-${c.id}-${l.id}`,
        title: l.name,
        goal: "",
        kind: l.kind,
        side: lineSide,
        moves,
      };
    });
    return {
      source: "opening-gym",
      slug: c.id,
      title: c.title,
      side: c.side,
      level: c.level,
      eco: c.eco,
      summary: c.summary,
      ideas: c.ideas,
      lessons,
    };
  });
};
