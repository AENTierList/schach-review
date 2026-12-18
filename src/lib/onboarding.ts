import type { AppUser } from "./api";

/** Gerätespeicher: Einrichtung abgeschlossen bzw. übersprungen (je Konto). */
const key = (userId: string) => `onboardingDone:${userId}`;

export const markOnboardingDone = (user: AppUser) => {
  try {
    localStorage.setItem(key(user.id), "1");
  } catch {
    /* privater Modus – dann eben beim nächsten Mal erneut fragen */
  }
};

/** Muss der Nutzer noch die Einrichtung (Konten verknüpfen) sehen? */
export const needsOnboarding = (user: AppUser) => {
  if (user.chesscomUsername || user.lichessUsername) return false;
  if (typeof window === "undefined") return true;
  try {
    return localStorage.getItem(key(user.id)) !== "1";
  } catch {
    return true;
  }
};
