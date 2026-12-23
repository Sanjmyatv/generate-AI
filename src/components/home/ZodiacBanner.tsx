import Link from "next/link";
import { Reveal } from "@/components/Reveal";
import { zodiacSymbols } from "@/app/zodiac-2027/fonts";
import { getT } from "@/lib/i18n/server";
import { SIGNS, ZODIAC_PAGE, ZODIAC_YEAR } from "@/lib/zodiac";

/** The home page's golden invitation to the free 2027 Zodiac Vision, right above Trending. */
export async function ZodiacBanner() {
  const { t } = await getT();
  return (
    <section className={`${zodiacSymbols.variable} pb-[clamp(40px,6vw,72px)]`}>
      <Reveal className="relative overflow-hidden rounded-[32px] border border-amber-200/35 bg-[radial-gradient(120%_140%_at_85%_10%,rgba(247,210,122,0.28),rgba(80,40,140,0.35)_40%,rgba(8,4,24,0.92)_75%)] p-6 shadow-[0_0_80px_rgba(226,169,59,0.18),inset_0_1px_0_rgba(255,246,214,0.25)] sm:p-10">
        {/* The twelve signs, scattered faintly like stars. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 select-none">
          {SIGNS.map((s, i) => (
            <span
              key={s.id}
              className="zodiac-glyph absolute text-amber-200/20"
              style={{ left: `${52 + ((i * 37) % 44)}%`, top: `${8 + ((i * 53) % 80)}%`, fontSize: `${22 + ((i * 7) % 26)}px` }}
            >
              {s.symbol}
              {"︎"}
            </span>
          ))}
        </div>
        <div className="relative grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_auto]">
          <div className="max-w-xl">
            <span className="inline-block rounded-full border border-amber-200/50 bg-amber-200/10 px-3 py-1 text-[12px] font-bold uppercase tracking-[0.18em] text-amber-100">
              {t("zodiac.banner.eyebrow")}
            </span>
            <h2 className="mt-4 text-balance text-[clamp(30px,4.4vw,54px)] font-semibold leading-[1.02] tracking-[-0.035em] text-gold">
              {t("zodiac.banner.title")}
            </h2>
            <p className="mt-3 text-pretty text-[16px] leading-relaxed text-foreground/80">{t("zodiac.banner.text")}</p>
            <Link href={ZODIAC_PAGE} className="btn-gold mt-6 max-md:w-full">
              {t("zodiac.banner.cta")} <span aria-hidden="true">→</span>
            </Link>
          </div>
          <p aria-hidden="true" className="text-gold hidden text-[clamp(90px,12vw,180px)] font-semibold leading-none tracking-[-0.05em] md:block">
            {ZODIAC_YEAR}
          </p>
        </div>
      </Reveal>
    </section>
  );
}
