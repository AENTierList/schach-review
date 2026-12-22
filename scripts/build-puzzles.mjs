/**
 * Baut die Puzzle-Dateien aus der offenen Lichess-Puzzle-Datenbank (CC0).
 *
 *   curl -O https://database.lichess.org/lichess_db_puzzle.csv.zst
 *   node scripts/build-puzzles.mjs lichess_db_puzzle.csv.zst
 *
 * Ergebnis in public/puzzles/: je Thema bzw. Eröffnung und 100er-Wertungsband
 * Textdateien mit bis zu ROWS Aufgaben, dazu index.json. Die App lädt immer
 * nur die eine Datei, die sie gerade braucht.
 *
 * Zeile: id|FEN (4 Felder)|Züge (UCI)|Wertung|Themen-Codes|Eröffnung|Partie|gespielt
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import zlib from "node:zlib";

const src = process.argv[2];
if (!src) throw new Error("Pfad zur lichess_db_puzzle.csv.zst fehlt");
const OUT = path.join(import.meta.dirname, "../public/puzzles");
const THEMES = JSON.parse(
  fs.readFileSync(
    path.join(import.meta.dirname, "../src/data/puzzleThemes.json"),
    "utf8"
  )
).flatMap((c) => c.themes);

const ROWS = 200;
const MIX_FILES = 12;
const THEME_FILES = 2;
const FAMILY_ROWS = 200; // je Eröffnungsfamilie und Band
const VARIATION_ROWS = 200; // je Variante, alle Wertungen
const MIN_OPENING = 100;

const CODE = new Map(THEMES.map((t) => [t.key, t.code]));
const band = (r) => Math.max(4, Math.min(30, Math.floor(r / 100)));

/** Stabiler Zufallswert aus der Puzzle-ID */
const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++)
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
};

/** Behält je Eimer die `max` Zeilen mit dem kleinsten Schlüssel (Güte, dann Zufall). */
class Buckets {
  map = new Map();
  add(key, max, score, row) {
    let b = this.map.get(key);
    if (!b) this.map.set(key, (b = { max, rows: [], cut: Infinity }));
    if (score >= b.cut) return;
    b.rows.push([score, row]);
    if (b.rows.length >= max * 2) this.trim(b);
  }
  trim(b) {
    b.rows.sort((x, y) => x[0] - y[0]);
    if (b.rows.length > b.max) {
      b.rows.length = b.max;
      b.cut = b.rows[b.max - 1][0];
    }
  }
  take(key) {
    const b = this.map.get(key);
    if (!b) return [];
    this.trim(b);
    return b.rows.map((r) => r[1]);
  }
}

const buckets = new Buckets();
const counts = {};
const openingCounts = new Map();
const daily = [];
let total = 0;

const input = fs.createReadStream(src);
const rl = readline.createInterface({
  input: src.endsWith(".zst") ? input.pipe(zlib.createZstdDecompress()) : input,
  crlfDelay: Infinity,
});

for await (const line of rl) {
  if (line.startsWith("PuzzleId")) continue;
  const c = line.split(",");
  if (c.length < 9) continue;
  const [id, fen, moves, r, rd, pop, plays, themeText, url, openings, day] = c;
  total++;
  const rating = +r;
  const themes = themeText.split(" ").filter((t) => CODE.has(t));
  const tags = openings ? openings.split(" ") : [];
  for (const t of themes) counts[t] = (counts[t] ?? 0) + 1;
  for (const o of tags) openingCounts.set(o, (openingCounts.get(o) ?? 0) + 1);

  // Güte: beliebte, oft gespielte Aufgaben mit stabiler Wertung zuerst
  const tier =
    +pop >= 90 && +plays >= 1000 && +rd <= 85
      ? 0
      : +pop >= 80 && +plays >= 200 && +rd <= 100
        ? 1
        : +pop >= 60 && +plays >= 50 && +rd <= 120
          ? 2
          : 9;
  const game = url.replace("https://lichess.org/", "");
  const row = [
    id,
    fen.split(" ").slice(0, 4).join(" "),
    moves,
    rating,
    themes.map((t) => CODE.get(t)).join(""),
    tags.at(-1) ?? "",
    game,
    plays,
  ].join("|");
  if (day) daily.push(`${day}|${row}`);
  if (tier === 9) continue;

  const b = band(rating);
  // je Ziel anders gemischt, damit sich Themen möglichst wenig überschneiden
  const score = (salt) => tier + hash(id + salt);
  buckets.add(`mix/${b}`, MIX_FILES * ROWS, score("mix"), row);
  for (const t of themes)
    buckets.add(`t/${t}/${b}`, THEME_FILES * ROWS, score(t), row);
  tags.forEach((o) => {
    const isFamily = !tags.some((x) => x !== o && o.startsWith(`${x}_`));
    if (isFamily) buckets.add(`f/${o}/${b}`, FAMILY_ROWS, score(o), row);
    else buckets.add(`v/${o}`, VARIATION_ROWS, score(o), row);
  });
}

fs.rmSync(OUT, { recursive: true, force: true });
const unique = new Set();
let files = 0;
let bytes = 0;
const write = (name, rows) => {
  const file = path.join(OUT, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const text = rows.join("\n");
  fs.writeFileSync(file, text);
  files++;
  bytes += text.length;
  for (const r of rows) unique.add(r.slice(0, r.indexOf("|")));
};
const chunks = (rows) =>
  Array.from({ length: Math.ceil(rows.length / ROWS) }, (_, i) =>
    rows.slice(i * ROWS, (i + 1) * ROWS)
  );
/** Schreibt alle Bänder; n = Aufgaben, die wirklich in der App liegen */
const bands = (key, dir) => {
  const out = {};
  let n = 0;
  for (let b = 4; b <= 30; b++) {
    const parts = chunks(buckets.take(`${key}/${b}`));
    parts.forEach((rows, i) => write(`${dir}/${b}-${i}.txt`, rows));
    if (parts.length) out[b] = parts.length;
    n += parts.flat().length;
  }
  return { n, bands: out };
};

const index = { total, mix: bands("mix", "mix") };
index.themes = Object.fromEntries(
  THEMES.filter((t) => counts[t.key]).map((t) => [
    t.key,
    bands(`t/${t.key}`, `t/${t.key}`),
  ])
);

const families = {};
const isFamily = (o) =>
  buckets.map.size &&
  [...Array(27)].some((_, i) => buckets.map.has(`f/${o}/${i + 4}`));
const slug = (o) => o.replace(/[^A-Za-z0-9_-]/g, "");
for (const [o, n] of [...openingCounts].sort((a, b) => b[1] - a[1])) {
  if (n < MIN_OPENING || !isFamily(o)) continue;
  families[o] = { ...bands(`f/${o}`, `o/${slug(o)}`), v: {} };
}
for (const [o, n] of [...openingCounts].sort((a, b) => b[1] - a[1])) {
  if (n < MIN_OPENING || !buckets.map.has(`v/${o}`)) continue;
  const fam = Object.keys(families).find((f) => o.startsWith(`${f}_`));
  if (!fam) continue;
  const rows = buckets.take(`v/${o}`);
  if (rows.length < 20) continue;
  write(`v/${slug(o)}.txt`, rows);
  families[fam].v[o] = rows.length;
}
index.openings = families;

daily.sort();
write("daily.txt", daily);
index.unique = unique.size;
fs.writeFileSync(path.join(OUT, "index.json"), JSON.stringify(index));
console.log({
  total,
  unique: unique.size,
  files,
  MB: bytes / 1e6,
  daily: daily.length,
  families: Object.keys(families).length,
});
