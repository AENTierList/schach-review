/**
 * Sprache der App: Deutsch (Standard) oder Englisch.
 *
 * Texte stehen direkt im Code als Paar: `tx("Weiter", "Next")`. Die Sprache
 * wird beim Laden einmal aus localStorage gelesen; ein Wechsel lädt die Seite
 * neu, damit auch Texte in Konstanten und erzeugte Kommentare passen.
 * Auf dem Server (statischer Export) ist die Sprache immer Deutsch – die App
 * zeigt ihren Inhalt deshalb erst nach dem Mounten (siehe AppShell).
 */
export type Lang = "de" | "en";

export const LANGS: { id: Lang; label: string; flag: string }[] = [
  { id: "de", label: "Deutsch", flag: "🇩🇪" },
  { id: "en", label: "English", flag: "🇬🇧" },
];

const STORAGE_KEY = "lang";

const readLang = (): Lang => {
  if (typeof window === "undefined") return "de";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "de" || saved === "en") return saved;
  } catch {
    // localStorage gesperrt (privater Modus) – Standard
  }
  return "de";
};

let current: Lang = readLang();

export const getLang = (): Lang => current;
export const isEnglish = (): boolean => current === "en";

/** Text in der aktuellen Sprache: `tx(deutsch, englisch)` */
export const tx = (de: string, en: string): string =>
  current === "en" ? en : de;

/** Locale für Datum und Zahlen */
export const locale = (): string => (current === "en" ? "en-GB" : "de-DE");

/** Dezimaltrennzeichen: „,“ (Deutsch) bzw. „.“ (Englisch) */
export const decSep = (): string => (current === "en" ? "." : ",");

/** Prozentzeichen: „62,3 %“ (Deutsch) bzw. „62.3%“ (Englisch) */
export const pctUnit = (): string => (current === "en" ? "%" : " %");

/** Zahl mit Tausendertrennzeichen der aktuellen Sprache */
export const formatNumber = (n: number): string => n.toLocaleString(locale());

/** Sprache speichern und die App neu laden */
export const setLang = (lang: Lang) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ohne Speicher gilt die Wahl nur bis zum Neuladen
  }
  current = lang;
  window.location.reload();
};

/** Nur für Tests: Sprache ohne Neuladen umstellen */
export const setLangForTests = (lang: Lang) => {
  current = lang;
};
