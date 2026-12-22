import { ProductStudio } from "@/components/admin/ProductStudio";
import { requireAdmin } from "@/lib/admin";
import { listInfluencers } from "@/lib/influencer-server";

export const dynamic = "force-dynamic";

/** Shop photos from one phone photo of an item, shown by the user's AI influencer: an admin-only test. */
export default async function ProductStudioPage({ searchParams }: { searchParams: Promise<{ i?: string }> }) {
  const admin = await requireAdmin();
  const [{ i }, influencers] = await Promise.all([searchParams, listInfluencers(admin.id)]);
  return <ProductStudio influencers={influencers.filter((x) => x.status === "ready")} initialId={i} />;
}
