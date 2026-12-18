import { prisma } from "@/lib/db";
import { getActor } from "@/lib/actor";

export const dynamic = "force-dynamic";

/**
 * POST /api/character-sheet/use
 * Makes a short-lived upload copy of the user's saved character sheet and returns its id, so a generation uses it
 * exactly like a photo it was given (the copy is cleaned up with the other uploads; the saved sheet stays).
 */
export async function POST() {
  const actor = await getActor();
  if (!actor.userId) return Response.json({ error: "login_required" }, { status: 401 });
  const sheet = await prisma.characterSheet.findUnique({
    where: { userId: actor.userId },
    select: { data: true, contentType: true, width: true, height: true },
  });
  if (!sheet) return Response.json({ error: "no_sheet" }, { status: 404 });
  const upload = await prisma.upload.create({
    data: { ownerKey: `u:${actor.userId}`, ...sheet },
    select: { id: true },
  });
  return Response.json({ id: upload.id }, { status: 201 });
}
