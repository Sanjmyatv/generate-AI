import { prisma } from "@/lib/db";
import { getActor } from "@/lib/actor";

export const dynamic = "force-dynamic";

/** GET /api/influencer/{id}/image: the influencer's picture. Owner only. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const [{ id }, actor] = await Promise.all([params, getActor()]);
  const found = actor.userId
    ? await prisma.influencer.findFirst({ where: { id, userId: actor.userId }, select: { data: true, contentType: true } })
    : null;
  if (!found?.data || !found.contentType) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(found.data), {
    // The picture never changes, but it is private: a browser copy is only reused for the same sign-in (Vary: Cookie).
    headers: { "Content-Type": found.contentType, "Cache-Control": "private, max-age=86400", Vary: "Cookie", "X-Content-Type-Options": "nosniff" },
  });
}
