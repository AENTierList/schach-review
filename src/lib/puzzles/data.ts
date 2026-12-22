/**
 * Puzzles aus der offenen Lichess-Datenbank (CC0), vorbereitet durch
 * scripts/build-puzzles.mjs. Geladen wird immer nur die gerade nötige Datei.
 */
import { Chess } from "chess.js";
import { decodeThemes, encodeThemes } from "./themes";

export type Color = "w" | "b";

export interface Puzzle {
  id: string;
  /** Stellung VOR dem Gegnerzug `moves[0]` */
  fen: string;
  moves: string[];
  rating: number;
  themes: string[];
  opening: string;
  /** Lichess-Partie, z. B. "787zsVup/black#48" */
  game: string;
  plays: number;
}

interface BandSet {
  n: number;
  /** Wertungsband (hunderter) → Anzahl Dateien */
  bands: Record<string, number>;
}

export interface PuzzleIndex {
  total: number;
  unique: number;
  mix: BandSet;
  themes: Record<string, BandSet>;
  openings: Record<string, BandSet & { v: Record<string, number> }>;
}

/** Woraus die nächste Aufgabe kommt; beides leer = bunte Mischung */
export interface Angle {
  theme?: string;
  opening?: string;
}

export const playerColor = (p: Puzzle): Color =>
  p.fen.split(" ")[1] === "w" ? "b" : "w";

export const parseRow = (row: string): Puzzle | null => {
  const c = row.split("|");
  if (c.length < 8) return null;
  return {
    id: c[0],
    fen: `${c[1]} 0 1`,
    moves: c[2].split(" "),
    rating: Number(c[3]),
    themes: decodeThemes(c[4]),
    opening: c[5],
    game: c[6],
    plays: Number(c[7]),
  };
};

export const toRow = (p: Puzzle): string =>
  [
    p.id,
    p.fen.split(" ").slice(0, 4).join(" "),
    p.moves.join(" "),
    p.rating,
    encodeThemes(p.themes),
    p.opening,
    p.game,
    p.plays,
  ].join("|");

const cache = new Map<string, Promise<unknown>>();
const load = <T>(path: string, read: (r: Response) => Promise<T>) => {
  const hit = cache.get(path);
  if (hit) return hit as Promise<T>;
  const p = fetch(`/puzzles/${path}`).then((r) => {
    if (!r.ok) throw new Error(`puzzles/${path}: ${r.status}`);
    return read(r);
  });
  cache.set(path, p);
  // Fehlschläge nicht merken, damit ein neuer Versuch möglich ist
  p.catch(() => cache.delete(path));
  return p;
};

export const loadIndex = () =>
  load("index.json", (r) => r.json() as Promise<PuzzleIndex>);

const loadFile = (path: string) =>
  load(path, async (r) =>
    (await r.text()).split("\n").flatMap((l) => parseRow(l) ?? [])
  );

const slug = (tag: string) => tag.replace(/[^A-Za-z0-9_-]/g, "");

/** Reproduzierbarer Zufall – gleicher Startwert, gleiche Aufgaben (Rennen) */
export const rng = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const shuffle = <T>(xs: T[], random: () => number): T[] => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const resolve = (
  index: PuzzleIndex,
  { theme, opening }: Angle
): { dir: string; set: BandSet } | { file: string } | null => {
  if (theme) {
    const set = index.themes[theme];
    return set ? { dir: `t/${theme}`, set } : null;
  }
  if (opening) {
    const set = index.openings[opening];
    if (set) return { dir: `o/${slug(opening)}`, set };
    const known = Object.values(index.openings).some((f) => f.v[opening]);
    return known ? { file: `v/${slug(opening)}.txt` } : null;
  }
  return { dir: "mix", set: index.mix };
};

export interface PickOptions {
  angle: Angle;
  /** gewünschte Schwierigkeit */
  target: number;
  seen: Set<string>;
  color?: Color | null;
  random?: () => number;
}

/** Nächste passende Aufgabe: ungelöst, richtige Farbe, möglichst nah an `target`. */
export const pickPuzzle = async ({
  angle,
  target,
  seen,
  color,
  random = Math.random,
}: PickOptions): Promise<Puzzle | null> => {
  const src = resolve(await loadIndex(), angle);
  if (!src) return null;
  const fits = (p: Puzzle) => !color || playerColor(p) === color;
  const choose = (list: Puzzle[], pool: number) => {
    const near = [...list]
      .sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target))
      .slice(0, pool);
    return near[Math.floor(random() * near.length)] ?? null;
  };

  let fallback: Puzzle | null = null;
  if ("file" in src) {
    const all = (await loadFile(src.file)).filter(fits);
    return choose(
      all.some((p) => !seen.has(p.id))
        ? all.filter((p) => !seen.has(p.id))
        : all,
      12
    );
  }
  const bands = Object.keys(src.set.bands)
    .map(Number)
    .sort(
      (a, b) =>
        Math.abs(a + 0.5 - target / 100) - Math.abs(b + 0.5 - target / 100)
    );
  for (const b of bands) {
    const files = shuffle([...Array(src.set.bands[b]).keys()], random);
    for (const i of files) {
      const all = (await loadFile(`${src.dir}/${b}-${i}.txt`)).filter(fits);
      const hit = choose(
        all.filter((p) => !seen.has(p.id)),
        40
      );
      if (hit) return hit;
      fallback ??= choose(all, 40);
    }
  }
  return fallback;
};

/** Wertungsstufen und Anzahl wie bei Lichess Puzzle Storm / Streak */
const STORM_STEPS: [number, number][] = [
  [1050, 7],
  [1150, 7],
  [1300, 8],
  [1450, 9],
  [1600, 10],
  [1750, 11],
  [1900, 13],
  [2050, 15],
  [2199, 17],
  [2349, 19],
  [2499, 21],
];
const STREAK_STEPS: [number, number][] = [
  [1050, 3],
  [1150, 4],
  [1300, 5],
  [1450, 6],
  [1600, 7],
  [1750, 8],
  [1900, 10],
  [2050, 13],
  [2199, 15],
  [2349, 17],
  [2499, 19],
  [2649, 21],
  [2799, 21],
];

/** Immer schwerer werdende Serie; gleicher `seed` → gleiche Aufgaben. */
export const buildRun = async (
  kind: "storm" | "streak",
  seed: number
): Promise<Puzzle[]> => {
  const index = await loadIndex();
  const random = rng(seed);
  const color: Color = random() < 0.5 ? "w" : "b";
  // Zufall vorab ziehen: die Reihenfolge der Downloads darf nichts ändern
  const steps = (kind === "storm" ? STORM_STEPS : STREAK_STEPS).map(
    ([rating, n]) => {
      const b = Math.floor(rating / 100);
      return { b, n, file: Math.floor(random() * index.mix.bands[b]) };
    }
  );
  const files = await Promise.all(
    steps.map((s) => loadFile(`mix/${s.b}-${s.file}.txt`))
  );
  return steps.flatMap((s, i) =>
    shuffle(
      files[i].filter((p) => kind === "streak" || playerColor(p) === color),
      random
    )
      .slice(0, s.n)
      .sort((a, b) => a.rating - b.rating)
  );
};

/** Antwort der Lichess-API (/api/puzzle/daily, /api/puzzle/{id}) → Puzzle */
export const fromLichess = (d: {
  game: { id: string; pgn: string };
  puzzle: {
    id: string;
    rating: number;
    plays: number;
    solution: string[];
    themes: string[];
    initialPly: number;
  };
}): Puzzle => {
  const c = new Chess();
  for (const san of d.game.pgn.split(" ")) c.move(san);
  const last = c.history({ verbose: true }).at(-1)!;
  return {
    id: d.puzzle.id,
    fen: last.before,
    moves: [last.from + last.to + (last.promotion ?? ""), ...d.puzzle.solution],
    rating: Math.round(d.puzzle.rating),
    themes: d.puzzle.themes,
    opening: "",
    game: `${d.game.id}${last.color === "w" ? "/black" : ""}#${d.puzzle.initialPly + 1}`,
    plays: d.puzzle.plays,
  };
};

const lichess = async (path: string) => {
  const r = await fetch(`https://lichess.org/api/puzzle/${path}`);
  if (!r.ok) throw new Error(`lichess: ${r.status}`);
  return fromLichess(await r.json());
};

export const loadPuzzleById = (id: string) => {
  if (!/^[A-Za-z0-9]{5}$/.test(id)) return Promise.reject(new Error("id"));
  return lichess(id);
};

/** Puzzle des Tages von Lichess; ohne Verbindung dorthin eines aus dem Archiv. */
export const loadDaily = async (nowMs = Date.now()): Promise<Puzzle> => {
  try {
    return await lichess("daily");
  } catch {
    const rows = await load("daily.txt", async (r) =>
      (await r.text()).split("\n")
    );
    const row = rows[Math.floor(nowMs / 86400_000) % rows.length];
    const p = parseRow(row.slice(row.indexOf("|") + 1));
    if (!p) throw new Error("daily");
    return p;
  }
};

/** Zug prüfen: richtig ist der Lösungszug – oder jedes Matt. */
export const checkMove = (
  puzzle: Puzzle,
  ply: number,
  fen: string,
  move: { from: string; to: string; promotion?: string }
) => {
  const c = new Chess(fen);
  let m;
  try {
    m = c.move(move);
  } catch {
    return null;
  }
  const uci = m.from + m.to + (m.promotion ?? "");
  const mate = c.isCheckmate();
  const ok = uci === puzzle.moves[ply] || mate;
  return {
    ok,
    done: ok && (mate || ply >= puzzle.moves.length - 1),
    fen: c.fen(),
    move: m,
    uci,
  };
};
