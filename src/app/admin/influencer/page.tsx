import { InfluencerStudio } from "@/components/admin/InfluencerStudio";
import { requireAdmin } from "@/lib/admin";
import { listInfluencers, optionPictures } from "@/lib/influencer-server";
import { getInfluencerVideos } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** Build a person by tapping, then use them in videos and product photos: an admin-only test before it opens to customers. */
export default async function InfluencerPage({ searchParams }: { searchParams: Promise<{ i?: string }> }) {
  const admin = await requireAdmin();
  const [{ i }, influencers, pictures, videos] = await Promise.all([searchParams, listInfluencers(admin.id), optionPictures(), getInfluencerVideos()]);
  return <InfluencerStudio initial={influencers} pictures={pictures} videos={videos} initialId={i} />;
}
