/**
 * „Lernen aus deinen Fehlern“: eigene Fehler als Übungsstellungen mit Wiederholung
 * nach Lernkurve (Leitner-Kästen). Fortschritt liegt auf dem Gerät und
 * wird mit dem Konto abgeglichen (userData.ts).
 */
import { StatsEntry, TrainingItem } from "./api";

const KEY = "training:v1";
/** Abstand bis zur nächsten Wiederholung je Kasten (Tage) */
export const BOX_DAYS = [0, 1, 3, 7, 16, 35];
const DAY = 86400_000;

export interface TrainingProgress {
  box: number;
  due: number;
  solved: number;
  failed: number;
  last: number;
}

export type ProgressMap = Record<string, TrainingProgress>;

export const loadProgress = (): ProgressMap => {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as ProgressMap;
  } catch {
    return {};
  }
};

const saveProgress = (p: ProgressMap) =>
  localStorage.setItem(KEY, JSON.stringify(p));

export const allTrainingItems = (entries: StatsEntry[]): TrainingItem[] =>
  entries
    .flatMap((e) => e.summary?.ext?.mistakes ?? [])
    .filter((m) => m.fen && m.best);

/** Ergebnis eintragen: richtig → nächster Kasten, falsch → zurück auf Anfang. */
export const recordAnswer = (
  id: string,
  correct: boolean,
  nowMs = Date.now()
): TrainingProgress => {
  const all = loadProgress();
  const prev = all[id] ?? { box: 0, due: 0, solved: 0, failed: 0, last: 0 };
  const box = correct ? Math.min(prev.box + 1, BOX_DAYS.length - 1) : 0;
  const next: TrainingProgress = {
    box,
    // Falsch → in 10 Minuten nochmal; richtig → nach Kasten-Abstand
    due: correct ? nowMs + BOX_DAYS[box] * DAY : nowMs + 10 * 60_000,
    solved: prev.solved + (correct ? 1 : 0),
    failed: prev.failed + (correct ? 0 : 1),
    last: nowMs,
  };
  all[id] = next;
  saveProgress(all);
  return next;
};

/**
 * Reihenfolge: fällige zuerst (oft falsch gelöste vorne), dann neue (Patzer vor Fehlern),
 * danach nichts – nicht fällige bleiben bis zu ihrem Termin liegen.
 */
export const dueQueue = (
  items: TrainingItem[],
  progress: ProgressMap,
  nowMs = Date.now()
): TrainingItem[] => {
  const weight = (cls: string) =>
    cls === "blunder" ? 0 : cls === "miss" ? 1 : 2;
  const due = items
    .filter((i) => progress[i.id] && progress[i.id].due <= nowMs)
    .sort(
      (a, b) =>
        progress[b.id].failed - progress[a.id].failed ||
        progress[a.id].due - progress[b.id].due
    );
  const fresh = items
    .filter((i) => !progress[i.id])
    .sort((a, b) => weight(a.cls) - weight(b.cls));
  return [...due, ...fresh];
};

export const trainingStats = (items: TrainingItem[], progress: ProgressMap) => {
  const known = items.filter((i) => progress[i.id]);
  return {
    total: items.length,
    started: known.length,
    mastered: known.filter((i) => progress[i.id].box >= 3).length,
    solved: Object.values(progress).reduce((s, p) => s + p.solved, 0),
    due: dueQueue(items, progress).length,
  };
};

export const isCorrect = (item: TrainingItem, uci: string) =>
  uci === item.best || item.good.includes(uci);
