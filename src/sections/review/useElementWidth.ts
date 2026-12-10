import { RefObject, useLayoutEffect, useState } from "react";

/** Breite eines Elements (reagiert auf Größenänderungen). */
export const useElementWidth = (
  ref: RefObject<HTMLElement | null>,
  fallback = 360
) => {
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(Math.floor(el.getBoundingClientRect().width));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
};
