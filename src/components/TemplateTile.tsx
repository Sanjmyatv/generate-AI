"use client";

import Link from "next/link";
import { useState } from "react";
import { CreditIcon } from "@/components/CreditIcon";
import { useLocale, useT } from "@/components/I18nProvider";
import { LazyVideo } from "@/components/LazyVideo";
import { MagicIcon } from "@/components/MagicIcon";
import { formatCredits } from "@/config/pricing";
import { templateName } from "@/lib/i18n/content";
import { VIDEO_EXT } from "@/lib/template-order";
import type { Template } from "@/types";

/**
 * A template on the wall: the picture fills the tile, with its name and price on it. With a mouse (or the keyboard)
 * its video plays and a "Бүтээх" button slides up; the whole tile is the link.
 */
export function TemplateTile({ template }: { template: Template }) {
  const t = useT();
  const name = templateName(template, useLocale());
  const [active, setActive] = useState(false);
  const isVideo = template.type === "video";
  const src = template.previewUrl;
  const detail =
    isVideo && template.durationSeconds
      ? t("card.seconds", { count: template.durationSeconds })
      : t("card.photo", { count: template.requiredPhotoCount });
  const credits = t("card.credit", { count: Math.ceil(template.creditCost), amount: formatCredits(template.creditCost) });

  return (
    <Link
      href={`/templates/${template.id}`}
      // A finger's tap also "enters" the tile; only a mouse starts the video.
      onPointerEnter={(e) => e.pointerType === "mouse" && setActive(true)}
      onPointerLeave={() => setActive(false)}
      onFocus={(e) => e.currentTarget.matches(":focus-visible") && setActive(true)}
      onBlur={() => setActive(false)}
      data-lit=""
      className="wall-tile"
    >
      <span className="wall-media">
        {src && VIDEO_EXT.test(src) ? (
          <LazyVideo src={src} poster={template.posterUrl} label={name} playing={active} fill />
        ) : src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />
        ) : null}
      </span>
      <span className="wall-cap">
        <span className="line-clamp-2 text-[14px] font-semibold leading-tight sm:text-[15.5px]">{name}</span>
        <span className="mt-1.5 flex items-center gap-1.5 text-[12px] text-white/75 sm:text-[13px]">
          <span className="min-w-0 truncate max-sm:hidden">
            {isVideo ? t("card.kindVideo") : t("card.kindImage")} · {detail}
          </span>
          <span className="flex flex-none items-center gap-1.5 font-semibold text-white sm:ml-auto">
            <CreditIcon className="size-4" />
            <span aria-hidden="true">{formatCredits(template.creditCost)}</span>
            <span className="sr-only">{credits}</span>
          </span>
        </span>
        <span className="wall-act" aria-hidden="true">
          <span className="btn-primary btn-compact mb-0.5 mt-3 w-full">
            <MagicIcon /> {t("nav.create")}
          </span>
        </span>
      </span>
    </Link>
  );
}
