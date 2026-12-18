import { SHEET_SLOTS } from "@/lib/character-sheet";
import type { Template as DbTemplate } from "@/generated/prisma/client";
import { IMAGE_MODELS, parseGenjutsuConfig, parseMarketingImageConfig } from "@/lib/higgsfield";
import { ratioSettings } from "@/lib/ratio";
import { parseSeedanceConfig } from "@/lib/seedance";

/** How a template produces its result. Stored in `Template.generationConfig.provider`/`mode`. */
export type Engine =
  | "genjutsu"
  | "genjutsu-light"
  | "seedance-edit"
  | "seedance-reference"
  | "marketing-image";

/** Methods whose price can be looked up (Higgsfield). Seedance has no price API, so its cost is typed in. */
export const hasPriceLookup = (engine: Engine) => isGenjutsuEngine(engine) || engine === "marketing-image";

/** Engines that return an edited picture rather than a video. */
export const isImageEngine = (engine: Engine) => engine === "marketing-image";

/** Both Genjutsu variants swap the user's photo into a source video and share one config shape. */
export const isGenjutsuEngine = (engine: Engine) => engine === "genjutsu" || engine === "genjutsu-light";

export const ENGINES: { value: Engine; type: "VIDEO" | "IMAGE"; label: string; help: string }[] = [
  {
    value: "genjutsu",
    type: "VIDEO",
    label: "Swap into a source video (Genjutsu)",
    help: "Keeps the source video's motion and swaps the character for the user's photo. Works with real people in the video. Billed per second of source video.",
  },
  {
    value: "genjutsu-light",
    type: "VIDEO",
    label: "Swap into a source video, cheaper (Genjutsu Light)",
    help: "Same idea as Genjutsu at a much lower price. Uses only the first 30 seconds of the source video and keeps its sound. Billed per second of output video.",
  },
  {
    value: "seedance-edit",
    type: "VIDEO",
    label: "Edit a source video (Seedance)",
    help: "Edits the source video with the user's photo. Seedance rejects source videos that show real people.",
  },
  {
    value: "seedance-reference",
    type: "VIDEO",
    label: "Create a new video from the photo (Seedance)",
    help: "No source video: generates a brand-new video from the user's photo and your prompt.",
  },
  {
    value: "marketing-image",
    type: "IMAGE",
    label: "Edit the photo (Higgsfield image)",
    help: "Returns an edited picture of the user's photo, for example restoring or restyling it.",
  },
];

export const VIDEO_RESOLUTIONS = ["480p", "720p", "1080p"] as const;
export const IMAGE_RESOLUTIONS = ["1k", "2k", "4k"] as const;
export const IMAGE_QUALITIES = ["low", "medium", "high"] as const;
export const IMAGE_ASPECTS = ["auto", "1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16", "21:9"] as const;
export const VIDEO_RATIOS = ["9:16", "16:9", "1:1", "3:4", "4:3", "21:9"] as const;
export const CARD_SHAPES = ["9:16", "3:4", "1:1", "4:3", "16:9"] as const;

export const MAX_PHOTOS = 5; // matches the cap in POST /api/generate
const MAX_CREDITS = 10_000;

/** A credit price: 0.01 to MAX_CREDITS with at most 2 decimals (the ledger keeps 2 decimals). */
function isCreditPrice(n: number) {
  return Number.isFinite(n) && n >= 0.01 && n <= MAX_CREDITS && Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
}

const CREDITS_HINT = `Enter an amount of credits from 0.01 to ${MAX_CREDITS.toLocaleString("en-US")} (up to 2 decimals).`;

/** Everything the admin form edits, as plain strings so it round-trips through FormData. */
export interface TemplateFormValues {
  name: string;
  description: string;
  /** Optional Mongolian versions, shown when the visitor browses in Mongolian. */
  nameMn: string;
  descriptionMn: string;
  /** Every category the template sits in (any number, none allowed). */
  categoryIds: string[];
  type: "VIDEO" | "IMAGE";
  engine: Engine;
  prompt: string;
  /** Credits at 480p (the only price for images). */
  creditCost: string;
  /** Credits at 720p HD; empty means the template is offered at 480p only. */
  creditCostHd: string;
  /** Images: credits for the 2K and 4K quality (empty = not offered). creditCost is the 1K price. */
  creditCost2k: string;
  creditCost4k: string;
  /** Length of the video this template makes, in seconds. */
  durationSeconds: string;
  aspectRatio: string;
  requiredPhotoCount: string;
  /** One label per line, in photo order. */
  photoLabels: string;
  photoRequirement: "FACE" | "FULL_BODY";
  /** The user picks face swap or full-body change on the generate page (photoRequirement is the default). */
  swapChoice: boolean;
  /** Character sheet maker: photos are face / full body / smile / expression, with an outfit choice and a save button. */
  characterSheet: boolean;
  active: boolean;
  /** Credits worked out by the pricing formula; a settings change may reprice the template. */
  autoCredits: boolean;
  /** Never counted for Trending, however popular. */
  excludeFromTrending: boolean;
  previewUrl: string;
  /** A small still of a video preview, made in the browser when the preview is uploaded. */
  previewPosterUrl: string;
  sourceVideoUrl: string;
  videoResolution: string;
  duration: string;
  ratio: string;
  generateAudio: boolean;
  imageResolution: string;
  imageQuality: string;
  /** The Marketing Studio model (see IMAGE_MODELS). */
  imageModel: string;
  /** The ratio of a fixed-ratio image template (used only when imageRatioMode is "fixed"). */
  imageAspect: string;
  /** "auto" follows the source photo (recommended); "fixed" always uses imageAspect. */
  imageRatioMode: "auto" | "fixed";
  /** Auto mode with several photo slots: which photo's shape is used, 1-based. */
  ratioSourcePhoto: string;
  /** Auto mode: may the user pick another ratio. */
  userRatio: boolean;
  /** What one generation costs us, in USD. Used for margin math only; providers never see it. */
  costUsd: string;
  /** The same, at 720p HD. */
  costUsdHd: string;
  /** The same for the 2K and 4K image qualities. */
  costUsd2k: string;
  costUsd4k: string;
}

export function defaultFormValues(): TemplateFormValues {
  return {
    name: "",
    description: "",
    nameMn: "",
    descriptionMn: "",
    categoryIds: [],
    type: "VIDEO",
    engine: "genjutsu",
    prompt: "",
    creditCost: "",
    creditCostHd: "",
    creditCost2k: "",
    creditCost4k: "",
    durationSeconds: "15",
    aspectRatio: "9:16",
    requiredPhotoCount: "1",
    photoLabels: "",
    photoRequirement: "FACE",
    swapChoice: false,
    characterSheet: false,
    active: true,
    autoCredits: true,
    excludeFromTrending: false,
    previewUrl: "",
    previewPosterUrl: "",
    sourceVideoUrl: "",
    videoResolution: "480p",
    duration: "8",
    ratio: "9:16",
    generateAudio: true,
    imageResolution: "1k",
    imageQuality: "low",
    imageModel: "alpha",
    imageAspect: "1:1",
    imageRatioMode: "auto",
    ratioSourcePhoto: "1",
    userRatio: true,
    costUsd: "",
    costUsdHd: "",
    costUsd2k: "",
    costUsd4k: "",
  };
}

function engineOf(config: unknown): Engine | null {
  const genjutsu = parseGenjutsuConfig(config);
  if (genjutsu) return genjutsu.light ? "genjutsu-light" : "genjutsu";
  if (parseMarketingImageConfig(config)) return "marketing-image";
  const seedance = parseSeedanceConfig(config);
  if (seedance) return seedance.mode === "reference" ? "seedance-reference" : "seedance-edit";
  return null;
}

/** Fills the form from a saved template (and the settings inside its generationConfig). */
export function templateToFormValues(t: DbTemplate & { categories: { categoryId: string }[] }): TemplateFormValues {
  const v = defaultFormValues();
  const config = (t.generationConfig ?? {}) as Record<string, unknown>;
  const engine = engineOf(config) ?? (t.type === "IMAGE" ? "marketing-image" : "genjutsu");
  const str = (x: unknown) => (typeof x === "string" ? x : "");

  v.name = t.name;
  v.description = t.description;
  v.nameMn = t.nameMn ?? "";
  v.descriptionMn = t.descriptionMn ?? "";
  v.categoryIds = t.categories.map((c) => c.categoryId);
  v.type = t.type;
  v.engine = engine;
  v.prompt = str(config.prompt);
  v.creditCost = String(t.creditCost);
  v.creditCostHd = t.creditCostHd === null ? "" : String(t.creditCostHd);
  v.creditCost2k = t.creditCost2k === null ? "" : String(t.creditCost2k);
  v.creditCost4k = t.creditCost4k === null ? "" : String(t.creditCost4k);
  v.durationSeconds = t.durationSeconds === null ? "" : String(t.durationSeconds);
  v.aspectRatio = t.aspectRatio;
  v.requiredPhotoCount = String(t.requiredPhotoCount);
  v.photoLabels = t.photoLabels.join("\n");
  v.photoRequirement = t.photoRequirement;
  v.swapChoice = (config as { swapChoice?: unknown }).swapChoice === true;
  v.characterSheet = (config as { characterSheet?: unknown }).characterSheet === true;
  v.active = t.active;
  v.autoCredits = t.autoCredits;
  v.excludeFromTrending = t.excludeFromTrending;
  v.previewUrl = t.previewUrl ?? "";
  v.previewPosterUrl = t.previewPosterUrl ?? "";
  v.sourceVideoUrl = str(config.templateVideoUrl);
  if (typeof config.costUsd === "number") v.costUsd = String(config.costUsd);
  if (typeof config.costUsdHd === "number") v.costUsdHd = String(config.costUsdHd);
  if (typeof config.costUsd2k === "number") v.costUsd2k = String(config.costUsd2k);
  if (typeof config.costUsd4k === "number") v.costUsd4k = String(config.costUsd4k);
  if (isImageEngine(engine)) {
    v.imageResolution = str(config.resolution) || v.imageResolution;
    v.imageQuality = str(config.quality) || v.imageQuality;
    v.imageModel = str(config.model) || v.imageModel;
    const ratio = ratioSettings(config);
    v.imageRatioMode = ratio.mode;
    v.imageAspect = ratio.fixed ?? v.imageAspect;
    v.ratioSourcePhoto = String(ratio.sourcePhoto + 1);
    v.userRatio = ratio.userRatio;
  } else {
    v.videoResolution = str(config.resolution) || v.videoResolution;
    v.ratio = str(config.ratio) || v.ratio;
    if (typeof config.duration === "number") v.duration = String(config.duration);
    if (typeof config.generateAudio === "boolean") v.generateAudio = config.generateAudio;
  }
  return v;
}

/** Reads the form's text fields (files are uploaded separately and arrive as URLs). */
export function readForm(form: FormData): TemplateFormValues {
  const d = defaultFormValues();
  const text = (name: string, fallback = "") => {
    const value = form.get(name);
    return typeof value === "string" ? value : fallback;
  };
  const engine = text("engine") as Engine;
  const type = text("type") === "IMAGE" ? "IMAGE" : "VIDEO";
  return {
    name: text("name").trim(),
    description: text("description").trim(),
    nameMn: text("nameMn").trim(),
    descriptionMn: text("descriptionMn").trim(),
    categoryIds: form.getAll("categoryIds").map(String),
    type,
    engine: ENGINES.some((e) => e.value === engine) ? engine : d.engine,
    prompt: text("prompt").trim(),
    creditCost: text("creditCost").trim(),
    creditCostHd: text("creditCostHd").trim(),
    creditCost2k: text("creditCost2k").trim(),
    creditCost4k: text("creditCost4k").trim(),
    durationSeconds: text("durationSeconds").trim(),
    aspectRatio: text("aspectRatio"),
    requiredPhotoCount: text("requiredPhotoCount").trim(),
    photoLabels: text("photoLabels"),
    photoRequirement: text("photoRequirement") === "FULL_BODY" ? "FULL_BODY" : "FACE",
    swapChoice: form.get("swapChoice") === "on",
    characterSheet: form.get("characterSheet") === "on",
    active: form.get("active") === "on",
    autoCredits: form.get("autoCredits") === "on",
    excludeFromTrending: form.get("excludeFromTrending") === "on",
    previewUrl: text("previewUrl").trim(),
    previewPosterUrl: text("previewPosterUrl").trim(),
    sourceVideoUrl: text("sourceVideoUrl").trim(),
    videoResolution: text("videoResolution"),
    duration: text("duration").trim(),
    ratio: text("ratio"),
    generateAudio: form.get("generateAudio") === "on",
    imageResolution: text("imageResolution"),
    imageQuality: text("imageQuality"),
    imageModel: text("imageModel", "alpha"),
    imageAspect: text("imageAspect"),
    imageRatioMode: form.get("imageRatioMode") === "fixed" ? "fixed" : "auto",
    ratioSourcePhoto: text("ratioSourcePhoto"),
    userRatio: form.get("userRatio") === "on",
    costUsd: text("costUsd").trim(),
    costUsdHd: text("costUsdHd").trim(),
    costUsd2k: text("costUsd2k").trim(),
    costUsd4k: text("costUsd4k").trim(),
  };
}

export type FieldErrors = Partial<Record<keyof TemplateFormValues, string>>;

export interface TemplateData {
  name: string;
  description: string;
  nameMn: string | null;
  descriptionMn: string | null;
  categoryIds: string[];
  type: "VIDEO" | "IMAGE";
  creditCost: number;
  creditCostHd: number | null;
  creditCost2k: number | null;
  creditCost4k: number | null;
  durationSeconds: number | null;
  aspectRatio: string;
  requiredPhotoCount: number;
  photoLabels: string[];
  photoRequirement: "FACE" | "FULL_BODY";
  active: boolean;
  autoCredits: boolean;
  excludeFromTrending: boolean;
  previewUrl: string | null;
  previewPosterUrl: string | null;
  generationConfig: Record<string, unknown>;
}

const oneOf = <T extends string>(list: readonly T[], value: string): value is T => (list as readonly string[]).includes(value);

/**
 * Resolves an upload path or https URL to a full URL. Anything else (other schemes, junk) is
 * refused, so a template can't point at arbitrary places.
 */
export function resolveUrl(value: string, baseUrl: string): string | null {
  if (value.startsWith("/api/assets/") || value.startsWith("/templates/")) return `${baseUrl}${value}`;
  return /^https:\/\/[^\s/]+/i.test(value) ? value : null;
}

/**
 * Validates the form and builds what gets saved: the template row plus the hidden
 * `generationConfig` the generate route reads. `version` from an existing config is kept so
 * a redeploy's seed doesn't overwrite an admin's edit.
 */
export function buildTemplateData(
  v: TemplateFormValues,
  baseUrl: string,
  existingConfig: unknown,
  /** The ratios the image model supports (from the integration), for a fixed-ratio template. */
  supportedRatios: readonly string[] = [],
): { ok: true; data: TemplateData } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const engineInfo = ENGINES.find((e) => e.value === v.engine)!;
  if (engineInfo.type !== v.type) errors.engine = "Choose a method that matches the output type.";

  if (!v.name || v.name.length > 80) errors.name = "Enter a name (up to 80 characters).";
  if (!v.description || v.description.length > 500) errors.description = "Enter a description (up to 500 characters).";
  if (v.nameMn.length > 80) errors.nameMn = "The Mongolian name can be up to 80 characters.";
  if (v.descriptionMn.length > 500) errors.descriptionMn = "The Mongolian description can be up to 500 characters.";

  const creditCost = Number(v.creditCost);
  if (!v.creditCost || !isCreditPrice(creditCost)) errors.creditCost = CREDITS_HINT;
  // 720p HD and the video length only apply to video; leaving HD empty offers 480p only.
  let creditCostHd: number | null = null;
  let durationSeconds: number | null = null;
  if (v.type === "VIDEO") {
    if (v.creditCostHd) {
      creditCostHd = Number(v.creditCostHd);
      if (!isCreditPrice(creditCostHd)) errors.creditCostHd = `${CREDITS_HINT} Or leave it empty for 480p only.`;
    }
    if (v.durationSeconds) {
      durationSeconds = Number(v.durationSeconds);
      if (!Number.isInteger(durationSeconds) || durationSeconds < 1 || durationSeconds > 120) {
        errors.durationSeconds = "Enter the length in seconds (1 to 120), or leave it empty.";
      }
    }
  }
  // Image quality tiers: 2K and 4K are optional extra prices on top of the 1K one.
  let creditCost2k: number | null = null;
  let creditCost4k: number | null = null;
  if (v.type === "IMAGE") {
    for (const [value, key] of [[v.creditCost2k, "creditCost2k"], [v.creditCost4k, "creditCost4k"]] as const) {
      if (!value) continue;
      const credits = Number(value);
      if (!isCreditPrice(credits)) {
        errors[key] = `${CREDITS_HINT} Or leave it empty to not offer this quality.`;
      } else if (key === "creditCost2k") creditCost2k = credits;
      else creditCost4k = credits;
    }
  }
  const requiredPhotoCount = Number(v.requiredPhotoCount);
  if (!Number.isInteger(requiredPhotoCount) || requiredPhotoCount < 1 || requiredPhotoCount > MAX_PHOTOS) {
    errors.requiredPhotoCount = `Enter 1 to ${MAX_PHOTOS} photos.`;
  }
  if (v.characterSheet && !isImageEngine(v.engine)) errors.characterSheet = "A character sheet maker must be an image template.";
  else if (v.characterSheet && requiredPhotoCount > SHEET_SLOTS.length) {
    errors.requiredPhotoCount = `A character sheet maker takes up to ${SHEET_SLOTS.length} photos: face, full body, smile, expression.`;
  }
  if (!oneOf(CARD_SHAPES, v.aspectRatio)) errors.aspectRatio = "Choose a card shape.";

  // One label per photo, by position: an empty one keeps its place (the site shows "Photo N").
  // Labels past the photo count are dropped, and so are empty ones at the end.
  const photoLabels = v.photoLabels.split("\n").map((l) => l.trim()).slice(0, requiredPhotoCount || 0);
  while (photoLabels.length > 0 && !photoLabels[photoLabels.length - 1]) photoLabels.pop();
  if (photoLabels.some((l) => l.length > 60)) errors.photoLabels = "Labels can be up to 60 characters.";

  let previewUrl: string | null = null;
  if (v.previewUrl) {
    const checked = resolveUrl(v.previewUrl, baseUrl);
    if (!checked) errors.previewUrl = "The preview must be an upload or an https link.";
    else previewUrl = v.previewUrl; // relative paths stay relative; the site serves them itself
  }

  const config: Record<string, unknown> = {};
  if (v.costUsd) {
    const costUsd = Number(v.costUsd);
    if (!Number.isFinite(costUsd) || costUsd < 0 || costUsd > 1000) errors.costUsd = "Enter the cost in USD, e.g. 2.39.";
    else config.costUsd = costUsd;
  }
  if (v.costUsdHd) {
    const costUsdHd = Number(v.costUsdHd);
    if (!Number.isFinite(costUsdHd) || costUsdHd < 0 || costUsdHd > 1000) errors.costUsdHd = "Enter the 720p cost in USD, e.g. 5.11.";
    else config.costUsdHd = costUsdHd;
  }
  for (const [value, key] of [[v.costUsd2k, "costUsd2k"], [v.costUsd4k, "costUsd4k"]] as const) {
    if (!value) continue;
    const cost = Number(value);
    if (!Number.isFinite(cost) || cost < 0 || cost > 1000) errors[key] = "Enter the cost in USD, e.g. 0.12.";
    else config[key] = cost;
  }
  if (v.swapChoice) config.swapChoice = true;
  if (v.characterSheet) config.characterSheet = true;
  const prevVersion = (existingConfig as { version?: unknown } | null)?.version;
  if (typeof prevVersion === "number") config.version = prevVersion;

  const needsPrompt = !isGenjutsuEngine(v.engine);
  if (needsPrompt && !v.prompt) errors.prompt = "Write the prompt for this method.";
  if (v.prompt.length > 5000) errors.prompt = "Prompts can be up to 5000 characters.";

  const needsVideo = isGenjutsuEngine(v.engine) || v.engine === "seedance-edit";
  let sourceVideoUrl = "";
  if (needsVideo) {
    sourceVideoUrl = (v.sourceVideoUrl && resolveUrl(v.sourceVideoUrl, baseUrl)) || "";
    if (!sourceVideoUrl) errors.sourceVideoUrl = "Upload a source video or paste a public https link.";
  }

  if (v.engine === "marketing-image") {
    if (!oneOf(IMAGE_QUALITIES, v.imageQuality)) errors.imageQuality = "Choose a quality.";
    if (!oneOf(IMAGE_MODELS, v.imageModel)) errors.imageModel = "Choose a model.";
    const fixedRatio = v.imageRatioMode === "fixed";
    if (fixedRatio && !supportedRatios.includes(v.imageAspect)) errors.imageAspect = "Choose a ratio from the list.";
    // The photo picker only exists for an Auto template with several photos; otherwise the first photo is used.
    const photoCount = Math.max(Number(v.requiredPhotoCount) || 1, 1);
    const sourcePhoto = !fixedRatio && photoCount > 1 && v.ratioSourcePhoto !== "" ? Number(v.ratioSourcePhoto) : 1;
    if (!Number.isInteger(sourcePhoto) || sourcePhoto < 1 || sourcePhoto > photoCount) {
      errors.ratioSourcePhoto = "Choose one of the photos.";
    }
    Object.assign(config, {
      provider: "marketing-image",
      prompt: v.prompt,
      quality: v.imageQuality,
      // Older templates have no model and keep running on 2.0 Alpha.
      ...(v.imageModel !== "alpha" ? { model: v.imageModel } : {}),
      // The base price is the 1K render; larger sizes are separate, separately priced tiers.
      resolution: "1k",
      // Auto follows the source photo; a fixed template always renders at its ratio and users cannot change it.
      aspectRatio: fixedRatio ? v.imageAspect : "auto",
      ratioMode: v.imageRatioMode,
      userRatio: fixedRatio ? false : v.userRatio,
      ratioSourcePhoto: (Number.isInteger(sourcePhoto) ? sourcePhoto : 1) - 1,
    });
  } else {
    if (!oneOf(VIDEO_RESOLUTIONS, v.videoResolution)) errors.videoResolution = "Choose a resolution.";
    if (isGenjutsuEngine(v.engine)) {
      Object.assign(config, {
        provider: "genjutsu",
        templateVideoUrl: sourceVideoUrl,
        ...(v.prompt ? { prompt: v.prompt } : {}),
        resolution: v.videoResolution,
        ...(v.engine === "genjutsu-light" ? { light: true } : {}),
      });
    } else if (v.engine === "seedance-edit") {
      Object.assign(config, {
        provider: "seedance",
        mode: "edit",
        templateVideoUrl: sourceVideoUrl,
        prompt: v.prompt,
        resolution: v.videoResolution,
        generateAudio: v.generateAudio,
      });
    } else {
      const duration = Number(v.duration);
      if (!Number.isInteger(duration) || duration < 4 || duration > 30) errors.duration = "Enter 4 to 30 seconds.";
      if (!oneOf(VIDEO_RATIOS, v.ratio)) errors.ratio = "Choose a video ratio.";
      Object.assign(config, {
        provider: "seedance",
        mode: "reference",
        prompt: v.prompt,
        resolution: v.videoResolution,
        duration,
        ratio: v.ratio,
        generateAudio: v.generateAudio,
      });
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    data: {
      name: v.name,
      description: v.description,
      nameMn: v.nameMn || null,
      descriptionMn: v.descriptionMn || null,
      categoryIds: [...new Set(v.categoryIds)],
      type: v.type,
      creditCost,
      creditCostHd,
      creditCost2k,
      creditCost4k,
      durationSeconds,
      aspectRatio: v.aspectRatio,
      requiredPhotoCount,
      photoLabels,
      photoRequirement: v.photoRequirement,
      active: v.active,
      autoCredits: v.autoCredits,
      excludeFromTrending: v.excludeFromTrending,
      previewUrl,
      // The thumbnail only means something next to a preview.
      previewPosterUrl: previewUrl && v.previewPosterUrl && resolveUrl(v.previewPosterUrl, baseUrl) ? v.previewPosterUrl : null,
      generationConfig: config,
    },
  };
}

export function slugify(text: string) {
  return text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "item";
}
