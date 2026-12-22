import { useEffect, useRef, useState } from "react";

/** Brettbreite: so breit wie der Platz, aber `reserve` Pixel Höhe bleiben frei. */
export const useBoardWidth = (reserve = 330) => {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  useEffect(() => {
    const update = () => {
      const width = ref.current?.clientWidth ?? 320;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      setW(Math.max(240, Math.min(width, vh - reserve)));
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [reserve]);
  return { ref, w };
};
