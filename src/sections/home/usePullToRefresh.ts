import { useEffect, useRef, useState } from "react";

/** Zugweite (px, gedämpft), ab der aktualisiert wird */
const THRESHOLD = 60;
const MAX_PULL = 100;

/** Liste nach unten ziehen (am Seitenanfang) → onRefresh. Gibt die aktuelle Zugweite zurück. */
export default function usePullToRefresh(onRefresh: () => Promise<unknown>) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef<number | null>(null);
  const pullRef = useRef(0);
  const callback = useRef(onRefresh);
  callback.current = onRefresh;

  useEffect(() => {
    const onStart = (e: TouchEvent) => {
      startY.current = window.scrollY <= 0 ? e.touches[0].clientY : null;
    };
    const onMove = (e: TouchEvent) => {
      if (startY.current === null) return;
      const dy = e.touches[0].clientY - startY.current;
      const value = dy > 0 ? Math.min(MAX_PULL, dy * 0.5) : 0;
      pullRef.current = value;
      setPull(value);
    };
    const onEnd = async () => {
      if (startY.current === null) return;
      startY.current = null;
      if (pullRef.current >= THRESHOLD) {
        setRefreshing(true);
        setPull(44);
        try {
          await callback.current();
        } finally {
          setRefreshing(false);
        }
      }
      pullRef.current = 0;
      setPull(0);
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
    };
  }, []);

  return { pull, refreshing };
}
