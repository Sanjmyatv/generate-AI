"use client";

import Link from "next/link";
import { useState } from "react";
import { CreditIcon } from "@/components/CreditIcon";
import { useLocale, useT } from "@/components/I18nProvider";
import { LazyVideo } from "@/components/LazyVideo";
import { formatCredits } from "@/config/pricing";
import { templateName } from "@/lib/i18n/content";
import type { Template } from "@/types";

const VIDEO_EXT = /\.(mp4|webm|mov|m4v)(\?|#|$)/i;

/** The template's own shape ("9:16", "16:9", …) as CSS; "auto" and anything unreadable fall back to 3:4. */
export function shapeOf(ratio: string) {
  const [w, h] = ratio.split(":").map(Number);
  return w > 0 && h > 0 ? { css: `${w} / ${h}`, wide: w > h, w, h } : { css: "3 / 4", wide: false, w: 3, h: 4 };
}

/**
 * A template tile, kept minimal: the picture itself is the card (rounded, no frame), with the name and the kind,
 * length and price in plain text underneath. A video preview plays on hover; the picture zooms in a touch.
 */
export function TemplateCard({ template, className = "", query = "" }: { template: Template; className?: string; /** Added to the link, e.g. "?i=…" to open the template with an influencer. */ query?: string }) {
  const t = useT();
  const name = templateName(template, useLocale());
  const [hover, setHover] = useState(false);

  const isVideo = template.type === "video";
  const src = template.previewUrl;
  const previewIsVideo = Boolean(src && VIDEO_EXT.test(src));
  const kind = isVideo ? t("card.kindVideo") : t("card.kindImage");
  const detail =
    isVideo && template.durationSeconds
      ? t("card.seconds", { count: template.durationSeconds })
      : t("card.photo", { count: template.requiredPhotoCount });
  const credits = t("card.credit", { count: Math.ceil(template.creditCost), amount: formatCredits(template.creditCost) });
  // The picture takes the template's real shape, so a landscape video shows as landscape.
  const shape = shapeOf(template.aspectRatio);

  return (
    <Link
      href={`/templates/${template.id}${query}`}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      className={`group block rounded-[18px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${className}`}
    >
      <div
        style={{ aspectRatio: shape.css }}
        className="relative w-full overflow-hidden rounded-[18px] bg-white/5 shadow-[0_14px_34px_rgba(0,0,0,0.35)]"
      >
        <div className="absolute inset-0 transition-transform duration-500 ease-out group-hover:scale-[1.04]">
          {src ? (
            previewIsVideo ? (
              // Loads only while on screen (and, with a thumbnail, only while hovered): see LazyVideo.
              <LazyVideo src={src} poster={template.posterUrl} label={name} playing={hover} fill />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src} alt={name} loading="lazy" className="absolute inset-0 size-full object-cover" />
            )
          ) : (
            <div role="img" aria-label={name} className="absolute inset-0 bg-brand/20" />
          )}
        </div>
        {template.trending && (
          <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-full bg-black/55 px-2 py-[3px] text-[11px] font-semibold backdrop-blur">
            {t("card.trending")}
          </span>
        )}
      </div>
      <div className="mt-2.5 min-w-0 px-0.5">
        <p className="truncate text-[14px] font-semibold leading-tight">{name}</p>
        <p className="mt-1.5 flex items-center justify-between gap-2 text-[12px] text-foreground/60">
          <span className="min-w-0 truncate">
            {kind} · {detail}
          </span>
          <span className="flex flex-none items-center gap-1.5 font-semibold text-foreground">
            <CreditIcon className="size-4" />
            <span aria-hidden="true">{formatCredits(template.creditCost)}</span>
            <span className="sr-only">{credits}</span>
          </span>
        </p>
      </div>
    </Link>
  );
}
