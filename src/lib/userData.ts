/**
 * Kursfortschritt, „Meine Fehler“ und Einstellungen: liegen auf dem Gerät und
 * werden mit dem Konto abgeglichen. Alles hier arbeitet auf localStorage, damit
 * die Stellen, die lesen und schreiben, nichts vom Abgleich wissen müssen.
 */
import type { ProgressMap as CourseMap } from "./openingCourses";
import type { ProgressMap as TrainingMap } from "./training";

const TRAINING_KEY = "training:v1";
const COURSES_KEY = "openingProgress";
/** Wem der Stand auf diesem Gerät gehört und wann Einstellungen geändert wurden */
const META_KEY = "userData:v1";
const stashKey = (userId: string) => `${META_KEY}:${userId}`;

/**
 * Nicht dabei: Benachrichtigungen (Erlaubnis gilt je Browser) und Anzahl der
 * Engine-Prozesse (hängt vom Gerät ab).
 */
export const SETTING_KEYS = [
  "lang",
  "themeMode",
  "boardTheme",
  "pieceSetV2",
  "boardHue",
  "analysisLevel",
  "autoAnalyze",
  "puzzleSettings",
  "openingLevel",
  "ratingSource",
  "reviewSound",
] as const;
/** Diese Werte stehen ohne JSON im Speicher */
const PLAIN = new Set<string>([
  "lang",
  "openingLevel",
  "ratingSource",
  "reviewSound",
]);

/** Zeitpunkt für Werte aus der Zeit vor dem Abgleich: älter als jede neue Änderung */
const LEGACY = 1;

/** w: Text aus localStorage, t: Zeitpunkt der Änderung (0 = gehört nicht zum Konto) */
type Setting = { w: string; t: number };
type Settings = Record<string, Setting>;

export interface UserData {
  v: 1;
  training: TrainingMap;
  courses: CourseMap;
  settings: Settings;
}

interface Meta {
  userId: string;
  settings: Settings;
}

export const emptyUserData = (): UserData => ({
  v: 1,
  training: {},
  courses: {},
  settings: {},
});

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj =>
  typeof x === "object" && x !== null && !Array.isArray(x);

const numbers = <T>(raw: unknown, fields: (keyof T & string)[]) => {
  const out: Record<string, T> = {};
  if (isObj(raw))
    for (const [id, e] of Object.entries(raw))
      if (isObj(e) && fields.every((f) => Number.isFinite(e[f])))
        out[id] = Object.fromEntries(fields.map((f) => [f, e[f]])) as T;
  return out;
};

const validSetting = (key: string, w: string) => {
  if (key === "lang") return w === "de" || w === "en";
  if (PLAIN.has(key)) return true;
  try {
    return JSON.parse(w) !== null;
  } catch {
    return false;
  }
};

/** Beliebige Daten prüfen; Unbrauchbares fällt weg. */
export const readUserData = (raw: unknown): UserData => {
  if (!isObj(raw)) return emptyUserData();
  const settings: Settings = {};
  if (isObj(raw.settings))
    for (const key of SETTING_KEYS) {
      const s = raw.settings[key];
      if (
        isObj(s) &&
        typeof s.w === "string" &&
        Number.isFinite(s.t) &&
        validSetting(key, s.w)
      )
        settings[key] = { w: s.w, t: s.t as number };
    }
  return {
    v: 1,
    training: numbers(raw.training, ["box", "due", "solved", "failed", "last"]),
    courses: numbers(raw.courses, ["perfect", "done", "lastMistakes", "at"]),
    settings,
  };
};

const mergeMaps = <T>(
  a: Record<string, T>,
  b: Record<string, T>,
  join: (x: T, y: T) => T
) => {
  const out = { ...b };
  for (const [id, x] of Object.entries(a)) out[id] = b[id] ? join(x, b[id]) : x;
  // feste Reihenfolge, damit gleiche Stände auch gleich aussehen
  return Object.fromEntries(
    Object.entries(out).sort(([x], [y]) => (x < y ? -1 : 1))
  );
};

/**
 * Zwei Stände zusammenführen: je Eintrag gilt der jüngere, Zähler gehen nie
 * zurück. Mehrfaches Zusammenführen ändert nichts. Bei Gleichstand gilt b.
 */
export const mergeUserData = (a: UserData, b: UserData): UserData => ({
  v: 1,
  training: mergeMaps(a.training, b.training, (x, y) => ({
    ...(x.last > y.last ? x : y),
    solved: Math.max(x.solved, y.solved),
    failed: Math.max(x.failed, y.failed),
  })),
  courses: mergeMaps(a.courses, b.courses, (x, y) => ({
    ...(x.at > y.at ? x : y),
    perfect: Math.max(x.perfect, y.perfect),
    done: Math.max(x.done, y.done),
  })),
  settings: mergeMaps(a.settings, b.settings, (x, y) => (x.t > y.t ? x : y)),
});

const readJson = (key: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};

const readMeta = (): Meta | null => {
  const m = readJson(META_KEY);
  return isObj(m) && typeof m.userId === "string"
    ? {
        userId: m.userId,
        settings: isObj(m.settings) ? (m.settings as Settings) : {},
      }
    : null;
};

/** Einstellungen vom Gerät; geänderte Werte bekommen den Zeitpunkt `t`. */
const deviceSettings = (known: Settings, t: number): Settings => {
  const out: Settings = {};
  for (const key of SETTING_KEYS) {
    const w = localStorage.getItem(key);
    if (w === null) continue;
    out[key] = known[key]?.w === w ? known[key] : { w, t };
  }
  return out;
};

const deviceData = (settings: Settings): UserData =>
  readUserData({
    training: readJson(TRAINING_KEY),
    courses: readJson(COURSES_KEY),
    settings,
  });

/**
 * Stand des Geräts für dieses Konto. Meldet sich ein anderes Konto an, wird der
 * Stand des vorigen beiseitegelegt und kommt bei dessen Anmeldung zurück.
 */
export const collectUserData = (
  userId: string,
  nowMs = Date.now()
): UserData => {
  const meta = readMeta();
  if (!meta || meta.userId === userId) {
    const settings = deviceSettings(
      meta?.settings ?? {},
      meta ? nowMs : LEGACY
    );
    localStorage.setItem(META_KEY, JSON.stringify({ userId, settings }));
    return deviceData(settings);
  }
  const previous = deviceData(deviceSettings(meta.settings, nowMs));
  localStorage.setItem(stashKey(meta.userId), JSON.stringify(previous));
  const mine = readUserData(readJson(stashKey(userId)));
  localStorage.setItem(TRAINING_KEY, JSON.stringify(mine.training));
  localStorage.setItem(COURSES_KEY, JSON.stringify(mine.courses));
  // Aussehen usw. bleibt vorerst, zählt aber nicht als Wahl dieses Kontos
  const settings = deviceSettings({}, 0);
  localStorage.setItem(META_KEY, JSON.stringify({ userId, settings }));
  localStorage.removeItem(stashKey(userId));
  if (Object.keys(mine.settings).length)
    applyUserData(userId, mergeUserData(deviceData(settings), mine));
  return deviceData(readMeta()!.settings);
};

/** Was ins Konto gehört: ohne Einstellungen, die niemand für dieses Konto gewählt hat */
export const toUpload = (d: UserData): UserData => ({
  ...d,
  settings: Object.fromEntries(
    Object.entries(d.settings).filter(([, s]) => s.t > 0)
  ),
});

/**
 * Zusammengeführten Stand auf das Gerät schreiben. Liefert, was sich geändert
 * hat. Die Sprache nur mit `withLang`: sie braucht ein Neuladen der Seite.
 */
export const applyUserData = (
  userId: string,
  data: UserData,
  withLang = true
) => {
  const before = readMeta()?.settings ?? {};
  const settings: Settings = {};
  let changed = false;
  let langChanged = false;
  const put = (key: string, w: string) => {
    if (localStorage.getItem(key) === w) return false;
    localStorage.setItem(key, w);
    changed = true;
    return true;
  };
  for (const [key, s] of Object.entries(data.settings)) {
    if (key === "lang" && !withLang) {
      if (before.lang) settings.lang = before.lang;
      continue;
    }
    settings[key] = s;
    if (!put(key, s.w)) continue;
    if (key === "lang") langChanged = true;
    // jotai hört auf dieses Ereignis und übernimmt den Wert sofort
    window.dispatchEvent(
      new StorageEvent("storage", {
        key,
        newValue: s.w,
        storageArea: localStorage,
      })
    );
  }
  const stored = deviceData({});
  const same = (a: unknown, b: unknown) =>
    JSON.stringify(a) === JSON.stringify(b);
  const sorted = mergeUserData(stored, emptyUserData());
  if (!same(sorted.training, data.training))
    put(TRAINING_KEY, JSON.stringify(data.training));
  if (!same(sorted.courses, data.courses))
    put(COURSES_KEY, JSON.stringify(data.courses));
  localStorage.setItem(META_KEY, JSON.stringify({ userId, settings }));
  return { changed, langChanged };
};

/** Fingerabdruck des Geräts: ändert er sich, gibt es etwas hochzuladen. */
export const deviceSignature = () =>
  [TRAINING_KEY, COURSES_KEY, ...SETTING_KEYS]
    .map((k) => localStorage.getItem(k) ?? "")
    .join("\n");
