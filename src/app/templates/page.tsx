import type { Metadata } from "next";
import { TemplateLibrary } from "@/components/TemplateLibrary";
import { getT } from "@/lib/i18n/server";
import { getDiscoveryData } from "@/lib/queries";
import { hotFirst } from "@/lib/template-order";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ type?: string }> };

const kindOf = (type: string | undefined) => (type === "image" ? "image" : "video");

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const [{ type }, { t }] = await Promise.all([searchParams, getT()]);
  return { title: `${t(kindOf(type) === "image" ? "disc.imagesTitle" : "disc.videosTitle")} · zyro.ai` };
}

/** Every template of one kind: `?type=video` (the default) or `?type=image`. */
export default async function TemplatesPage({ searchParams }: Props) {
  const [{ type }, { categories, templates, trending }, { t }] = await Promise.all([searchParams, getDiscoveryData(), getT()]);
  const kind = kindOf(type);
  return (
    <div className="pb-16 pt-4 lg:pt-8">
      <TemplateLibrary
        key={kind}
        one={kind}
        templates={hotFirst(templates, trending?.ids ?? []).filter((x) => x.type === kind)}
        categories={categories}
        heading={
          <h1 className="text-[24px] font-semibold tracking-[-0.01em] lg:text-[28px]">
            {t(kind === "image" ? "disc.imagesTitle" : "disc.videosTitle")}
          </h1>
        }
      />
    </div>
  );
}
