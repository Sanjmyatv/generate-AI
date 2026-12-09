import { Discovery } from "@/components/home/Discovery";
import { Hero } from "@/components/home/Hero";
import type { HeroSlide } from "@/components/home/HeroCarousel";
import { HowItWorks, PricingTeaser } from "@/components/home/HowItWorks";
import { TrendingSpotlight } from "@/components/home/TrendingSpotlight";
import { ZodiacBanner } from "@/components/home/ZodiacBanner";
import { templateName } from "@/lib/i18n/content";
import { getT } from "@/lib/i18n/server";
import { getDiscoveryData } from "@/lib/queries";
import { ZODIAC_PAGE } from "@/lib/zodiac";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [{ templates, trending }, { t, locale }] = await Promise.all([getDiscoveryData(), getT()]);
  const zodiacOn = process.env.ZODIAC_BANNER === "1";

  // The hero's big card: the template chosen in /admin ("Set as hero"). With none chosen (or it is hidden), the top
  // trending video, else any video with a preview, else any template.
  const withPreview = templates.filter((t) => t.previewUrl);
  const trendingIds = trending?.ids ?? [];
  const featured =
    templates.find((t) => t.heroFeatured) ??
    trendingIds.map((id) => withPreview.find((t) => t.id === id && t.type === "video")).find(Boolean) ??
    withPreview.find((t) => t.type === "video") ??
    withPreview[0];

  // The Trending section: the templates added in /admin ("Add to Trending"), in the order they were added. With fewer
  // than three, the most-used templates with a preview fill it up to three. With none at all, it is left out.
  const chosen = templates
    .filter((t) => t.trendingFeaturedAt)
    .sort((a, b) => a.trendingFeaturedAt!.localeCompare(b.trendingFeaturedAt!));
  const fill = trendingIds
    .map((id) => withPreview.find((t) => t.id === id))
    .filter((t): t is (typeof templates)[number] => Boolean(t) && !chosen.includes(t!));
  const spotlight = [...chosen, ...fill.slice(0, Math.max(0, 3 - chosen.length))];

  // The hero carousel: the 2027 Zodiac Vision (while it is promoted), the hero template, then Trending and other
  // templates with a preview, videos first. At most eight, each once.
  const order = [
    ...(featured ? [featured] : []),
    ...spotlight,
    ...withPreview.filter((t) => t.type === "video"),
    ...withPreview,
  ];
  const picked = [...new Map(order.map((t) => [t.id, t])).values()].slice(0, zodiacOn ? 7 : 8);
  const slides: HeroSlide[] = [
    ...(zodiacOn
      ? [{ id: "zodiac", href: ZODIAC_PAGE, title: t("zodiac.banner.title"), subtitle: t("zodiac.banner.eyebrow"), media: null, poster: null, gold: true }]
      : []),
    ...picked.map((tpl) => ({
      id: tpl.id,
      href: `/templates/${tpl.id}`,
      title: templateName(tpl, locale),
      subtitle:
        tpl.type === "video"
          ? `${t("card.kindVideo")}${tpl.durationSeconds ? ` · ${t("card.seconds", { count: tpl.durationSeconds })}` : ""}`
          : `${t("card.kindImage")} · ${t("card.photo", { count: tpl.requiredPhotoCount })}`,
      media: tpl.previewUrl,
      poster: tpl.posterUrl,
    })),
  ];

  return (
    <div className="w-full">
      <Hero slides={slides} />
      {/* Shown once the 2027 Zodiac Vision is tested live: set ZODIAC_BANNER=1 on the server. */}
      {zodiacOn && <ZodiacBanner />}
      {spotlight.length > 0 && <TrendingSpotlight templates={spotlight} label={trending?.label ?? t("disc.trendingChip")} />}
      {/* Videos and images, each one sliding row; "Бүгдийг харах" opens /templates. */}
      <Discovery templates={templates} />
      <PricingTeaser />
      {/* At the bottom; the hero's "how it works" button jumps here (#how). */}
      <HowItWorks />
    </div>
  );
}
