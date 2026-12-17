import { PosterStudio } from "@/components/admin/PosterStudio";

export const dynamic = "force-dynamic";

/** Step 1 of the flow: the Poster Studio, as an admin-only test before it opens to customers. */
export default function PosterStudioPage() {
  return (
    <div className="space-y-5 pt-6">
      <div>
        <h1 className="text-2xl font-bold">Poster Studio (test)</h1>
        <p className="text-sm text-foreground/60">
          Admin only. Business posters with Marketing Studio 2.5 Sunburst. Each poster is a real Higgsfield generation; your credits
          are not charged.
        </p>
      </div>
      <PosterStudio />
    </div>
  );
}
