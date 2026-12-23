import type { Metadata } from "next";
import { CreateFlow } from "@/components/CreateFlow";
import { getT } from "@/lib/i18n/server";
import { getDiscoveryData } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: `${t("create.title")} · zyro.ai` };
}

/** Add a photo, then pick a template: the middle tab on phones. The most used templates come first. */
export default async function CreatePage() {
  const { templates, categories, trending } = await getDiscoveryData();
  const rank = new Map((trending?.ids ?? []).map((id, i) => [id, i]));
  const sorted = [...templates].sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || 0);
  return <CreateFlow templates={sorted} categories={categories} />;
}
