import { FeatureCards } from "@/components/home/FeatureCards";
import { HowItWorks } from "@/components/home/HowItWorks";
import { TemplateLibrary } from "@/components/TemplateLibrary";
import { getT } from "@/lib/i18n/server";
import { getDiscoveryData } from "@/lib/queries";
import { hotFirst } from "@/lib/template-order";
import { ZODIAC_TEMPLATE_ID } from "@/lib/zodiac";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [{ templates, categories, trending }, { t }] = await Promise.all([getDiscoveryData(), getT()]);
  const hot = hotFirst(templates, trending?.ids ?? []);
  const withPreview = hot.filter((x) => x.previewUrl);

  // The big card: the template chosen in /admin ("Set as hero"), else the most popular video with a preview.
  const hero = templates.find((x) => x.heroFeatured && x.previewUrl) ?? withPreview.find((x) => x.type === "video") ?? withPreview[0];
  // The photo card shows a one-photo image template; the character sheet and the zodiac have their own purpose.
  const images = hot.filter((x) => x.type === "image" && !x.characterSheet && x.id !== ZODIAC_TEMPLATE_ID);
  const imageShown = images.find((x) => x.previewUrl && x.id !== hero?.id) ?? images[0];
  const image = imageShown && { template: imageShown, from: Math.min(...images.map((x) => x.creditCost)) };

  return (
    <div className="pb-16 pt-3 lg:pt-6">
      <FeatureCards
        hero={hero}
        image={image}
        third={withPreview.find((x) => x.id !== hero?.id && x.id !== imageShown?.id)}
        // Promoted once the 2027 Zodiac Vision is tested live: set ZODIAC_BANNER=1 on the server.
        zodiac={process.env.ZODIAC_BANNER === "1"}
      />
      <HowItWorks />
      <div className="mt-9 lg:mt-12">
        <TemplateLibrary
          templates={hot}
          categories={categories}
          heading={<h2 className="text-[20px] font-semibold tracking-[-0.01em] lg:text-[22px]">{t("home.templates")}</h2>}
        />
      </div>
    </div>
  );
}
