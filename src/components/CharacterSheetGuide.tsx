"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useT } from "@/components/I18nProvider";
import { CHARACTER_SHEET_TEMPLATE_ID } from "@/lib/character-sheet";

/**
 * "Best results": why a character sheet makes Genjutsu videos more consistent than a selfie, with a before/after
 * (one selfie → a full sheet), three reasons and a button to the character sheet template.
 */
export function CharacterSheetGuide({ onClose }: { onClose: () => void }) {
  const t = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const reasons = [
    { title: t("guide.why1Title"), text: t("guide.why1") },
    { title: t("guide.why2Title"), text: t("guide.why2") },
    { title: t("guide.why3Title"), text: t("guide.why3") },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-pop-in relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl glass-panel p-5 shadow-[0_0_60px_rgba(47,91,255,0.2)] sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label={t("guide.close")}
          onClick={onClose}
          className="absolute right-4 top-4 z-10 flex size-8 items-center justify-center rounded-full text-zinc-400 transition hover:bg-zinc-800 hover:text-foreground"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/icon-x.svg" alt="" className="size-4" />
        </button>

        <h2 id="guide-title" className="pr-10 text-xl font-semibold tracking-tight sm:text-2xl">
          {t("guide.title")}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-foreground/70">{t("guide.lead")}</p>

        {/* Before → after: one selfie, then the whole sheet made from it. */}
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,2.3fr)] items-center gap-2 sm:gap-4">
          <figure className="min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/guide/selfie.webp"
              alt={t("guide.selfie")}
              className="aspect-[4/5] w-full rounded-2xl object-cover object-top"
            />
            <figcaption className="mt-1.5 text-center text-xs text-foreground/60">{t("guide.selfie")}</figcaption>
          </figure>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-brand-light">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
          <figure className="min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/guide/character-sheet.webp"
              alt={t("guide.sheet")}
              className="w-full rounded-2xl shadow-[0_0_36px_rgba(47,91,255,0.35)]"
            />
            <figcaption className="mt-1.5 text-center text-xs font-semibold text-brand-light">{t("guide.sheet")}</figcaption>
          </figure>
        </div>

        <ol className="mt-6 grid gap-3 sm:grid-cols-3">
          {reasons.map((r, i) => (
            <li key={r.title} className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <span className="grid size-7 place-items-center rounded-full bg-brand text-[13px] font-bold text-white">{i + 1}</span>
              <p className="mt-2 text-sm font-semibold">{r.title}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-foreground/65">{r.text}</p>
            </li>
          ))}
        </ol>

        <figure className="mt-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/guide/expressions.webp" alt={t("guide.expressionsCaption")} className="w-full rounded-2xl" loading="lazy" />
          <figcaption className="mt-1.5 text-center text-xs text-foreground/60">{t("guide.expressionsCaption")}</figcaption>
        </figure>

        <div className="sticky bottom-0 -mx-5 mt-6 bg-gradient-to-t from-[rgba(8,12,40,0.95)] via-[rgba(8,12,40,0.85)] to-transparent px-5 pb-1 pt-4 sm:-mx-8 sm:px-8">
          <Link href={`/templates/${CHARACTER_SHEET_TEMPLATE_ID}`} onClick={onClose} className="btn-primary btn-glow w-full">
            {t("guide.cta")}
          </Link>
        </div>
      </div>
    </div>
  );
}
