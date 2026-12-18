import { prisma } from "@/lib/db";
import { getActor } from "@/lib/actor";
import { isCharacterSheetConfig, sniffImageType } from "@/lib/character-sheet";
import { readImageSize } from "@/lib/image-size";

export const dynamic = "force-dynamic";

const MAX_BYTES = 20 * 1024 * 1024;

/** The finished result's bytes: our stored copy, else the provider's file. */
async function loadResult(generationId: string, outputUrl: string | null): Promise<Uint8Array | null> {
  const stored = await prisma.generationVideo.findUnique({ where: { generationId }, select: { data: true } });
  if (stored) return stored.data;
  if (!outputUrl) return null;
  const res = await fetch(outputUrl, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) return null;
  return new Uint8Array(await res.arrayBuffer());
}

/**
 * POST /api/character-sheet  { generationId }
 * Saves one of the user's character-sheet results as their character sheet (replacing an earlier one).
 */
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor.userId) return Response.json({ error: "login_required" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { generationId?: unknown } | null;
  if (typeof body?.generationId !== "string") return Response.json({ error: "invalid_request" }, { status: 400 });

  const gen = await prisma.generation.findUnique({
    where: { id: body.generationId },
    select: { id: true, userId: true, status: true, deletedAt: true, outputUrl: true, template: { select: { generationConfig: true } } },
  });
  if (!gen || gen.userId !== actor.userId || gen.deletedAt || gen.status !== "COMPLETED") {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  if (!isCharacterSheetConfig(gen.template.generationConfig)) return Response.json({ error: "not_a_sheet" }, { status: 400 });

  let data: Uint8Array | null;
  try {
    data = await loadResult(gen.id, gen.outputUrl);
  } catch {
    data = null;
  }
  if (!data) return Response.json({ error: "unavailable" }, { status: 502 });
  const contentType = sniffImageType(data);
  if (!contentType || data.byteLength > MAX_BYTES) return Response.json({ error: "invalid_image" }, { status: 400 });

  const size = readImageSize(data);
  const sheet = { generationId: gen.id, contentType, data: new Uint8Array(data), width: size?.width ?? null, height: size?.height ?? null };
  await prisma.characterSheet.upsert({
    where: { userId: actor.userId },
    create: { userId: actor.userId, ...sheet },
    update: sheet,
  });
  return Response.json({ ok: true });
}

/** DELETE /api/character-sheet: forgets the user's saved character sheet. */
export async function DELETE() {
  const actor = await getActor();
  if (!actor.userId) return Response.json({ error: "login_required" }, { status: 401 });
  await prisma.characterSheet.deleteMany({ where: { userId: actor.userId } });
  return Response.json({ ok: true });
}
