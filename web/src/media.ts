import { useEffect, useState } from "react";

/** Same breakpoint as the small-screen rules in styles.css. */
export const SMALL_SCREEN = "(max-width: 720px)";
/** Touch screens: no hover, so tooltips come from taps instead. */
export const NO_HOVER = "(hover: none)";

export const matches = (query: string) => window.matchMedia(query).matches;

export function useMediaQuery(query: string): boolean {
  const [value, setValue] = useState(() => matches(query));
  useEffect(() => {
    const mql = window.matchMedia(query);
    const listener = (e: MediaQueryListEvent) => setValue(e.matches);
    setValue(mql.matches);
    mql.addEventListener("change", listener);
    return () => mql.removeEventListener("change", listener);
  }, [query]);
  return value;
}

/** Tooltip position: to the left of the pointer in the right half, so it stays on screen. */
export function tooltipPlacement(x: number, y: number, width: number) {
  return { style: { left: x, top: y }, className: x > width / 2 ? "tooltip glass flip" : "tooltip glass" };
}
