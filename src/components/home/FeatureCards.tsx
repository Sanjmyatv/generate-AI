import Link from "next/link";
import type { ReactNode } from "react";
import { CreditIcon } from "@/components/CreditIcon";
import { LazyVideo } from "@/components/LazyVideo";
import { MagicIcon } from "@/components/MagicIcon";
import { formatCredits } from "@/config/pricing";
import { templateName } from "@/lib/i18n/content";
import { getT } from "@/lib/i18n/server";
import { VIDEO_EXT } from "@/lib/template-order";
import { ZODIAC_PAGE } from "@/lib/zodiac";
import type { Template } from "@/types";

function Picture({ template, play = false }: { template: Template | undefined; play?: boolean }) {
  const src = template?.previewUrl;
  if (!src) return null;
  if (VIDEO_EXT.test(src)) return <LazyVideo src={src} poster={template.posterUrl} label="" playing={play} fill />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className="absolute inset-0 size-full object-cover object-[50%_30%]" />;
}

function Card({ href, media, children }: { href: string; media: ReactNode; children: ReactNode }) {
  return (
    <Link href={href} data-lit="" className="feature-card">
      <span className="wall-media">{media}</span>
      <span className="absolute inset-x-5 bottom-5 z-[2] block">{children}</span>
    </Link>
  );
}

const sub = "mt-1.5 flex items-center gap-1.5 text-[14px] text-white/75";
const small = "text-[21px] font-semibold leading-[1.18] tracking-[-0.01em]";

/**
 * The top of the home page: make a video (the admin's hero template plays in it), change a photo, and the 2027 Zodiac
 * Vision, or a trending template while the zodiac is not promoted. On phones the cards slide sideways.
 */
export async function FeatureCards({ hero, image, third, zodiac }: { hero?: Template; image?: { template: Template; from: number }; third?: Template; zodiac: boolean }) {
  const { t, locale } = await getT();
  return (
    <div className="feature-row no-scrollbar">
      <Card href="/create" media={<Picture template={hero} play />}>
        <h1 className="max-w-[12em] text-balance text-[25px] font-semibold leading-[1.15] tracking-[-0.015em] lg:text-[32px]">{t("home.videoTitle")}</h1>
        <span className={sub}>{t("home.videoSub")}</span>
        <span className="btn-primary mt-4">
          <MagicIcon /> {t("home.videoCta")}
        </span>
      </Card>
      {image && (
        <Card href="/templates?type=image" media={<Picture template={image.template} />}>
          <h2 className={small}>{t("home.imageTitle")}</h2>
          <span className={sub}>
            <CreditIcon /> {t("home.imageFrom", { amount: formatCredits(image.from) })}
          </span>
        </Card>
      )}
      {zodiac ? (
        // eslint-disable-next-line @next/next/no-img-element
        <Card href={ZODIAC_PAGE} media={<img src="/brand/zodiac-card.jpg" alt="" className="absolute inset-0 size-full object-cover object-[50%_20%]" />}>
          <h2 className={small}>{t("home.zodiacTitle")}</h2>
          <span className={sub}>{t("home.zodiacSub")}</span>
        </Card>
      ) : (
        third && (
          <Card href={`/templates/${third.id}`} media={<Picture template={third} />}>
            <h2 className={`${small} line-clamp-2`}>{templateName(third, locale)}</h2>
            <span className={sub}>
              <CreditIcon /> {t("card.credit", { count: Math.ceil(third.creditCost), amount: formatCredits(third.creditCost) })}
            </span>
          </Card>
        )
      )}
    </div>
  );
}
