"use client";

import { useEffect } from "react";

/** With a mouse: cards with `data-lit` carry a soft light that follows the pointer (--x, --y; see globals.css). */
export function SiteMotion() {
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const move = (e: PointerEvent) => {
      const lit = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-lit]") : null;
      if (!lit) return;
      const r = lit.getBoundingClientRect();
      lit.style.setProperty("--x", `${(e.clientX - r.left).toFixed(0)}px`);
      lit.style.setProperty("--y", `${(e.clientY - r.top).toFixed(0)}px`);
    };
    document.addEventListener("pointermove", move);
    return () => document.removeEventListener("pointermove", move);
  }, []);
  return null;
}
