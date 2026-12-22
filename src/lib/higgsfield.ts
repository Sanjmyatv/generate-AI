/**
 * Client for Higgsfield Genjutsu motion transfer: swaps the characters/locations/style of a
 * template video for the user's photo(s) while keeping the video's motion. Server-side only.
 *
 *     POST {base}/higgsfield/genjutsu/motion-transfer/v1.0   -> { request_id, status }
 *     GET  {base}/requests/{id}/status                      -> { status, video.url, error }
 *     Auth: Authorization: Key <KEY_ID>:<KEY_SECRET>
 *     Docs: https://console.higgsfield.ai/models/higgsfield/genjutsu/motion-transfer/v1.0
 */
import type { TaskState } from "@/lib/seedance";

const DEFAULT_BASE_URL = "https://api.higgsfield.ai";
/** HIGGSFIELD_BASE_URL points the client at a stand-in server when testing. */
export const higgsfieldBaseUrl = () => process.env.HIGGSFIELD_BASE_URL?.trim().replace(/\/+$/, "") || DEFAULT_BASE_URL;
const MODEL_PATH = "higgsfield/genjutsu/motion-transfer/v1.0";
/** The cheaper variant: uses the first 30 s of the source video and keeps its audio. */
const LIGHT_MODEL_PATH = "higgsfield/genjutsu-light/motion-transfer/v1.0";
/**
 * Genjutsu Object Swap: the same request, but it swaps the referenced object (here: the face) instead of the whole
 * character, so it is used when the user picks "Face swap". Like motion transfer it has a Light variant, priced the
 * same as Light motion transfer; a Light template uses it.
 */
const OBJECT_SWAP_PATH = "higgsfield/genjutsu/object-swap/v1.0";
const LIGHT_OBJECT_SWAP_PATH = "higgsfield/genjutsu-light/object-swap/v1.0";
const motionModelPath = (light?: boolean, faceOnly?: boolean) =>
  faceOnly ? (light ? LIGHT_OBJECT_SWAP_PATH : OBJECT_SWAP_PATH) : light ? LIGHT_MODEL_PATH : MODEL_PATH;
const REQUEST_TIMEOUT_MS = 30_000;

export class HiggsfieldError extends Error {
  /** `detail` is Higgsfield's own explanation; only the admin panel shows it. */
  constructor(message: string, readonly status?: number, readonly detail?: string) {
    super(message);
    this.name = "HiggsfieldError";
  }
}

/** List price per second (USD, before any account discount): Genjutsu per second of source video. */
export const GENJUTSU_LIST_USD_PER_SECOND = { "480p": 0.318, "720p": 0.681, "1080p": 1.632 } as const;
/**
 * Genjutsu Light's published price per second of output video (Higgsfield, Nov 2026: $0.0739 at 480p to $0.2936 at
 * 1080p; a 15 s 480p video was billed $1.11). 720p is 480p × 2.015, the 720p multiplier in the pricing settings.
 */
export const GENJUTSU_LIGHT_LIST_USD_PER_SECOND = { "480p": 0.0739, "720p": 0.1489, "1080p": 0.2936 } as const;
export { GENJUTSU_LIGHT_MAX_SECONDS } from "@/config/pricing";

/** Per-template settings stored in `Template.generationConfig`. */
export interface GenjutsuTemplateConfig {
  provider: "genjutsu";
  /** Public https URL of the source video whose motion is kept (4 s min; trimmed to 30 s). */
  templateVideoUrl: string;
  /** Optional hidden instruction; the user never sees it. */
  prompt?: string;
  /** Billed per second of source video; list price $0.318 (480p), $0.681 (720p), $1.632 (1080p), before discount. */
  resolution?: "480p" | "720p" | "1080p";
  /**
   * Run on Genjutsu Light instead: list price per total second (output + source video) is $0.05
   * (480p), $0.10 (720p), $0.20 (1080p), and only the first 30 s of the source is used.
   */
  light?: boolean;
}

export function parseGenjutsuConfig(value: unknown): GenjutsuTemplateConfig | null {
  if (!value || typeof value !== "object") return null;
  const c = value as Record<string, unknown>;
  if (c.provider !== "genjutsu") return null;
  if (typeof c.templateVideoUrl !== "string" || !c.templateVideoUrl.startsWith("https://")) return null;
  return c as unknown as GenjutsuTemplateConfig;
}

/**
 * Settings for a Higgsfield Marketing Studio image edit (`marketing-studio/image`), stored in
 * `Template.generationConfig`. Used in direct mode (`enhance_prompt: false`): the user's
 * photo(s) plus the hidden prompt, no preset.
 */
export interface MarketingImageTemplateConfig {
  provider: "marketing-image";
  /** Hidden instruction; the user never sees it. */
  prompt: string;
  quality?: "low" | "medium" | "high";
  resolution?: "1k" | "2k" | "4k";
  /** "auto" keeps the source photo's shape. */
  aspectRatio?: string;
  /** Which Marketing Studio model renders it; missing means "alpha" (2.0 Alpha, the original). */
  model?: ImageModel;
}

/**
 * Marketing Studio image models. All take the same request and are billed per token at the same published rates.
 * 2.5 Sunburst is GPT Image 2.5 Sunburst (precise edits, best text); 2.5 Flare is its faster variant.
 */
export const IMAGE_MODELS = ["alpha", "sunburst", "flare"] as const;
export type ImageModel = (typeof IMAGE_MODELS)[number];
export const IMAGE_MODEL_LABELS: Record<ImageModel, string> = {
  alpha: "Marketing Studio 2.0 Alpha",
  sunburst: "Marketing Studio 2.5 Sunburst",
  flare: "Marketing Studio 2.5 Flare",
};
const imageModelPath = (model?: ImageModel) =>
  model === "sunburst" || model === "flare" ? `marketing-studio/image/${model}` : "marketing-studio/image";

export function parseMarketingImageConfig(value: unknown): MarketingImageTemplateConfig | null {
  if (!value || typeof value !== "object") return null;
  const c = value as Record<string, unknown>;
  if (c.provider !== "marketing-image" || typeof c.prompt !== "string" || !c.prompt) return null;
  return c as unknown as MarketingImageTemplateConfig;
}

/**
 * Ratios an image can be rendered at, besides the model's own "auto". Higgsfield publishes no list through this
 * integration, so this is the fallback list; set HIGGSFIELD_IMAGE_RATIOS (comma separated) to change it without code.
 */
const FALLBACK_IMAGE_RATIOS = ["1:1", "3:4", "4:3", "2:3", "3:2", "9:16", "16:9"];

export function supportedImageRatios(): string[] {
  const fromEnv = (process.env.HIGGSFIELD_IMAGE_RATIOS ?? "")
    .split(",")
    .map((r) => r.trim())
    .filter((r) => /^\d+:\d+$/.test(r));
  return fromEnv.length > 0 ? fromEnv : FALLBACK_IMAGE_RATIOS;
}

/** True for templates whose jobs run on Higgsfield (polled with getHiggsfieldTask). */
export function isHiggsfieldConfig(value: unknown): boolean {
  return parseGenjutsuConfig(value) !== null || parseMarketingImageConfig(value) !== null;
}

function authHeader() {
  const credentials = process.env.HIGGSFIELD_CREDENTIALS;
  if (!credentials) throw new HiggsfieldError("HIGGSFIELD_CREDENTIALS is not set");
  return { Authorization: `Key ${credentials}` };
}

async function request(path: string, init: RequestInit): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(`${higgsfieldBaseUrl()}/${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...authHeader() },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (e) {
    throw new HiggsfieldError(`Higgsfield request failed: ${e instanceof Error ? e.message : e}`);
  }
  if (!res.ok) {
    // Provider detail is logged server-side only; callers surface a generic error.
    const detail = await res.text().catch(() => "");
    console.error(`[higgsfield] ${res.status} ${path}`, detail.slice(0, 800));
    throw new HiggsfieldError(`Higgsfield responded with ${res.status}`, res.status, detail.replace(/\s+/g, " ").slice(0, 240));
  }
  return res.json();
}

export interface SubmitMotionTransferInput {
  templateVideoUrl: string;
  /** Public URLs of the user's reference photos (1–8). */
  imageUrls: string[];
  prompt?: string;
  resolution?: GenjutsuTemplateConfig["resolution"];
  /** Use Genjutsu Light (see GenjutsuTemplateConfig.light). */
  light?: boolean;
  /** Swap only the face (Genjutsu Object Swap) and keep the character's hair, body and clothes. */
  faceOnly?: boolean;
}

/** Starts a motion-transfer request and returns Higgsfield's request id. */
export async function submitMotionTransfer(input: SubmitMotionTransferInput): Promise<string> {
  const body = JSON.stringify({
    prompt: input.prompt ?? "",
    video_url: input.templateVideoUrl,
    image_urls: input.imageUrls,
    resolution: input.resolution ?? "720p",
  });
  let data: { request_id?: unknown };
  try {
    data = (await request(motionModelPath(input.light, input.faceOnly), { method: "POST", body })) as typeof data;
  } catch (e) {
    // Should the Light Object Swap address ever be unavailable, a face swap still goes through on the regular one.
    if (!(input.faceOnly && input.light && e instanceof HiggsfieldError && e.status === 404)) throw e;
    console.error("[higgsfield] Light Object Swap not found, using the regular Object Swap");
    data = (await request(OBJECT_SWAP_PATH, { method: "POST", body })) as typeof data;
  }
  if (typeof data.request_id !== "string" || !data.request_id) {
    throw new HiggsfieldError("Higgsfield did not return a request_id");
  }
  return data.request_id;
}

export interface SubmitImageEditInput {
  /** Public URLs of the user's photo(s) to edit (up to 16). */
  imageUrls: string[];
  prompt: string;
  quality?: MarketingImageTemplateConfig["quality"];
  resolution?: MarketingImageTemplateConfig["resolution"];
  aspectRatio?: string;
  model?: ImageModel;
}

/** Starts a Marketing Studio image edit (no preset) and returns Higgsfield's request id. */
export async function submitImageEdit(input: SubmitImageEditInput): Promise<string> {
  const data = (await request(imageModelPath(input.model), {
    method: "POST",
    body: JSON.stringify({
      prompt: input.prompt,
      // Higgsfield fails (500) on an empty list: a text-only poster sends no image_urls at all.
      ...(input.imageUrls.length ? { image_urls: input.imageUrls } : {}),
      quality: input.quality ?? "high",
      resolution: input.resolution ?? "1k",
      aspect_ratio: input.aspectRatio ?? "auto",
      moderation: "auto",
      // Presets rewrite the prompt into an ad layout; we want a faithful edit of the photo.
      enhance_prompt: false,
    }),
  })) as { request_id?: unknown };
  if (typeof data.request_id !== "string" || !data.request_id) {
    throw new HiggsfieldError("Higgsfield did not return a request_id");
  }
  return data.request_id;
}

/** Public list of AI Influencer options (no key needed). */
export const HIGGSFIELD_OPTIONS_PATH = "models/higgsfield/ai-influencer/options";
/** Published price of one AI Influencer sheet (USD, before any account discount). */
export const AI_INFLUENCER_USD = 0.05;

/**
 * Starts an AI Influencer character sheet: one invented person, a close-up and a full-body view in one 16:9 picture.
 * Only the "normal" (realistic human) tier is used. `selection` keys come from GET models/higgsfield/ai-influencer/options.
 * Docs: https://open.higgsfield.ai/models/higgsfield/ai-influencer/api-reference
 */
export async function submitAiInfluencer(input: { selection: Record<string, string[]>; brief: string }): Promise<string> {
  const data = (await request("higgsfield/ai-influencer", {
    method: "POST",
    body: JSON.stringify({ tier: "normal", selection: input.selection, brief: input.brief }),
  })) as { request_id?: unknown };
  if (typeof data.request_id !== "string" || !data.request_id) {
    throw new HiggsfieldError("Higgsfield did not return a request_id");
  }
  return data.request_id;
}

/**
 * Fetches a request and normalises Higgsfield's status vocabulary. For image jobs the
 * finished image URL comes back in `videoUrl`: TaskState is shared with the video providers.
 */
export async function getHiggsfieldTask(requestId: string): Promise<TaskState> {
  const data = (await request(`requests/${encodeURIComponent(requestId)}/status`, { method: "GET" })) as {
    status?: unknown;
    video?: { url?: unknown } | null;
    images?: { url?: unknown }[] | null;
    error?: unknown;
  };
  const status = String(data.status ?? "").toLowerCase();

  if (status === "completed") {
    const url = data.video?.url ?? data.images?.[0]?.url;
    return typeof url === "string" && url.startsWith("https://")
      ? { status: "completed", videoUrl: url }
      : { status: "failed", error: "Provider finished without a result" };
  }
  if (status === "failed" || status === "nsfw" || status === "canceled") {
    // The whole status body, not just `error`: it is often a bare "Generation failed" and any
    // extra fields Higgsfield adds are the only other clue.
    console.error("[higgsfield] request failed", requestId, status, JSON.stringify(data));
    return { status: "failed", error: status === "nsfw" ? "content_flagged" : "Generation failed" };
  }
  return { status: "pending" }; // queued | in_progress
}

/**
 * Asks Higgsfield what a request would cost this account, in USD, before submitting it.
 * `modelPath` is the same path used to generate; the estimate lives under `/estimate/`.
 * The response is the authoritative amount, discounts included.
 */
async function estimateUsd(modelPath: string, body: unknown): Promise<number> {
  const data = (await request(`estimate/${modelPath}`, { method: "POST", body: JSON.stringify(body) })) as Record<
    string,
    unknown
  >;
  // Per-token models (Marketing Studio 2.5) may answer in another shape; try the likely fields before giving up.
  const nested = (data.estimate ?? data.price ?? null) as Record<string, unknown> | null;
  const candidates = [data.usd, data.estimated_usd, data.cost_usd, data.price_usd, data.amount_usd, nested?.usd, nested?.max_usd, data.max_usd];
  for (const c of candidates) {
    if (c === undefined || c === null || c === "") continue;
    const usd = Number(c);
    if (Number.isFinite(usd) && usd >= 0) return usd;
  }
  // Admin-only callers show `detail`, so the raw answer tells us what Higgsfield sent.
  console.error(`[higgsfield] estimate for ${modelPath} had no price`, JSON.stringify(data).slice(0, 800));
  throw new HiggsfieldError("Higgsfield returned no estimate", undefined, JSON.stringify(data).replace(/\s+/g, " ").slice(0, 240));
}

export function estimateMotionTransferUsd(input: SubmitMotionTransferInput) {
  return estimateUsd(motionModelPath(input.light, input.faceOnly), {
    prompt: input.prompt ?? "",
    video_url: input.templateVideoUrl,
    image_urls: input.imageUrls,
    resolution: input.resolution ?? "720p",
  });
}

export function estimateImageEditUsd(input: SubmitImageEditInput) {
  return estimateUsd(imageModelPath(input.model), {
    prompt: input.prompt,
    ...(input.imageUrls.length ? { image_urls: input.imageUrls } : {}),
    quality: input.quality ?? "high",
    resolution: input.resolution ?? "1k",
    aspect_ratio: input.aspectRatio ?? "auto",
    moderation: "auto",
    enhance_prompt: false,
  });
}
