import type { Metadata } from "next";
import { CreateFlow } from "@/components/CreateFlow";
import { getT } from "@/lib/i18n/server";
import { getDiscoveryData } from "@/lib/queries";
import { hotFirst } from "@/lib/template-order";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: `${t("create.title")} · zyro.ai` };
}

/** Add a photo, then pick a template: the middle tab on phones. The most used templates come first. */
export default async function CreatePage() {
  const { templates, categories, trending } = await getDiscoveryData();
  return <CreateFlow templates={hotFirst(templates, trending?.ids ?? [])} categories={categories} />;
}
