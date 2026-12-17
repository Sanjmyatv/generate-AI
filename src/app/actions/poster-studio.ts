"use server";

import { headers } from "next/headers";
import { requireAdmin } from "@/lib/admin";
import { baseUrlFromHeaders } from "@/lib/actor";
import { estimateImageEditUsd, getHiggsfieldTask, HiggsfieldError, submitImageEdit } from "@/lib/higgsfield";
import { creditsForCostUsd } from "@/lib/pricing";
import { getPricingConfig } from "@/lib/pricing-settings";
import {
  POSTER_RATIOS,
  POSTER_RESOLUTIONS,
  POSTER_TEXT_FIELDS,
  posterEditPrompt,
  posterPrompt,
  validatePosterInput,
  type PosterInput,
  type PosterText,
} from "@/lib/poster-studio";

/** Poster Studio always renders with 2.5 Sunburst at High quality. */
const MODEL = "sunburst" as const;
const QUALITY = "high" as const;
const VARIATIONS = 3;

type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

const failure = (e: unknown, what: string) => {
  console.error(`[poster-studio] ${what}`, e);
  return e instanceof HiggsfieldError
    ? `Higgsfield: ${e.message}${e.detail ? ` (${e.detail})` : ""}`
    : `Could not ${what}.`;
};

async function imageUrlsFor(uploadIds: string[]) {
  const base = baseUrlFromHeaders(await headers());
  return uploadIds.map((id) => `${base}/api/uploads/${id}`);
}

/** Step 6: what one poster and the set of three cost, in USD and in the credits a customer would pay. */
export async function posterCostAction(
  input: PosterInput,
): Promise<Result<{ usdEach: number; creditsEach: number; creditsTotal: number }>> {
  await requireAdmin();
  const invalid = validatePosterInput(input);
  if (invalid) return { ok: false, error: invalid };
  try {
    const imageUrls = await imageUrlsFor(input.uploadIds);
    const usdEach = await estimateImageEditUsd({
      imageUrls,
      prompt: posterPrompt(input, 0),
      quality: QUALITY,
      resolution: input.resolution,
      aspectRatio: input.ratio,
      model: MODEL,
    });
    const creditsEach = creditsForCostUsd(usdEach, await getPricingConfig(), "image");
    return { ok: true, usdEach, creditsEach, creditsTotal: creditsEach * VARIATIONS };
  } catch (e) {
    return { ok: false, error: failure(e, "get the price") };
  }
}

/** Step 7: starts three variations (one per layout) and returns Higgsfield's request ids. */
export async function startPostersAction(input: PosterInput): Promise<Result<{ ids: string[] }>> {
  await requireAdmin();
  const invalid = validatePosterInput(input);
  if (invalid) return { ok: false, error: invalid };
  try {
    const imageUrls = await imageUrlsFor(input.uploadIds);
    const ids = await Promise.all(
      Array.from({ length: VARIATIONS }, (_, i) =>
        submitImageEdit({
          imageUrls,
          prompt: posterPrompt(input, i),
          quality: QUALITY,
          resolution: input.resolution,
          aspectRatio: input.ratio,
          model: MODEL,
        }),
      ),
    );
    return { ok: true, ids };
  } catch (e) {
    return { ok: false, error: failure(e, "start the posters") };
  }
}

export interface PosterJobStatus {
  id: string;
  status: "pending" | "completed" | "failed";
  url?: string;
  error?: string;
}

/** Polled by the page until every poster is finished. */
export async function posterStatusAction(ids: string[]): Promise<PosterJobStatus[]> {
  await requireAdmin();
  return Promise.all(
    ids.slice(0, 12).map(async (id): Promise<PosterJobStatus> => {
      try {
        const task = await getHiggsfieldTask(id);
        if (task.status === "completed") return { id, status: "completed", url: task.videoUrl };
        if (task.status === "failed") return { id, status: "failed", error: task.error };
        return { id, status: "pending" };
      } catch (e) {
        return { id, status: "pending", error: failure(e, "check the poster") };
      }
    }),
  );
}

/** Step 9: re-renders the chosen poster with changed text and/or colours. */
export async function editPosterAction(input: {
  sourceId: string;
  before: PosterText;
  after: PosterText;
  colourNote: string;
  ratio: PosterInput["ratio"];
  resolution: PosterInput["resolution"];
}): Promise<Result<{ id: string }>> {
  await requireAdmin();
  for (const f of POSTER_TEXT_FIELDS) {
    if (typeof input.after?.[f.key] !== "string" || input.after[f.key].length > 120) return { ok: false, error: `${f.label}: up to 120 characters.` };
    if (typeof input.before?.[f.key] !== "string") return { ok: false, error: "Choose a poster first." };
  }
  if (!POSTER_RATIOS.includes(input.ratio) || !POSTER_RESOLUTIONS.includes(input.resolution)) return { ok: false, error: "Choose a ratio and size." };
  if (typeof input.colourNote !== "string" || input.colourNote.length > 300) return { ok: false, error: "Colour note: up to 300 characters." };
  const prompt = posterEditPrompt(input.before, input.after, input.colourNote);
  if (!prompt) return { ok: false, error: "Change some text or describe a colour change first." };
  try {
    // The poster's own URL comes from Higgsfield, never from the browser.
    const source = await getHiggsfieldTask(input.sourceId);
    if (source.status !== "completed") return { ok: false, error: "That poster is not finished." };
    const id = await submitImageEdit({
      imageUrls: [source.videoUrl],
      prompt,
      quality: QUALITY,
      resolution: input.resolution,
      aspectRatio: input.ratio,
      model: MODEL,
    });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: failure(e, "edit the poster") };
  }
}

export interface CheckRow {
  label: string;
  ok: boolean;
  detail: string;
}

/**
 * Finds which setting makes Higgsfield fail: sends small test requests that each change one thing from a known-good
 * baseline (2.0 Alpha, photo, 1K, Low, Auto) and reports which were accepted. Accepted ones are real, cheap renders.
 */
export async function checkHiggsfieldAction(uploadId: string | null): Promise<CheckRow[]> {
  await requireAdmin();
  const photo = typeof uploadId === "string" && /^[\w-]{6,80}$/.test(uploadId) ? await imageUrlsFor([uploadId]) : [];
  const simple = "A clean studio product photo on a plain background.";
  const poster = posterPrompt(
    {
      category: "cafe",
      direction: "giant-type",
      ratio: "3:4",
      resolution: "1k",
      uploadIds: photo.length ? ["x"] : [],
      hasStyle: false,
      hasLogo: false,
      hasProduct: photo.length > 0,
      text: { business: "Talkh & Coffee", headline: "ШИНЭ АМТ", subheadline: "Чацарганатай латте", price: "8,900₮", date: "", contact: "" },
    },
    0,
  );
  type Case = { label: string; model: "alpha" | "sunburst"; images: string[]; resolution: "1k" | "2k"; quality: "low" | "high"; ratio: string; prompt: string };
  const base: Omit<Case, "label"> = { model: "alpha", images: photo, resolution: "1k", quality: "low", ratio: "auto", prompt: simple };
  const cases: Case[] = [
    { ...base, label: "2.0 Alpha · photo · 1K Low · auto (baseline)" },
    { ...base, model: "sunburst", label: "Sunburst · photo · 1K Low · auto" },
    { ...base, model: "sunburst", images: [], label: "Sunburst · no photo · 1K Low · auto" },
    { ...base, model: "sunburst", ratio: "3:4", label: "Sunburst · photo · 1K Low · 3:4" },
    { ...base, model: "sunburst", quality: "high", label: "Sunburst · photo · 1K High · auto" },
    { ...base, model: "sunburst", prompt: poster, label: "Sunburst · photo · 1K Low · poster prompt (Mongolian)" },
  ];
  const rows: CheckRow[] = [];
  // One at a time, so a failure is clearly tied to its settings.
  for (const c of cases) {
    try {
      const id = await submitImageEdit({ imageUrls: c.images, prompt: c.prompt, quality: c.quality, resolution: c.resolution, aspectRatio: c.ratio, model: c.model });
      rows.push({ label: c.label, ok: true, detail: `accepted (${id.slice(0, 8)})` });
    } catch (e) {
      rows.push({
        label: c.label,
        ok: false,
        detail: e instanceof HiggsfieldError ? `${e.status ?? ""} ${e.detail ?? e.message}`.trim() : String(e),
      });
    }
  }
  return rows;
}
