/** Service Worker, Offline-Status, Installations-Angebot und Updates. */
import { atom, useAtom } from "jotai";
import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export const installPromptAtom = atom<BeforeInstallPromptEvent | null>(null);
export const updateReadyAtom = atom<ServiceWorker | null>(null);

let registered = false;

export const isStandalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);

export const isIos = () =>
  typeof navigator !== "undefined" &&
  /iphone|ipad|ipod/i.test(navigator.userAgent) &&
  !/crios|fxios/i.test(navigator.userAgent);

export const usePwa = () => {
  const [offline, setOffline] = useState(false);
  const [, setPrompt] = useAtom(installPromptAtom);
  const [, setUpdate] = useAtom(updateReadyAtom);

  useEffect(() => {
    // iOS-Home-Bildschirm-App: iOS legt einen Unschärfe-Streifen unter die Statusleiste
    // (WebKit-Bug 301994) – dort einen etwas höheren, einfarbigen Bereich reservieren.
    if (isIos() && isStandalone())
      document.documentElement.classList.add("ios-standalone");
    setOffline(!navigator.onLine);
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);

    if (
      !registered &&
      "serviceWorker" in navigator &&
      process.env.NODE_ENV === "production"
    ) {
      registered = true;
      // Nur nach einem Update neu laden, nicht bei der ersten Installation
      const hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker
        .register("/sw.js")
        .then((reg) => {
          const watch = (w: ServiceWorker | null) =>
            w?.addEventListener("statechange", () => {
              if (w.state === "installed" && navigator.serviceWorker.controller)
                setUpdate(w);
            });
          if (reg.waiting && navigator.serviceWorker.controller)
            setUpdate(reg.waiting);
          reg.addEventListener("updatefound", () => watch(reg.installing));
          // beim Zurückkehren in die App nach Updates sehen
          document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "visible")
              reg.update().catch(() => undefined);
          });
        })
        .catch(() => undefined);
      let reloaded = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (reloaded || !hadController) return;
        reloaded = true;
        window.location.reload();
      });
    }
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      window.removeEventListener("beforeinstallprompt", onPrompt);
    };
  }, [setPrompt, setUpdate]);

  return { offline };
};
