"use server";

import { requireAdmin } from "@/lib/admin";
import { prisma } from "@/lib/db";
import { HiggsfieldError, submitAiInfluencer } from "@/lib/higgsfield";
import { influencerRequest, MAX_DETAILS, MAX_INFLUENCER_NAME, parseLook, plainLine, type InfluencerSummary, type Look } from "@/lib/influencer";
import { listInfluencers } from "@/lib/influencer-server";

/** The admin's own influencers (also moves finished ones from "being made" to "ready"). */
export async function influencersAction(): Promise<InfluencerSummary[]> {
  return listInfluencers((await requireAdmin()).id);
}

export async function createInfluencerAction(input: { look: Look; name: string; details: string }): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const admin = await requireAdmin();
  const look = parseLook(input?.look);
  if (!look) return { ok: false, error: "Invalid choices." };
  if (typeof input.name !== "string" || typeof input.details !== "string" || input.details.length > MAX_DETAILS) return { ok: false, error: "Invalid request." };
  const name = plainLine(input.name).slice(0, MAX_INFLUENCER_NAME) || `Influencer ${(await prisma.influencer.count({ where: { userId: admin.id } })) + 1}`;
  try {
    const taskId = await submitAiInfluencer(influencerRequest(look, input.details));
    const created = await prisma.influencer.create({ data: { userId: admin.id, name, look, taskId }, select: { id: true } });
    return { ok: true, id: created.id };
  } catch (e) {
    console.error("[influencer] create failed", e);
    return { ok: false, error: e instanceof HiggsfieldError ? `Higgsfield: ${e.message}${e.detail ? ` (${e.detail})` : ""}` : "Could not create the influencer." };
  }
}

export async function deleteInfluencerAction(id: string): Promise<void> {
  const admin = await requireAdmin();
  if (typeof id === "string") await prisma.influencer.deleteMany({ where: { id, userId: admin.id } });
}
