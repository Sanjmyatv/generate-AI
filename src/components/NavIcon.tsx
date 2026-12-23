const PATHS = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  wand: "M4 20L14.5 9.5M17.5 3l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9zM8 4v3M6.5 5.500h3M19 14v3M17.500 15.500h3",
  video: "M6.500 5h11A3.500 3.500 0 0 1 21 8.500v7a3.500 3.500 0 0 1-3.500 3.500h-11A3.500 3.500 0 0 1 3 15.500v-7A3.500 3.500 0 0 1 6.500 5zM10 9.500v5l4.500-2.500z",
  image:
    "M6.500 4h11A3.500 3.500 0 0 1 21 7.500v9a3.500 3.500 0 0 1-3.500 3.500h-11A3.500 3.500 0 0 1 3 16.500v-9A3.500 3.500 0 0 1 6.500 4zM10.600 10a1.600 1.600 0 1 1-3.200 0 1.600 1.600 0 0 1 3.200 0zM4 18l5.500-5 4 3.500 3-2.500 4 3.500",
  clock: "M3.800 9.500A8.500 8.500 0 1 1 3.500 13M3.500 5v4.700h4.700M12 7.500V12l3 2",
  card: "M6 5.500h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3zM3 10h18M7 15h3",
  user: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4.500 20c.8-4 3.700-6 7.500-6s6.700 2 7.500 6",
  star: "M12 3.500l2.500 5.300 5.800.8-4.200 4 1 5.800-5.100-2.800-5.100 2.800 1-5.800-4.200-4 5.800-.8z",
  flame:
    "M12 3c.6 3.4 5.5 5.3 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2 .9-3.3 2-4.5.4 1.2 1 1.8 1.8 2.1C10 8 10.5 5.2 12 3z",
  pick: "M11 3.5h6.5a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3v-8a3 3 0 0 1 3-3zM5 7.5a2.5 2.5 0 0 0-1.5 2.3V17a3.5 3.5 0 0 0 3.5 3.5h7.200a2.500 2.500 0 0 0 2.300-1.500M12.700 8v5l4-2.500z",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z",
  upload: "M20.500 13v3.500a4 4 0 0 1-4 4h-9a4 4 0 0 1-4-4V13M12 15.500v-12M7.500 8L12 3.500 16.500 8",
} as const;

export type NavIconName = keyof typeof PATHS;

/** A thin line icon in the current text colour; `glow` (or being the current menu item) gives it the blue-purple gradient. */
export function NavIcon({ name, className = "", glow = false }: { name: NavIconName; className?: string; glow?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`nav-icon size-5 flex-none ${glow ? "nav-icon-glow" : ""} ${className}`}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

/** The gradient the icons above point to; drawn once per page (AppShell). */
export function NavIconGradient() {
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute size-0">
      <defs>
        <linearGradient id="icon-gradient" gradientUnits="userSpaceOnUse" x1="3" y1="3" x2="21" y2="21">
          <stop style={{ stopColor: "var(--icon-1)" }} />
          <stop offset="0.5" style={{ stopColor: "var(--icon-2)" }} />
          <stop offset="1" style={{ stopColor: "var(--icon-3)" }} />
        </linearGradient>
      </defs>
    </svg>
  );
}
