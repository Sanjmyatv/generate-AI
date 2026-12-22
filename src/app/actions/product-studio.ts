"use server";

import { headers } from "next/headers";
import { requireAdmin } from "@/lib/admin";
import { baseUrlFromHeaders } from "@/lib/actor";
import { prisma } from "@/lib/db";
import { estimateImageEditUsd, HiggsfieldError, submitImageEdit } from "@/lib/higgsfield";
import { influencerUploadId } from "@/lib/influencer-server";
import { creditsForCostUsd } from "@/lib/pricing";
import { getPricingConfig } from "@/lib/pricing-settings";
import { MAX_NOTE, productPrompt, SHOTS, validateProductInput, type ProductInput } from "@/lib/product-studio";

/** The product photos always use Marketing Studio 2.5 Sunburst. */
const MODEL = "sunburst" as const;

type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

const failure = (e: unknown, what: string) => {
  console.error(`[product-studio] ${what}`, e);
  return e instanceof HiggsfieldError ? `Higgsfield: ${e.message}${e.detail ? ` (${e.detail})` : ""}` : `Could not ${what}.`;
};

/** The photos' public addresses in the order the prompt names them (front, back, detail, model), or what is missing. */
async function photosFor(userId: string, input: ProductInput): Promise<Result<{ urls: string[] }>> {
  const uploads = [input.front, input.back, input.detail].filter((id): id is string => id !== null);
  if (input.model) {
    const id = input.model.kind === "upload" ? input.model.id : await influencerUploadId(userId, input.model.id);
    if (!id) return { ok: false, error: "That influencer is no longer saved. Choose another." };
    uploads.push(id);
  }
  // Uploads are deleted after 24 hours; without this check Higgsfield would fail with no useful reason.
  const wanted = new Set(uploads);
  const found = await prisma.upload.count({ where: { id: { in: [...wanted] } } });
  if (found !== wanted.size) return { ok: false, error: "A photo has expired (they are kept for 24 hours). Upload it again." };
  const base = baseUrlFromHeaders(await headers());
  return { ok: true, urls: uploads.map((id) => `${base}/api/uploads/${id}`) };
}

const request = (input: ProductInput, imageUrls: string[], prompt: string) => ({
  imageUrls,
  prompt,
  quality: input.quality,
  resolution: input.resolution,
  aspectRatio: input.ratio,
  model: MODEL,
});

/** What one photo and the set of four would cost, in USD and in a customer's credits. */
export async function productCostAction(input: ProductInput): Promise<Result<{ usdEach: number; creditsEach: number; creditsTotal: number }>> {
  const admin = await requireAdmin();
  const invalid = validateProductInput(input);
  if (invalid) return { ok: false, error: invalid };
  try {
    const photos = await photosFor(admin.id, input);
    if (!photos.ok) return photos;
    const usdEach = await estimateImageEditUsd(request(input, photos.urls, productPrompt(input, 0)));
    const creditsEach = creditsForCostUsd(usdEach, await getPricingConfig(), "image");
    return { ok: true, usdEach, creditsEach, creditsTotal: creditsEach * SHOTS };
  } catch (e) {
    return { ok: false, error: failure(e, "get the price") };
  }
}

export interface StartedShot {
  shot: number;
  id: string | null;
  error?: string;
}

/**
 * Starts the given shots (all four, or one to redo it with a note about what was wrong). Each shot reports on its own:
 * one that fails to start never hides the others, which are already paid for.
 */
export async function startProductAction(input: ProductInput, shots: number[], note = ""): Promise<Result<{ started: StartedShot[] }>> {
  const admin = await requireAdmin();
  const invalid = validateProductInput(input);
  if (invalid) return { ok: false, error: invalid };
  if (!Array.isArray(shots) || shots.length < 1 || shots.length > SHOTS || new Set(shots).size !== shots.length) return { ok: false, error: "Invalid request." };
  if (!shots.every((s) => Number.isInteger(s) && s >= 0 && s < SHOTS)) return { ok: false, error: "Invalid request." };
  if (typeof note !== "string" || note.length > MAX_NOTE) return { ok: false, error: `Note: up to ${MAX_NOTE} characters.` };
  try {
    const photos = await photosFor(admin.id, input);
    if (!photos.ok) return photos;
    const results = await Promise.allSettled(shots.map((s) => submitImageEdit(request(input, photos.urls, productPrompt(input, s, note)))));
    return {
      ok: true,
      started: results.map((r, i) =>
        r.status === "fulfilled" ? { shot: shots[i], id: r.value } : { shot: shots[i], id: null, error: failure(r.reason, "start the photo") },
      ),
    };
  } catch (e) {
    return { ok: false, error: failure(e, "start the photos") };
  }
}
