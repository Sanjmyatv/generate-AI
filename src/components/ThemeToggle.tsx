"use client";

import { useSyncExternalStore, type MouseEvent } from "react";
import { useT } from "@/components/I18nProvider";
import { NavIcon } from "@/components/NavIcon";
import { THEME_COLOR, THEME_COOKIE, type Theme } from "@/lib/theme";

const EVENT = "zyro-theme";
const current = (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark");
const subscribe = (changed: () => void) => {
  window.addEventListener(EVENT, changed);
  return () => window.removeEventListener(EVENT, changed);
};

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[theme]);
  window.dispatchEvent(new Event(EVENT));
}

/** Switches between dark and light; the new colours open as a circle from the button where the browser can do it. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const t = useT();
  const theme = useSyncExternalStore(subscribe, current, () => "dark" as Theme);

  function toggle(e: MouseEvent<HTMLButtonElement>) {
    const next = theme === "light" ? "dark" : "light";
    const r = e.currentTarget.getBoundingClientRect();
    const root = document.documentElement;
    root.style.setProperty("--tx", `${r.left + r.width / 2}px`);
    root.style.setProperty("--ty", `${r.top + r.height / 2}px`);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (typeof document.startViewTransition === "function" && !calm && !document.hidden) document.startViewTransition(() => apply(next));
    else apply(next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={theme === "light"}
      aria-label={t("theme.light")}
      title={t("theme.switch")}
      className={`theme-toggle ${className}`}
    >
      {/* Both icons are drawn and CSS shows the one to switch to, so the first paint is already right. */}
      <NavIcon name="sun" className="theme-sun !size-[18px]" />
      <NavIcon name="moon" className="theme-moon !size-[18px]" />
    </button>
  );
}
