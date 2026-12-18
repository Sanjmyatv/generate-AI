import { prisma } from "@/lib/db";
import { getActor } from "@/lib/actor";

export const dynamic = "force-dynamic";

/** GET /api/character-sheet/image: the signed-in user's saved character sheet, for its thumbnail. Owner only. */
export async function GET() {
  const actor = await getActor();
  if (!actor.userId) return new Response("Not found", { status: 404 });
  const sheet = await prisma.characterSheet.findUnique({
    where: { userId: actor.userId },
    select: { data: true, contentType: true },
  });
  if (!sheet) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(sheet.data), {
    headers: {
      "Content-Type": sheet.contentType,
      "Cache-Control": "private, no-cache",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
