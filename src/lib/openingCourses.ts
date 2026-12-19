/**
 * Eröffnungskurse aus chess-opening-coach (MIT), OpenRep (CC BY-SA 4.0) und
 * Opening Gym (MIT) – siehe scripts/opening-courses. Deutsch kommt aus
 * openingCourses.json, Englisch als Überlagerung aus openingCourses.en.json
 * (OpenRep/Opening Gym im Original, chess-opening-coach übersetzt).
 * Der Fortschritt liegt nur auf dem Gerät.
 */
import { Chess, Color } from "chess.js";
import data from "@/data/openingCourses.json";
import dataEn from "@/data/openingCourses.en.json";
import { isEnglish } from "@/lib/i18n";
import { buildMasterclass, MASTERCLASS_DATA } from "@/lib/masterclasses";

export interface CourseMove {
  san: string;
  uci: string;
  comment?: string;
  hint1?: string;
  hint2?: string;
  /** Bewertungszeichen aus der Studie („!?“, „?!“, „ ±“ …) */
  nag?: string;
  /** Studienpfeile nach diesem Zug, z. B. „Gf4h6“ (Farbe + von + nach) */
  arrows?: string[];
  /** Markierte Felder nach diesem Zug, z. B. „Rd5“ */
  squares?: string[];
}

export interface Lesson {
  id: string;
  title: string;
  goal: string;
  eco?: string;
  side: Color;
  /** Bis hierhin werden die Züge vorgespielt */
  drillStartPly: number;
  category?: string;
  weight: number;
  /** Kapitel innerhalb des Kurses (OpenRep) */
  chapter?: string;
  /** Einleitung vor dem ersten Zug */
  intro?: string;
  /** „Falle“, „Warnung“ oder „Nebenvariante“ */
  tag?: string;
  moves: CourseMove[];
}

export type CourseSide = "w" | "b" | "both";

export type CourseSource = "coach" | "openrep" | "opening-gym" | "masterclass";

/** basic = Eröffnungskurse für alle, advanced = komplette Masterclasses */
export type CourseLevel = "basic" | "advanced";

export const COURSE_LEVELS: CourseLevel[] = ["basic", "advanced"];

/** opening = ein System/eine Eröffnung, repertoire = Komplettlösung für eine Farbe */
export type CourseKind = "opening" | "repertoire" | "principles" | "traps";

/** Basic-Kurse, die keine Eröffnung im eigentlichen Sinn sind */
const KIND_BY_ID: Record<string, CourseKind> = {
  "og-opening-principles": "principles",
  "og-opening-principles-black": "principles",
  "or-punish-bad-moves": "traps",
  "og-opening-traps": "traps",
};

export interface Course {
  id: string;
  title: string;
  sub: string;
  /** Mit welcher Farbe du in diesem Kurs spielst */
  side: CourseSide;
  source: CourseSource;
  /** Fehlt = "basic" */
  level?: CourseLevel;
  /** Fehlt = "opening" */
  kind?: CourseKind;
  description?: string;
  /** Kernideen als Stichpunkte */
  ideas?: string[];
  /** Zusätzliche Suchbegriffe (englischer Name, ECO) */
  aliases?: string;
  lessons: Lesson[];
}

/** Zug-Texte: 0 = keine, sonst [Kommentar, Tipp 1, Tipp 2] (0 = fehlt) */
type MoveTextsEn = 0 | (string | 0)[];

interface LessonEn {
  t: string;
  g: string;
  c?: string;
  n?: string;
  tag?: string;
  m: MoveTextsEn[];
}

interface CourseEn {
  t: string;
  s: string;
  d?: string;
  i?: string[];
  l: Record<string, LessonEn>;
}

/** Englische Texte über die deutschen Kurse legen (Züge bleiben gleich) */
export const toEnglish = (
  courses: Course[],
  en: Record<string, CourseEn>
): Course[] =>
  courses.map((c) => {
    const e = en[c.id];
    if (!e) return c;
    return {
      ...c,
      title: e.t,
      sub: e.s,
      description: e.d,
      ideas: e.i,
      // deutsche Titel bleiben suchbar
      aliases: [c.aliases, c.title].filter(Boolean).join(" | "),
      lessons: c.lessons.map((l) => {
        const el = e.l[l.id];
        if (!el) return l;
        return {
          ...l,
          title: el.t,
          goal: el.g,
          chapter: el.c,
          intro: el.n,
          tag: el.tag,
          moves: l.moves.map((m, i) => {
            const t = el.m[i] || [];
            const out: CourseMove = { san: m.san, uci: m.uci };
            if (t[0]) out.comment = t[0];
            if (t[1]) out.hint1 = t[1];
            if (t[2]) out.hint2 = t[2];
            return out;
          }),
        };
      }),
    };
  });

const SIDE_ORDER: Record<CourseSide, number> = { w: 0, b: 1, both: 2 };

/** Basic-Kurse plus Masterclasses, nach Farbe sortiert (Weiß, Schwarz, beide) */
export const COURSES: Course[] = [
  ...(isEnglish()
    ? toEnglish(data as Course[], dataEn as Record<string, CourseEn>)
    : (data as Course[])),
  ...MASTERCLASS_DATA.map((d) => buildMasterclass(d, isEnglish())),
].sort((a, b) => SIDE_ORDER[a.side] - SIDE_ORDER[b.side]);

export const courseLevel = (c: Course): CourseLevel => c.level ?? "basic";

export const courseKind = (c: Course): CourseKind =>
  c.kind ?? KIND_BY_ID[c.id] ?? "opening";

const LEVEL_KEY = "openingLevel";

export const loadCourseLevel = (): CourseLevel => {
  try {
    return localStorage.getItem(LEVEL_KEY) === "advanced"
      ? "advanced"
      : "basic";
  } catch {
    return "basic";
  }
};

export const saveCourseLevel = (level: CourseLevel) => {
  try {
    localStorage.setItem(LEVEL_KEY, level);
  } catch {
    // privater Modus o. Ä.: dann eben nur für diese Sitzung
  }
};

export const findLesson = (id: string | undefined) => {
  for (const course of COURSES) {
    const index = course.lessons.findIndex((l) => l.id === id);
    if (index >= 0) return { course, lesson: course.lessons[index], index };
  }
  return null;
};

/** Stellung nach `ply` Halbzügen der Lektion */
export const fenAt = (lesson: Lesson, ply: number): string => {
  const c = new Chess();
  for (const m of lesson.moves.slice(0, ply)) c.move(m.san);
  return c.fen();
};

/** Muss der Lernende diesen Halbzug selbst finden? */
export const isLearnerMove = (lesson: Lesson, ply: number) =>
  ply >= lesson.drillStartPly && (ply % 2 === 0 ? "w" : "b") === lesson.side;

/** Halbzug in SAN mit Zugnummer: „3. Bc4“ / „3… Bc5“ */
export const numberedSan = (ply: number, san: string) =>
  `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? "." : "…"} ${san}`;

// --- Suche ----------------------------------------------------------------

/** Kleinbuchstaben, ohne Akzente/Umlaut-Punkte, „ß“ → „ss“ */
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9.+#=]+/g, " ")
    .trim();

export interface CourseMatch {
  course: Course;
  /** Lektionen, deren Titel passt (leer, wenn der Kurs selbst passt) */
  lessons: Lesson[];
}

/** Kurse und Lektionen zu einem Suchtext; alle Wörter müssen vorkommen */
export const searchCourses = (query: string): CourseMatch[] => {
  const words = normalize(query).split(" ").filter(Boolean);
  if (!words.length) return [];
  const hit = (text: string) => {
    const t = normalize(text);
    return words.every((w) => t.includes(w));
  };
  const out: CourseMatch[] = [];
  for (const course of COURSES) {
    const courseText = [
      course.title,
      course.sub,
      course.description ?? "",
      course.aliases ?? "",
    ].join(" ");
    const lessons = course.lessons.filter((l) =>
      hit(`${l.title} ${l.chapter ?? ""} ${l.eco ?? ""} ${courseText}`)
    );
    if (hit(courseText)) out.push({ course, lessons: [] });
    else if (lessons.length) out.push({ course, lessons });
  }
  return out;
};

// --- Fortschritt -----------------------------------------------------------

const KEY = "openingProgress";

export interface LessonProgress {
  /** wie oft fehlerfrei bzw. insgesamt abgeschlossen */
  perfect: number;
  done: number;
  lastMistakes: number;
  at: number;
}

export type ProgressMap = Record<string, LessonProgress>;

export const loadCourseProgress = (): ProgressMap => {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as ProgressMap;
  } catch {
    return {};
  }
};

export const saveLessonResult = (id: string, mistakes: number) => {
  const all = loadCourseProgress();
  const prev = all[id] ?? { perfect: 0, done: 0, lastMistakes: 0, at: 0 };
  all[id] = {
    perfect: prev.perfect + (mistakes === 0 ? 1 : 0),
    done: prev.done + 1,
    lastMistakes: mistakes,
    at: Date.now(),
  };
  localStorage.setItem(KEY, JSON.stringify(all));
  return all;
};

/** Nächste Lektion, die noch nicht fehlerfrei gelöst ist */
export const nextLesson = (course: Course, progress: ProgressMap) =>
  course.lessons.find((l) => !progress[l.id]?.perfect) ?? course.lessons[0];
