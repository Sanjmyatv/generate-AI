import Link from "next/link";
import { HeroCarousel, type HeroSlide } from "@/components/home/HeroCarousel";
import { MagicIcon } from "@/components/MagicIcon";
import { getT } from "@/lib/i18n/server";

/**
 * The home page's top: a compact headline with a soft glow, the carousel of templates, then the two actions in one
 * slim row, so the templates start high up, on phones above all.
 */
export async function Hero({ slides }: { slides: HeroSlide[] }) {
  const { t } = await getT();
  return (
    <section className="pb-[clamp(28px,5vw,56px)] pt-[clamp(18px,3.5vw,40px)]">
      <div className="mx-auto mb-[clamp(18px,3vw,32px)] max-w-[860px] px-2 text-center">
        <h1 className="text-balance text-[clamp(28px,4.4vw,54px)] font-bold leading-[1.05] tracking-[-0.04em] [text-shadow:0_0_28px_rgba(122,162,255,0.55),0_0_60px_rgba(47,91,255,0.35)]">
          {t("hero.title1")} <span className="text-gradient [filter:drop-shadow(0_0_18px_rgba(122,162,255,0.6))] [text-shadow:none]">{t("hero.title2")}</span>
          {t("hero.title3")}
        </h1>
        <p className="mx-auto mt-3 max-w-[600px] text-pretty text-[clamp(14px,1.5vw,17px)] font-light leading-[1.55] text-foreground/75 [text-shadow:0_0_18px_rgba(47,91,255,0.35)]">
          {t("hero.desc")}
        </p>
      </div>
      {/* Full screen width (past the page padding), clipped at the edges so the side cards never widen the page. */}
      <div className="-mx-3 overflow-x-clip px-3 sm:-mx-4 sm:px-4 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8">
        <HeroCarousel slides={slides} />
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        <Link href="/create" className="btn-primary btn-compact">
          <MagicIcon /> {t("nav.create")}
        </Link>
        <Link href="#how" className="btn-glass btn-compact">
          {t("hero.how")}
        </Link>
      </div>
    </section>
  );
}
