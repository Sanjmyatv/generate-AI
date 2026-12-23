"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useT } from "@/components/I18nProvider";
import { NavIcon } from "@/components/NavIcon";
import { TemplateCard } from "@/components/TemplateCard";
import { getCarriedPhoto, PHOTO_TYPES, setCarriedPhoto } from "@/lib/carried-photo";
import { categoryName } from "@/lib/i18n/content";
import type { Category, Template } from "@/types";

/** A numbered step heading. */
function StepTitle({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2.5 text-[18px] font-semibold">
      <span className="grid size-[26px] flex-none place-items-center rounded-full bg-[linear-gradient(135deg,#2563ff,#7a3ff2)] text-[13px]">{n}</span>
      {children}
    </h2>
  );
}

/**
 * The Create page: add a photo, then pick a template. The template's own page opens with the photo in place, and that
 * is where its price, choices and the Generate button are.
 */
export function CreateFlow({ templates, categories }: { templates: Template[]; categories: Category[] }) {
  const t = useT();
  const locale = useLocale();
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<File | null>(getCarriedPhoto);
  const [wrongType, setWrongType] = useState(false);
  const [over, setOver] = useState(false);
  const [filter, setFilter] = useState("all");
  const url = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  function choose(file: File | undefined) {
    if (!file) return;
    const ok = PHOTO_TYPES.includes(file.type);
    setWrongType(!ok);
    if (!ok) return;
    setCarriedPhoto(file);
    setPhoto(file);
  }

  // A category is a tab only if it narrows the list.
  const tabs = [
    { id: "all", label: t("disc.all"), items: templates },
    { id: "video", label: t("nav.videos"), items: templates.filter((x) => x.type === "video") },
    { id: "image", label: t("nav.images"), items: templates.filter((x) => x.type === "image") },
    ...categories.map((c) => ({ id: `c:${c.id}`, label: categoryName(t, c, locale), items: templates.filter((x) => x.categoryIds.includes(c.id)) })),
  ].filter((tab, i, all) => {
    if (i === 0) return true;
    if (tab.items.length === 0 || tab.items.length === templates.length) return false;
    // A category named like the Video or Image tab ("Зураг") would show the same word twice.
    return i < 3 || !all.slice(1, 3).some((kind) => kind.label === tab.label);
  });
  const active = tabs.find((tab) => tab.id === filter) ?? tabs[0];

  return (
    <div className="pb-16 pt-4 lg:pt-8">
      <h1 className="text-[24px] font-semibold tracking-[-0.01em] lg:text-[28px]">{t("create.title")}</h1>

      <section className="mt-4">
        <StepTitle n={1}>{t("create.photo")}</StepTitle>
        <input
          ref={input}
          type="file"
          accept={PHOTO_TYPES.join(",")}
          className="hidden"
          onChange={(e) => {
            choose(e.target.files?.[0]);
            e.target.value = ""; // allow re-selecting the same file
          }}
        />
        {url ? (
          <div className="animate-pop-in mt-3.5 flex items-center gap-4 rounded-[22px] border border-line bg-card/70 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={t("create.yourPhoto")} className="h-[104px] w-[84px] rounded-[14px] object-cover" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{t("create.ready")}</p>
              <p className="text-[14px] text-muted">{t("create.readyHint")}</p>
            </div>
            <button type="button" onClick={() => input.current?.click()} className="btn-glass btn-compact !min-h-11">
              {t("create.replace")}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              choose(e.dataTransfer.files[0]);
            }}
            className={`mt-3.5 grid min-h-[168px] w-full place-content-center justify-items-center gap-2.5 rounded-[22px] border-[1.5px] border-dashed bg-card/60 px-4 text-center transition duration-300 hover:border-brand-light hover:bg-card lg:min-h-[190px] ${
              over ? "border-brand-light bg-card" : "border-brand-light/40"
            }`}
          >
            <span className="float-orb">
              <NavIcon name="upload" glow className="!size-[42px]" />
            </span>
            <span className="text-[17px] font-semibold">{t("create.choose")}</span>
            <span className="text-[14px] text-muted">{t("create.chooseHint")}</span>
          </button>
        )}
        {wrongType && (
          <p role="alert" className="mt-2 text-[14px] text-red-300">
            {t("create.wrongType")}
          </p>
        )}
      </section>

      <section className="mt-8">
        <StepTitle n={2}>{t("create.template")}</StepTitle>
        <div role="group" aria-label={t("disc.filterLabel")} className="no-scrollbar -mx-3 mb-5 mt-1 flex overflow-x-auto px-1 sm:mx-0 sm:px-0">
          {tabs.map((tab) => (
            <button key={tab.id} type="button" aria-pressed={tab === active} onClick={() => setFilter(tab.id)} className="line-tab">
              {tab.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 items-start gap-[clamp(10px,1.6vw,16px)] sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {active.items.map((template) => (
            <TemplateCard key={template.id} template={template} />
          ))}
        </div>
      </section>
    </div>
  );
}
