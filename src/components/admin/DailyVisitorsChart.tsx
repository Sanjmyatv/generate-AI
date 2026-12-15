"use client";

import { useState } from "react";

interface Point {
  date: string;
  visitors: number;
  visits: number;
}

const HEIGHT = 180;
const nice = (max: number) => {
  if (max <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * step >= max) return m * step;
  return 10 * step;
};
const label = (date: string) => {
  const [, m, d] = date.split("-");
  return `${Number(m)}/${Number(d)}`;
};

/** Unique visitors per day as thin bars, with a tooltip on hover or tap. A table of the same numbers sits below it. */
export function DailyVisitorsChart({ points }: { points: Point[] }) {
  const [active, setActive] = useState<number | null>(null);
  const top = nice(Math.max(0, ...points.map((p) => p.visitors)));
  const ticks = [top, top / 2, 0];
  const labelEvery = Math.max(1, Math.ceil(points.length / 8));
  const shown = active === null ? null : points[active];

  return (
    <figure className="space-y-2">
      <div className="relative flex gap-2">
        {/* y axis */}
        <div className="relative w-8 shrink-0 text-right text-[11px] text-foreground/50" style={{ height: HEIGHT }}>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: HEIGHT - (t / top) * HEIGHT }}>
              {Number.isInteger(t) ? t : t.toFixed(1)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1" style={{ height: HEIGHT }} onMouseLeave={() => setActive(null)}>
          {/* recessive grid */}
          {ticks.map((t) => (
            <div
              key={t}
              className={`absolute inset-x-0 border-t ${t === 0 ? "border-foreground/30" : "border-dashed border-foreground/10"}`}
              style={{ top: HEIGHT - (t / top) * HEIGHT }}
            />
          ))}
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {points.map((p, i) => (
              <button
                key={p.date}
                type="button"
                aria-label={`${p.date}: ${p.visitors} visitors, ${p.visits} visits`}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onClick={() => setActive(i)}
                className="group flex h-full min-w-0 flex-1 items-end justify-center"
              >
                <span
                  className={`block w-full max-w-6 rounded-t-[4px] transition-colors ${
                    active === i ? "bg-[#9db8ff]" : "bg-[#5b8cff]"
                  }`}
                  style={{ height: p.visitors ? Math.max(2, (p.visitors / top) * HEIGHT) : 0 }}
                />
              </button>
            ))}
          </div>
          {shown && active !== null && (
            <div
              className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border border-foreground/15 bg-background/95 px-3 py-2 text-xs shadow-lg"
              style={{ left: `${((active + 0.5) / points.length) * 100}%` }}
            >
              <div className="font-semibold">{shown.date}</div>
              <div>
                {shown.visitors} visitors · {shown.visits} visits
              </div>
            </div>
          )}
        </div>
      </div>
      {/* x axis */}
      <div className="ml-10 flex gap-[2px] text-[11px] text-foreground/50">
        {points.map((p, i) => (
          <span key={p.date} className="min-w-0 flex-1 text-center">
            {i % labelEvery === 0 ? label(p.date) : ""}
          </span>
        ))}
      </div>
      <details className="text-xs text-foreground/60">
        <summary className="cursor-pointer">Show as table</summary>
        <table className="mt-2 w-full max-w-sm">
          <thead>
            <tr className="text-left">
              <th className="py-1 font-medium">Day</th>
              <th className="py-1 text-right font-medium">Visitors</th>
              <th className="py-1 text-right font-medium">Visits</th>
            </tr>
          </thead>
          <tbody>
            {[...points].reverse().map((p) => (
              <tr key={p.date} className="border-t border-foreground/10">
                <td className="py-1">{p.date}</td>
                <td className="py-1 text-right">{p.visitors}</td>
                <td className="py-1 text-right">{p.visits}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
