"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useT } from "@/components/I18nProvider";

const CLOSED_KEY = "zyro.newyear.closed";

/** Fixed (not random) flakes, so the server and the browser draw the same thing. */
const FLAKES = Array.from({ length: 42 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  size: 2 + ((i * 7) % 3),
  duration: 5 + ((i * 13) % 6),
  delay: -((i * 17) % 9),
  drift: ((i * 29) % 30) - 15,
  opacity: 0.45 + ((i * 11) % 5) / 10,
}));

function Snowflake() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 flex-none text-amber-100" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9 4l3 2 3-2M9 20l3-2 3 2M4.6 10.3l1 3.3-3.1 1.4M19.4 10.3l-1 3.3 3.1 1.4" />
    </svg>
  );
}

/**
 * A thin holiday bar above the site header with softly falling snow: a New Year greeting and, while the 2027 Zodiac
 * Vision is promoted, a link to it. Visitors can close it (remembered in this browser).
 */
export function NewYearBar({ zodiacLink }: { zodiacLink: string | null }) {
  const t = useT();
  const admin = usePathname()?.startsWith("/admin") ?? false;
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    void Promise.resolve().then(() => {
      try {
        if (localStorage.getItem(CLOSED_KEY) === "1") setClosed(true);
      } catch {
        /* private mode: keep it shown */
      }
    });
  }, []);

  if (closed || admin) return null;

  return (
    <div data-theme="dark" className="relative isolate overflow-hidden bg-[linear-gradient(90deg,#2a0711_0%,#5c0d1d_35%,#3a0a2c_70%,#1d0b38_100%)] text-[13px] text-amber-50">
      {/* Snow */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        {FLAKES.map((f, i) => (
          <span
            key={i}
            className="snowflake absolute -top-2 rounded-full bg-white"
            style={
              {
                left: `${f.left}%`,
                width: f.size,
                height: f.size,
                opacity: f.opacity,
                animationDuration: `${f.duration}s`,
                animationDelay: `${f.delay}s`,
                "--drift": `${f.drift}px`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
      <div className="mx-auto flex h-9 max-w-[1760px] items-center gap-2 px-3 sm:px-4 md:px-6 lg:px-8">
        <Snowflake />
        <span className="min-w-0 truncate font-semibold">{t("newyear.greeting")}</span>
        {zodiacLink && (
          <Link
            href={zodiacLink}
            className="ml-auto flex-none rounded-full border border-amber-200/50 bg-amber-200/10 px-3 py-0.5 text-[12px] font-bold text-amber-100 hover:bg-amber-200/20"
          >
            {t("newyear.cta")} →
          </Link>
        )}
        <button
          type="button"
          aria-label={t("newyear.close")}
          onClick={() => {
            setClosed(true);
            try {
              localStorage.setItem(CLOSED_KEY, "1");
            } catch {
              /* private mode */
            }
          }}
          className={`grid size-7 flex-none place-items-center rounded-full text-amber-100/70 hover:bg-white/10 hover:text-white ${zodiacLink ? "" : "ml-auto"}`}
        >
          ✕
        </button>
      </div>
    </div>
  );
}
