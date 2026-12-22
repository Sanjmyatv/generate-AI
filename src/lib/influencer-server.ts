import { prisma } from "@/lib/db";
import { getHiggsfieldTask, HIGGSFIELD_OPTIONS_PATH, higgsfieldBaseUrl } from "@/lib/higgsfield";
import { readImageSize } from "@/lib/image-size";
import { parseLook, type InfluencerSummary, type Look } from "@/lib/influencer";
import { sniffImageType } from "@/lib/character-sheet";

/** Uploads live for 24 hours; a copy older than this is replaced, so it can't expire in the middle of a job. */
const COPY_REUSE_MS = 12 * 60 * 60 * 1000;
const MAX_BYTES = 20 * 1024 * 1024;

const SUMMARY = { id: true, name: true, look: true, error: true, contentType: true, taskId: true } as const;
type Row = { id: string; name: string; look: unknown; error: string | null; contentType: string | null; taskId: string };

const toSummary = (r: Row): InfluencerSummary => ({
  id: r.id,
  name: r.name,
  look: parseLook(r.look) ?? ({} as Look),
  status: r.contentType ? "ready" : r.error ? "failed" : "pending",
  ...(r.error ? { error: r.error } : {}),
});

/** Checks an influencer that is still being made, and keeps its picture for good once finished. */
async function refresh(r: Row): Promise<Row> {
  try {
    const task = await getHiggsfieldTask(r.taskId);
    if (task.status === "pending") return r;
    if (task.status === "failed") {
      await prisma.influencer.updateMany({ where: { id: r.id }, data: { error: task.error } });
      return { ...r, error: task.error };
    }
    const res = await fetch(task.videoUrl, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`picture responded with ${res.status}`);
    const data = new Uint8Array(await res.arrayBuffer());
    const contentType = sniffImageType(data);
    if (!contentType || data.byteLength > MAX_BYTES) {
      await prisma.influencer.updateMany({ where: { id: r.id }, data: { error: "invalid_image" } });
      return { ...r, error: "invalid_image" };
    }
    const size = readImageSize(data);
    // updateMany: the user may have deleted it meanwhile.
    await prisma.influencer.updateMany({ where: { id: r.id }, data: { contentType, data, width: size?.width ?? null, height: size?.height ?? null } });
    return { ...r, contentType };
  } catch (e) {
    // A hiccup, not a failed picture: the next check tries again.
    console.error("[influencer] check failed", r.id, e);
    return r;
  }
}

/** The user's influencers, newest first; the ones still being made are checked on the way. */
export async function listInfluencers(userId: string): Promise<InfluencerSummary[]> {
  const rows = await prisma.influencer.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 60, select: SUMMARY });
  return (await Promise.all(rows.map((r) => (r.contentType || r.error ? r : refresh(r))))).map(toSummary);
}

/** An Upload copy of the influencer's picture, which generations use like any photo; null if it isn't this user's or isn't ready. */
export async function influencerUploadId(userId: string, id: string): Promise<string | null> {
  const found = await prisma.influencer.findFirst({ where: { id, userId, contentType: { not: null } }, select: { uploadId: true } });
  if (!found) return null;
  if (found.uploadId) {
    const copy = await prisma.upload.findFirst({
      where: { id: found.uploadId, createdAt: { gt: new Date(Date.now() - COPY_REUSE_MS) } },
      select: { id: true },
    });
    if (copy) return copy.id;
  }
  const picture = await prisma.influencer.findUnique({ where: { id }, select: { data: true, contentType: true, width: true, height: true } });
  if (!picture?.data || !picture.contentType) return null;
  const upload = await prisma.upload.create({
    data: { ownerKey: `u:${userId}`, contentType: picture.contentType, data: picture.data, width: picture.width, height: picture.height },
    select: { id: true },
  });
  await prisma.influencer.updateMany({ where: { id }, data: { uploadId: upload.id } });
  return upload.id;
}

/**
 * Higgsfield's live option pictures as "category:option" -> address ("" when it has none). Null when the catalogue can't
 * be read: the maker then shows every option as text.
 */
export async function optionPictures(): Promise<Record<string, string> | null> {
  try {
    const res = await fetch(`${higgsfieldBaseUrl()}/${HIGGSFIELD_OPTIONS_PATH}`, { signal: AbortSignal.timeout(8_000), next: { revalidate: 3600 } });
    if (!res.ok) return null;
    const { categories } = (await res.json()) as { categories?: { key: string; tiers: string[]; options: { key: string; img: string | null; tiers: string[] }[] }[] };
    const pictures: Record<string, string> = {};
    for (const c of categories ?? []) {
      if (!c.tiers.includes("normal")) continue;
      for (const o of c.options) {
        if (o.tiers.includes("normal")) pictures[`${c.key}:${o.key}`] = o.img && /^https:\/\/[a-z]+\.higgsfield\.ai\//.test(o.img) ? o.img : "";
      }
    }
    return Object.keys(pictures).length ? pictures : null;
  } catch (e) {
    console.error("[influencer] options unavailable", e);
    return null;
  }
}
