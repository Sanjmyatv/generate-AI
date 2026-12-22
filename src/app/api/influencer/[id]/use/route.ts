import { getActor } from "@/lib/actor";
import { influencerUploadId } from "@/lib/influencer-server";

export const dynamic = "force-dynamic";

/** POST /api/influencer/{id}/use: an upload id a generation can use like a photo it was given. Owner only. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const [{ id }, actor] = await Promise.all([params, getActor()]);
  if (!actor.userId) return Response.json({ error: "login_required" }, { status: 401 });
  const uploadId = await influencerUploadId(actor.userId, id);
  return uploadId ? Response.json({ id: uploadId }, { status: 201 }) : Response.json({ error: "not_found" }, { status: 404 });
}
