"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocale, useT } from "@/components/I18nProvider";
import { NavIcon, type NavIconName } from "@/components/NavIcon";
import { TemplateTile } from "@/components/TemplateTile";
import { categoryName } from "@/lib/i18n/content";
import { wallSpan } from "@/lib/template-order";
import type { Category, Template } from "@/types";

interface Option {
  id: string;
  label: string;
  icon?: NavIconName;
}

/** A row of choices with one marker (a line or a pill, see `kind`) that slides to the chosen one. */
function SlidingChoice({ kind, options, value, onChange, label }: { kind: "tabs" | "sort"; options: Option[]; value: string; onChange: (id: string) => void; label: string }) {
  const row = useRef<HTMLDivElement>(null);
  const ids = options.map((o) => o.id).join();

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const place = () => {
      const on = el.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!on) return;
      el.style.setProperty("--at", `${on.offsetLeft}px`);
      el.style.setProperty("--wide", `${on.offsetWidth}px`);
    };
    place();
    // Widths change when the font arrives or the window is resized.
    const observer = new ResizeObserver(place);
    observer.observe(el);
    for (const child of el.children) observer.observe(child);
    return () => observer.disconnect();
  }, [value, ids]);

  return (
    <div ref={row} role="group" aria-label={label} className={kind === "tabs" ? "slide-tabs no-scrollbar" : "slide-sort"}>
      <span aria-hidden="true" className="slide-mark" />
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={(e) => {
            onChange(o.id);
            // Bring a half-hidden tab fully into view, sideways only.
            const el = row.current;
            const b = e.currentTarget;
            if (el) el.scrollTo({ left: b.offsetLeft - (el.clientWidth - b.offsetWidth) / 2, behavior: "smooth" });
          }}
        >
          {o.icon && <NavIcon name={o.icon} className="!size-[17px]" />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * The template list used on Home, Create, Videos and Images: tabs (All, Video, Image and the admin's categories),
 * Trending / Latest, and a wall where every template keeps its own shape. `templates` come in the Trending order
 * (hotFirst). `one` says the list holds a single kind, so the Video and Image tabs are left out.
 */
export function TemplateLibrary({
  templates,
  categories,
  one,
  heading,
}: {
  templates: Template[];
  categories: Category[];
  one?: "video" | "image";
  heading: ReactNode;
}) {
  const t = useT();
  const locale = useLocale();
  const [tab, setTab] = useState("all");
  const [sort, setSort] = useState("hot");
  const top = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);

  // The bar gets its dark glass only once it has stuck to the top.
  useEffect(() => {
    const el = top.current;
    if (!el) return;
    const observer = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting && e.boundingClientRect.top < 100), { rootMargin: "-64px 0px 0px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // A tab is shown only if it narrows the list, and never twice under the same name (a category called "Зураг").
  const kinds = one
    ? []
    : [
        { id: "video", label: t("nav.videos"), items: templates.filter((x) => x.type === "video") },
        { id: "image", label: t("nav.images"), items: templates.filter((x) => x.type === "image") },
      ];
  const named = categories
    .map((c) => ({ id: `c:${c.id}`, label: categoryName(t, c, locale), items: templates.filter((x) => x.categoryIds.includes(c.id)) }))
    .filter((c) => !kinds.some((k) => k.label === c.label));
  const tabs = [
    { id: "all", label: t("disc.all"), items: templates },
    ...[...kinds, ...named].filter((x) => x.items.length > 0 && x.items.length < templates.length),
  ];
  const active = tabs.find((x) => x.id === tab) ?? tabs[0];
  const shown = sort === "new" ? [...active.items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : active.items;

  return (
    <section id="discover" className="scroll-mt-20">
      <div>{heading}</div>
      <div ref={top} />
      {templates.length > 1 && (
        <div data-stuck={stuck} className="library-bar">
          {tabs.length > 1 && (
            <SlidingChoice kind="tabs" label={t("disc.filterLabel")} options={tabs} value={active.id} onChange={setTab} />
          )}
          <SlidingChoice
            kind="sort"
            label={t("disc.sortLabel")}
            options={[
              { id: "hot", label: t("disc.trendingChip"), icon: "flame" },
              { id: "new", label: t("disc.latest"), icon: "clock" },
            ]}
            value={sort}
            onChange={setSort}
          />
        </div>
      )}
      {shown.length === 0 ? (
        <p className="py-16 text-center text-[14px] text-muted">
          {t(one === "image" ? "disc.emptyImage" : one === "video" ? "disc.emptyVideo" : "disc.empty")}
        </p>
      ) : (
        <div className="wall-box">
          {/* Keyed by the choices, so changing one plays the entrance again. */}
          <ul key={`${active.id}-${sort}`} className="wall">
            {shown.map((template, i) => (
              <li key={template.id} style={{ gridRowEnd: `span ${wallSpan(template.aspectRatio)}`, animationDelay: `${Math.min(i, 10) * 35}ms` }}>
                <TemplateTile template={template} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
