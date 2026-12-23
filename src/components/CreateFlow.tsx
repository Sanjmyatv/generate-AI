"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/components/I18nProvider";
import { NavIcon } from "@/components/NavIcon";
import { TemplateLibrary } from "@/components/TemplateLibrary";
import { getCarriedPhoto, PHOTO_TYPES, setCarriedPhoto } from "@/lib/carried-photo";
import type { Category, Template } from "@/types";

/** A numbered step heading. */
function StepTitle({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2.5 text-[18px] font-semibold">
      <span className="grid size-[26px] flex-none place-items-center rounded-full bg-[linear-gradient(135deg,#2563ff,#7a3ff2)] text-[13px] text-white">{n}</span>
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
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<File | null>(getCarriedPhoto);
  const [wrongType, setWrongType] = useState(false);
  const [over, setOver] = useState(false);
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

      <div className="mt-8">
        <TemplateLibrary templates={templates} categories={categories} heading={<StepTitle n={2}>{t("create.template")}</StepTitle>} />
      </div>
    </div>
  );
}
