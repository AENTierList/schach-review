/** Gleicht Kursfortschritt, „Meine Fehler“ und Einstellungen mit dem Konto ab. */
import { api } from "@/lib/api";
import {
  applyUserData,
  collectUserData,
  deviceSignature,
  mergeUserData,
  readUserData,
  toUpload,
} from "@/lib/userData";
import { atom, useAtomValue, useSetAtom } from "jotai";
import { useEffect } from "react";
import { useAuth } from "./useAuth";

/** So oft wird nach Änderungen auf dem Gerät gesehen */
const CHECK_MS = 5_000;
/** Beim Zurückkehren frühestens nach dieser Zeit neu aus dem Konto laden */
const REFRESH_MS = 60_000;
/** Pause nach einem Fehler */
const RETRY_MS = 60_000;
/** Nur so kurz nach dem Start darf ein Sprachwechsel die Seite neu laden */
const STARTUP_MS = 8_000;

const versionAtom = atom(0);
/** Zählt hoch, wenn aus dem Konto etwas Neues auf das Gerät kam. */
export const useUserDataVersion = () => useAtomValue(versionAtom);

export const useUserDataSync = () => {
  const { user } = useAuth();
  const userId = user?.id;
  const setVersion = useSetAtom(versionAtom);

  useEffect(() => {
    if (!userId) return;
    let stopped = false;
    let running = false;
    const startedAt = Date.now();
    let retryAt = 0;
    let lastSync = 0;
    let synced = "";

    const sync = async () => {
      if (running || stopped || !navigator.onLine || Date.now() < retryAt)
        return;
      running = true;
      try {
        const raw = await api.userData();
        if (stopped) return;
        // Erst jetzt lesen: während der Abfrage kann etwas dazugekommen sein
        const remote = readUserData(raw);
        const merged = mergeUserData(collectUserData(userId), remote);
        const { changed, langChanged } = applyUserData(
          userId,
          merged,
          !lastSync && Date.now() - startedAt < STARTUP_MS
        );
        const signature = deviceSignature();
        const upload = toUpload(merged);
        if (
          JSON.stringify(upload) !==
          JSON.stringify(mergeUserData(remote, readUserData(null)))
        )
          await api.putUserData(upload);
        synced = signature;
        lastSync = Date.now();
        if (stopped) return;
        if (langChanged) window.location.reload();
        else if (changed) setVersion((v) => v + 1);
      } catch {
        // offline oder Server nicht erreichbar: später noch einmal
        retryAt = Date.now() + RETRY_MS;
      } finally {
        running = false;
      }
    };

    const check = () => {
      if (deviceSignature() !== synced || !lastSync) sync();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") check();
      else if (Date.now() - lastSync > REFRESH_MS) sync();
    };

    sync();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") check();
    }, CHECK_MS);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [userId, setVersion]);
};
