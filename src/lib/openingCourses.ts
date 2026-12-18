/**
 * Eröffnungskurse aus chess-opening-coach (MIT), OpenRep (CC BY-SA 4.0) und
 * Opening Gym (MIT), ins Deutsche übersetzt – siehe scripts/opening-courses.
 * Der Fortschritt liegt nur auf dem Gerät.
 */
import { Chess, Color } from "chess.js";
import data from "@/data/openingCourses.json";

export interface CourseMove {
  san: string;
  uci: string;
  comment?: string;
  hint1?: string;
  hint2?: string;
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

export type CourseSource = "coach" | "openrep" | "opening-gym";

export interface Course {
  id: string;
  title: string;
  sub: string;
  /** Mit welcher Farbe du in diesem Kurs spielst */
  side: CourseSide;
  source: CourseSource;
  description?: string;
  /** Kernideen als Stichpunkte */
  ideas?: string[];
  /** Zusätzliche Suchbegriffe (englischer Name, ECO) */
  aliases?: string;
  lessons: Lesson[];
}

export const COURSES = data as Course[];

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
