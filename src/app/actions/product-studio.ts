"use server";

import { headers } from "next/headers";
import { requireAdmin } from "@/lib/admin";
import { baseUrlFromHeaders } from "@/lib/actor";
import { storeAsset } from "@/lib/assets";
import { prisma } from "@/lib/db";
import { estimateImageEditUsd, getHiggsfieldTask, HiggsfieldError, submitAiInfluencer, submitImageEdit } from "@/lib/higgsfield";
import { assetPath } from "@/lib/media";
import { creditsForCostUsd } from "@/lib/pricing";
import { getPricingConfig } from "@/lib/pricing-settings";
import {
  influencerModel,
  MAX_NOTE,
  MODEL_MAKERS,
  MODEL_PRESETS,
  modelPrompt,
  productPrompt,
  SHOTS,
  validateProductInput,
  type ModelMaker,
  type ModelPreset,
  type ProductInput,
} from "@/lib/product-studio";

/** The product photos always use Marketing Studio 2.5 Sunburst. */
const MODEL = "sunburst" as const;

type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

const failure = (e: unknown, what: string) => {
  console.error(`[product-studio] ${what}`, e);
  return e instanceof HiggsfieldError ? `Higgsfield: ${e.message}${e.detail ? ` (${e.detail})` : ""}` : `Could not ${what}.`;
};

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** The photos' public addresses in the order the prompt names them (front, back, detail, model), or what is missing. */
async function photosFor(input: ProductInput): Promise<Result<{ urls: string[] }>> {
  const base = baseUrlFromHeaders(await headers());
  const model = input.type === "clothing" ? input.model : null;
  const uploads = [input.front, input.back, input.detail].filter((id): id is string => id !== null);
  if (model?.kind === "upload") uploads.push(model.id);
  // Uploads are deleted after 24 hours; without this check Higgsfield would fail with no useful reason.
  const wanted = new Set(uploads);
  const found = await prisma.upload.count({ where: { id: { in: [...wanted] } } });
  if (found !== wanted.size) return { ok: false, error: "A photo has expired (they are kept for 24 hours). Upload it again." };

  const urls = uploads.map((id) => `${base}/api/uploads/${id}`);
  if (model?.kind === "asset") {
    const asset = await prisma.asset.findUnique({ where: { id: model.id }, select: { contentType: true } });
    const ext = asset && EXT[asset.contentType];
    if (!ext) return { ok: false, error: "That model is no longer saved. Create it again." };
    urls.push(`${base}${assetPath(model.id, ext)}`);
  }
  return { ok: true, urls };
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
  await requireAdmin();
  const invalid = validateProductInput(input);
  if (invalid) return { ok: false, error: invalid };
  try {
    const photos = await photosFor(input);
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
  await requireAdmin();
  const invalid = validateProductInput(input);
  if (invalid) return { ok: false, error: invalid };
  if (!Array.isArray(shots) || shots.length < 1 || shots.length > SHOTS || new Set(shots).size !== shots.length) return { ok: false, error: "Invalid request." };
  if (!shots.every((s) => Number.isInteger(s) && s >= 0 && s < SHOTS)) return { ok: false, error: "Invalid request." };
  if (typeof note !== "string" || note.length > MAX_NOTE) return { ok: false, error: `Note: up to ${MAX_NOTE} characters.` };
  try {
    const photos = await photosFor(input);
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

/** Starts the one-time picture of a ready-made model. */
export async function createModelAction(preset: ModelPreset, maker: ModelMaker): Promise<Result<{ id: string }>> {
  await requireAdmin();
  if (!MODEL_PRESETS.some((m) => m.id === preset)) return { ok: false, error: "Choose a model." };
  if (!MODEL_MAKERS.some((m) => m.id === maker)) return { ok: false, error: "Invalid request." };
  try {
    if (maker === "influencer") return { ok: true, id: await submitAiInfluencer(influencerModel(preset)) };
    const id = await submitImageEdit({ imageUrls: [], prompt: modelPrompt(preset), quality: "high", resolution: "1k", aspectRatio: "3:4", model: MODEL });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: failure(e, "create the model") };
  }
}

/** Keeps a finished model picture for good (Higgsfield's own link can expire). The address comes from Higgsfield, never from the browser. */
export async function saveModelAction(taskId: string): Promise<Result<{ assetId: string; url: string }>> {
  await requireAdmin();
  if (typeof taskId !== "string" || !/^[\w-]{6,80}$/.test(taskId)) return { ok: false, error: "Invalid request." };
  try {
    const task = await getHiggsfieldTask(taskId);
    if (task.status !== "completed") return { ok: false, error: "The model is not finished." };
    const res = await fetch(task.videoUrl, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) return { ok: false, error: "Could not download the model picture." };
    const asset = await storeAsset(new Uint8Array(await res.arrayBuffer()));
    return { ok: true, assetId: asset.id, url: asset.url };
  } catch (e) {
    return { ok: false, error: failure(e, "save the model") };
  }
}
