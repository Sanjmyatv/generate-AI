import { ProductStudio } from "@/components/admin/ProductStudio";

export const dynamic = "force-dynamic";

/** Shop photos from one phone photo of an item: an admin-only test before it opens to customers. */
export default function ProductStudioPage() {
  return (
    <div className="space-y-5 pt-6">
      <div>
        <h1 className="text-2xl font-bold">Product Studio (test)</h1>
        <p className="text-sm text-foreground/60">
          Admin only. Shop photos with Marketing Studio 2.5 Sunburst. Each photo is a real, paid Higgsfield generation; your credits
          are not charged.
        </p>
      </div>
      <ProductStudio />
    </div>
  );
}
