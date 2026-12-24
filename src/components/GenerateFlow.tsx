"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useT } from "@/components/I18nProvider";
import { MagicIcon } from "@/components/MagicIcon";
import { CreditIcon } from "@/components/CreditIcon";
import { CharacterSheetGuide } from "@/components/CharacterSheetGuide";
import { GenerationProgress } from "@/components/GenerationProgress";
import { PhotoHint, PhotoQualityNotice } from "@/components/PhotoTips";
import { LoginModal } from "@/components/LoginModal";
import { SaveButton } from "@/components/SaveButton";
import { getCarriedPhoto } from "@/lib/carried-photo";
import { refreshCredits, setCredits, useLiveCredits } from "@/lib/credits-client";
import { WatermarkToggle } from "@/components/WatermarkToggle";
import { QPayModal } from "@/components/QPayModal";
import { ResolutionSelector } from "@/components/ResolutionSelector";
import { TemplatePreview } from "@/components/TemplatePreview";
import { DEFAULT_RESOLUTION, RESOLUTION_LABELS, formatCredits, type Resolution } from "@/config/pricing";
import { RatioSelector } from "@/components/RatioSelector";
import { prepareImage } from "@/lib/image-client";
import { snapRatio } from "@/lib/ratio";
import { MAX_OUTFIT_TEXT, OUTFITS, SHEET_SLOTS, type Outfit } from "@/lib/character-sheet";
import { templateDescription, templateName } from "@/lib/i18n/content";
import type { T } from "@/lib/i18n/translate";
import type { CreditPackage, PhotoRequirement, Template } from "@/types";

type Step = "upload" | "processing" | "result" | "error";

interface StatusResponse {
  status: "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED";
  videoUrl: string | null;
  /** Provider error code when the job failed (e.g. an input-moderation rejection). */
  error: string | null;
  refunded: boolean;
  /** Seconds since the generation was started (server clock). */
  elapsedSeconds?: number;
}

// Provider codes meaning the uploaded photo itself was rejected.
const REJECTED_INPUT = /^InputImage/i;
// Set by getHiggsfieldTask when the provider's safety filter blocked the job: the same photos are likely to be blocked again.
const FLAGGED = "content_flagged";

interface FlowError {
  title: string;
  message: string;
  /** Shown when the user simply needs more credits. */
  buyCredits?: boolean;
}

const POLL_INTERVAL_MS = 3000;
const MAX_NETWORK_FAILURES = 5;

/** "9:16" -> "9 / 16" for the CSS aspect-ratio property; falls back to 3/4. */
function aspectCss(ratio: string) {
  const [w, h] = ratio.split(":").map(Number);
  return w > 0 && h > 0 ? `${w} / ${h}` : "3 / 4";
}

class ApiError extends Error {
  constructor(readonly code: string, readonly extra?: Record<string, unknown>) {
    super(code);
  }
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "unknown", data);
  return data as T;
}

// Photo templates restore detail, so keep more of the original resolution than video ones do.
const PHOTO_PREPARE = { maxSide: 2560, quality: 0.93, videoLimits: false } as const;

async function uploadPhoto(file: File, forPhoto: boolean): Promise<string> {
  let blob: Blob;
  try {
    blob = await prepareImage(file, forPhoto ? PHOTO_PREPARE : undefined);
  } catch {
    throw new ApiError("invalid_image");
  }
  const form = new FormData();
  form.append("file", blob, "photo.jpg");
  const res = await fetch("/api/uploads", { method: "POST", body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "upload_failed");
  return data.id as string;
}

function toFlowError(e: unknown, t: T): FlowError {
  const code = e instanceof ApiError ? e.code : "network";
  switch (code) {
    case "invalid_image":
      return { title: t("gen.err.invalidImageTitle"), message: t("gen.err.invalidImage") };
    case "upload_failed":
      return { title: t("gen.err.uploadTitle"), message: t("gen.err.upload") };
    case "insufficient_credits": {
      const required = e instanceof ApiError ? e.extra?.required : undefined;
      return {
        title: t("gen.err.creditsTitle"),
        message: t("gen.err.credits", { required: typeof required === "number" ? formatCredits(required) : t("gen.err.creditsMore") }),
        buyCredits: true,
      };
    }
    case "too_many_active":
    case "rate_limited":
      return { title: t("gen.err.slowTitle"), message: t("gen.err.slow") };
    case "template_unavailable":
      return { title: t("gen.err.unavailableTitle"), message: t("gen.err.unavailable") };
    case "generation_failed":
      return { title: t("gen.err.failedTitle"), message: t("gen.err.failed") };
    case "network":
      return { title: t("gen.err.networkTitle"), message: t("gen.err.network") };
    default:
      return { title: t("gen.err.failedTitle"), message: t("gen.err.default") };
  }
}

/** A single photo picker: shows a preview once chosen and lets the user replace it. */
function PhotoSlot({
  label,
  file,
  onSelect,
  badge,
  hint,
}: {
  label: string;
  file: File | null;
  onSelect: (file: File) => void;
  /** "Required" / "Optional" in a corner of the tile (character sheet maker). */
  badge?: string;
  /** What to do in this photo, under the label. */
  hint?: string;
}) {
  const t = useT();
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  return (
    <label className="group block cursor-pointer text-center">
      {/* A soft dark-blue glass tile; it lifts and glows on hover, and shows the keyboard focus ring. */}
      <div
        className={`relative flex aspect-square flex-col items-center justify-center gap-2.5 overflow-hidden rounded-[22px] border transition-all duration-300 ease-[cubic-bezier(.2,.8,.2,1)] group-hover:-translate-y-0.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-white ${
          url
            ? "border-ink/14 shadow-[0_12px_32px_var(--shade)]"
            : "border-brand-light/20 bg-(image:--slot) shadow-[inset_0_1px_0_var(--shine),0_10px_30px_var(--shade)] group-hover:border-brand-light/45 group-hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_14px_40px_rgba(47,91,255,0.3)]"
        }`}
      >
        {badge && !url && (
          <span className="absolute left-2 top-2 rounded-full bg-black/40 px-2 py-0.5 text-[10px] font-semibold text-white/85">
            {badge}
          </span>
        )}
        {url ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={label} className="h-full w-full object-cover" />
            <span className="glass-chip absolute bottom-2 right-2 grid size-8 place-items-center rounded-full" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" />
                <path d="M21 3v5h-5" />
                <path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" />
                <path d="M3 21v-5h5" />
              </svg>
            </span>
          </>
        ) : (
          <>
            <span className="grid size-12 place-items-center rounded-2xl bg-[linear-gradient(145deg,var(--brand-light),var(--brand)_55%,var(--brand-dark))] text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.5),0_0_22px_rgba(47,91,255,0.55)] transition-transform duration-300 group-hover:scale-110">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12v6a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h6" />
                <path d="m3 16 4.6-4.6a2 2 0 0 1 2.8 0L17 18" />
                <path d="m14 15 1.6-1.6a2 2 0 0 1 2.8 0L21 15" />
                <path d="M18 3v6M15 6h6" />
              </svg>
            </span>
            <span className="px-2 text-[13px] font-medium text-foreground/80">{t("gen.slotUpload")}</span>
          </>
        )}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onSelect(f);
            e.target.value = ""; // allow re-selecting the same file
          }}
        />
      </div>
      <span className="mt-2 block text-[13px] font-semibold">{label}</span>
      {hint && !file && <span className="block text-[11px] leading-snug text-foreground/55">{hint}</span>}
      {file && <span className="text-[11px] text-foreground/50">{t("gen.slotReplace")}</span>}
    </label>
  );
}

export function GenerateFlow({
  template,
  isAuthenticated,
  resumeId,
  credits,
  packages,
  savedSheetAt = null,
  influencer = null,
}: {
  template: Template;
  /** An AI influencer the user opened this template with; used exactly like a saved character sheet. */
  influencer?: { id: string; name: string } | null;
  /** When the signed-in user saved a character sheet (ISO), for templates that can use one; null otherwise. */
  savedSheetAt?: string | null;
  isAuthenticated: boolean;
  /** The signed-in user's credit balance; null for guests. */
  credits: number | null;
  /** Credit packs offered when the balance is too low. */
  packages: CreditPackage[];
  /** A generation id from `?g=` — lets a guest return here after logging in. */
  resumeId?: string;
}) {
  const t = useT();
  const locale = useLocale();
  const name = templateName(template, locale);
  const [step, setStep] = useState<Step>(resumeId ? "processing" : "upload");
  // One entry per person in the template; null until the user picks that photo (a person may be left empty). A photo
  // chosen on the Create page is already in the first place.
  const [photos, setPhotos] = useState<(File | null)[]>(() =>
    Array.from({ length: template.requiredPhotoCount }, (_, i) => (i === 0 ? getCarriedPhoto() : null)),
  );
  const [generationId, setGenerationId] = useState<string | null>(resumeId ?? null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [error, setError] = useState<FlowError | null>(null);
  const [showLogin, setShowLogin] = useState(false);
  const [showPay, setShowPay] = useState(false);
  // 480p is the default; 720p HD only exists when the template has an HD price.
  const [resolution, setResolution] = useState<Resolution>(DEFAULT_RESOLUTION);
  // Images priced at more than one quality (1K, 2K, 4K) let the user choose, 1K by default.
  const [imageTier, setImageTier] = useState("1k");
  // Image ratio: "auto" follows the photo; a chip the user picked overrides it and survives a change of photo.
  const [ratio, setRatio] = useState("auto");
  // Face swap or full-body change, when the template lets the user choose; its photo type is the default, except that an
  // influencer replaces the whole person.
  const [swap, setSwap] = useState<PhotoRequirement>(influencer ? "full-body" : template.photoRequirement);
  const [detectedFor, setDetectedFor] = useState<{ file: File; ratio: string | null } | null>(null);
  // The live balance shared with the header: it moves at once when this generation is charged or refunded.
  const balance = useLiveCredits(credits);
  const [elapsed, setElapsed] = useState(0);
  // The saved character sheet, offered for the first person in Genjutsu videos (on by default when there is one).
  const [hasSheet, setHasSheet] = useState(Boolean(savedSheetAt || influencer));
  const [useSheet, setUseSheet] = useState(() => Boolean(influencer) || getCarriedPhoto() === null);
  const sheetActive = template.usesCharacterSheet && hasSheet && useSheet;
  const sheetImage = influencer ? `/api/influencer/${influencer.id}/image` : `/api/character-sheet/image?v=${encodeURIComponent(savedSheetAt ?? "")}`;
  const sheetName = influencer?.name ?? t("sheet.yours");
  const [guideOpen, setGuideOpen] = useState(false);
  // Character sheet maker: the outfit, and saving the result for later videos.
  const [outfit, setOutfit] = useState<Outfit>("keep");
  const [outfitText, setOutfitText] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  // Set when polling starts; kept in a ref so the timer doesn't re-render the tree.
  const startedAt = useRef(0);

  const needed = template.requiredPhotoCount;
  const isVideo = template.type === "video";
  const hdPrice = isVideo ? template.creditCostHd : null;
  const activeResolution: Resolution = hdPrice !== null && resolution === "720p" ? "720p" : "480p";
  const imageTiers =
    !isVideo && (template.creditCost2k !== null || template.creditCost4k !== null)
      ? [
          { id: "1k", credits: template.creditCost },
          { id: "2k", credits: template.creditCost2k },
          { id: "4k", credits: template.creditCost4k },
        ].flatMap((tier) => (tier.credits === null ? [] : [{ id: tier.id, credits: tier.credits }]))
      : null;
  const activeTier = imageTiers?.find((tier) => tier.id === imageTier)?.id ?? "1k";
  const cost = imageTiers
    ? imageTiers.find((tier) => tier.id === activeTier)!.credits
    : activeResolution === "720p" && hdPrice !== null
      ? hdPrice
      : template.creditCost;
  // Credits are shared by every pack and never expire, so there is no per-pack rule: a video is locked while the
  // balance is below its cheapest price (images stay open as long as one costs less than the balance).
  const locked = isVideo && balance !== null && balance < template.creditCost;
  const seconds = template.durationSeconds;
  const generateLabel = isVideo
    ? seconds
      ? t("gen.generateVideoSeconds", { seconds, amount: formatCredits(cost) })
      : t("gen.generateVideo", { amount: formatCredits(cost) })
    : t("gen.generateImage", { amount: formatCredits(cost) });
  // At least one photo; people left empty stay as they are in the original.
  // A character sheet needs the face photo (and some words when the outfit is written by hand).
  const anyPhotoSelected = template.characterSheet
    ? photos[0] !== null && (outfit !== "custom" || outfitText.trim().length > 0)
    : sheetActive || photos.some((p) => p !== null);

  // The browser reads the photo's shape only to preview what Auto will pick; the server decides the final ratio.
  const ratioFile = photos[Math.min(template.ratioSource, photos.length - 1)] ?? photos.find((p) => p !== null) ?? null;
  const detectsRatio = template.ratioMode === "auto";
  useEffect(() => {
    if (!detectsRatio || !ratioFile) return;
    let cancelled = false;
    createImageBitmap(ratioFile)
      .then((bitmap) => {
        const snapped = snapRatio(bitmap.width, bitmap.height, template.ratios);
        bitmap.close();
        if (!cancelled) setDetectedFor({ file: ratioFile, ratio: snapped });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [detectsRatio, ratioFile, template.ratios]);
  const detectedRatio = detectedFor && detectedFor.file === ratioFile ? detectedFor.ratio : null;
  const swapMode = template.swapChoice ? swap : template.photoRequirement;
  const hint = swapMode === "full-body" ? t("gen.hintFull") : t("gen.hintFace");

  const fail = useCallback((flowError: FlowError) => {
    setError(flowError);
    setStep("error");
  }, []);

  const reset = useCallback(() => {
    setPhotos(Array.from({ length: needed }, () => null));
    setGenerationId(null);
    setVideoUrl(null);
    setError(null);
    setSaveState("idle");
    setStep("upload");
    window.history.replaceState(null, "", window.location.pathname);
  }, [needed]);

  async function generate() {
    // Not enough credits: offer the packs instead of starting a generation that would be refused.
    if (balance !== null && balance < cost) {
      setShowPay(true);
      return;
    }
    setError(null);
    startedAt.current = 0; // restarted by the polling effect
    setElapsed(0);
    setStep("processing");
    try {
      // Promise.all keeps the order, which the AI uses to map Image 1..N to the dancers; `slots` says which person
      // each photo is for, so the server can keep the people left empty unchanged.
      const forPhoto = template.type === "image";
      // With the character sheet on, the first person gets a fresh copy of the saved sheet instead of a photo.
      const filled = photos.flatMap((p, slot) =>
        sheetActive && slot === 0
          ? [{ slot, upload: () => postJson<{ id: string }>(influencer ? `/api/influencer/${influencer.id}/use` : "/api/character-sheet/use", {}).then((r) => r.id) }]
          : p
            ? [{ slot, upload: () => uploadPhoto(p, forPhoto) }]
            : [],
      );
      const uploadIds = await Promise.all(filled.map(({ upload }) => upload()));
      const slots = filled.map(({ slot }) => slot);
      const { id } = await postJson<{ id: string }>("/api/generate", {
        templateId: template.id,
        uploadIds,
        slots,
        ...(template.swapChoice ? { swap } : {}),
        ...(template.characterSheet ? { outfit, ...(outfit === "custom" ? { outfitText: outfitText.trim() } : {}) } : {}),
        ...(isVideo ? { resolution: activeResolution } : imageTiers ? { resolution: activeTier } : {}),
        ...(!isVideo && template.ratioMode === "auto" && template.userRatio && ratio !== "auto" ? { ratio } : {}),
      });
      // The server charged it before answering: read the exact balance instead of subtracting here.
      void refreshCredits();
      // Keep the id in the URL so the result survives a login redirect or refresh.
      window.history.replaceState(null, "", `?g=${id}`);
      setGenerationId(id);
    } catch (e) {
      if (e instanceof ApiError && e.code === "login_required") {
        setStep("upload");
        setShowLogin(true);
        return;
      }
      if (e instanceof ApiError && e.code === "insufficient_credits") {
        // The server's balance is the truth; show the packs with it.
        if (typeof e.extra?.balance === "number") setCredits(e.extra.balance);
        setStep("upload");
        setShowPay(true);
        return;
      }
      void refreshCredits(); // a submit that failed was refunded on the server
      fail(toFlowError(e, t));
    }
  }

  async function saveSheet() {
    if (!generationId) return;
    setSaveState("saving");
    try {
      await postJson("/api/character-sheet", { generationId });
      setSaveState("saved");
    } catch {
      setSaveState("error");
    }
  }

  async function removeSheet() {
    const res = await fetch("/api/character-sheet", { method: "DELETE" }).catch(() => null);
    if (res?.ok) setHasSheet(false);
  }

  // Poll our status endpoint until the job finishes. Never assume success from submit.
  useEffect(() => {
    if (step !== "processing" || !generationId) return;
    let cancelled = false;
    let failures = 0;
    if (!startedAt.current) startedAt.current = Date.now();

    const tick = async () => {
      try {
        const res = await fetch(`/api/status/${generationId}`, { cache: "no-store" });
        if (cancelled) return;
        if (res.status === 404) {
          reset();
          return;
        }
        if (!res.ok) throw new Error("status_failed");
        const data = (await res.json()) as StatusResponse;
        failures = 0;
        // Reopened mid-generation (from History, or after browsing): count from when it really started, not from
        // when this page opened, so the bar picks up where it was instead of starting at 0%.
        if (typeof data.elapsedSeconds === "number") {
          const realStart = Date.now() - data.elapsedSeconds * 1000;
          if (realStart < startedAt.current) {
            startedAt.current = realStart;
            setElapsed(data.elapsedSeconds);
          }
        }
        if (data.status === "COMPLETED" && data.videoUrl) {
          setVideoUrl(data.videoUrl);
          void refreshCredits();
          setStep("result");
        } else if (data.status === "FAILED") {
          const refund = data.refunded ? t("gen.err.refunded") : "";
          void refreshCredits(); // the server already refunded it: show the exact figure
          if (data.error === FLAGGED) {
            fail({ title: t("gen.err.flaggedTitle"), message: `${t("gen.err.flagged")}${refund}` });
          } else if (data.error && REJECTED_INPUT.test(data.error)) {
            fail({
              title: t("gen.err.invalidImageTitle"),
              message: `${t("gen.err.invalidImage")}${refund}`,
            });
          } else {
            fail({
              title: t("gen.err.failedTitle"),
              message: `${t("gen.err.creating")}${refund || t("gen.err.tryAgain")}`,
            });
          }
        }
      } catch {
        if (cancelled) return;
        if (++failures >= MAX_NETWORK_FAILURES) fail(toFlowError(new Error("network"), t));
      }
    };

    void tick();
    const poll = setInterval(tick, POLL_INTERVAL_MS);
    const clock = setInterval(
      () => setElapsed(Math.floor((Date.now() - startedAt.current) / 1000)),
      1000,
    );
    return () => {
      cancelled = true;
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [step, generationId, fail, reset, t]);


  const tagClass = "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium";
  const iconProps = { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

  return (
    // Phones: one column. Desktop: the preview on the left, everything else on the right.
    <div
      className={`mx-auto max-w-md py-8 ${
        step === "result" ? "" : "lg:grid lg:max-w-5xl lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] lg:items-start lg:gap-12"
      }`}
    >
      {step !== "result" && (
        // Height-limited so tall (9:16) previews fit on a phone without scrolling forever.
        <div className="lg:sticky lg:top-8">
          <div
            className="mx-auto overflow-hidden rounded-2xl"
            style={{ aspectRatio: aspectCss(template.aspectRatio), height: "min(60vh, 520px)", maxWidth: "100%" }}
          >
            <TemplatePreview
              src={template.previewUrl}
              alt={name}
              mode="detail"
              className="h-full w-full"
            />
          </div>
        </div>
      )}
      <div className="min-w-0">
      <h1 className="mt-4 text-2xl font-bold lg:mt-0 lg:text-3xl">{name}</h1>
      <p className="mt-1 text-foreground/70">{templateDescription(template, locale)}</p>
      {/* Type, length, price and balance as tags. */}
      <ul className="mt-3 flex flex-wrap gap-2">
        <li className={`${tagClass} border-ink/12 bg-ink/6 text-foreground/85`}>
          {isVideo ? (
            <svg {...iconProps}><rect x="2" y="5" width="15" height="14" rx="2" /><path d="m17 10 5-3v10l-5-3z" /></svg>
          ) : (
            <svg {...iconProps}><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-5-5L5 21" /></svg>
          )}
          {isVideo ? t("gen.video") : t("gen.image")}
        </li>
        {isVideo && seconds ? (
          <li className={`${tagClass} border-ink/12 bg-ink/6 text-foreground/85`}>
            <svg {...iconProps}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
            {t("gen.secondsShort", { n: seconds })}
          </li>
        ) : null}
        <li className={`${tagClass} border-brand-light/40 bg-brand/20 text-foreground shadow-[0_0_16px_rgba(47,91,255,0.25)]`}>
          <CreditIcon className="size-[17px]" />
          {t("gen.cost", { count: Math.ceil(cost), amount: formatCredits(cost) })}
        </li>
        {balance !== null && (
          <li
            className={`${tagClass} ${
              balance < cost ? "border-danger/50 bg-danger/12 text-red-200" : "border-emerald-400/35 bg-emerald-400/10 text-emerald-200"
            }`}
          >
            <svg {...iconProps}><rect x="2" y="6" width="20" height="14" rx="2" /><path d="M16 13h2M2 10h20" /></svg>
            {t("gen.youHave", { amount: formatCredits(balance) })}
          </li>
        )}
      </ul>

      {step === "upload" && locked && (
        // A video costs more than the balance: show what it needs and a way to add credits, instead of the upload.
        <div className="mt-6 rounded-2xl border border-brand bg-surface p-4 text-center">
          <p className="flex items-center justify-center gap-2 font-semibold">
            <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-4 text-brand-light">
              <path fillRule="evenodd" d="M10 1a4.5 4.5 0 00-4.5 4.5V9H5a2 2 0 00-2 2v6a2 2 0 002 2h10a2 2 0 002-2v-6a2 2 0 00-2-2h-.5V5.5A4.5 4.5 0 0010 1zm3 8V5.5a3 3 0 10-6 0V9h6z" clipRule="evenodd" />
            </svg>
            {t("gen.locked", { n: formatCredits(template.creditCost) })}
          </p>
          <button
            onClick={() => setShowPay(true)}
            className="mt-3 w-full btn-primary"
          >
            {t("gen.buy")}
          </button>
        </div>
      )}

      {step === "upload" && !locked && (
        <div className="mt-6 space-y-3">
          {template.swapChoice && (
            <div>
              <p className="mb-2 text-sm font-medium text-foreground">{t("swap.title")}</p>
              <div role="radiogroup" aria-label={t("swap.title")} className="grid grid-cols-2 gap-3">
                {(["face", "full-body"] as const).map((mode) => {
                  const on = swap === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setSwap(mode)}
                      className={`flex flex-col items-start rounded-2xl border px-4 py-3 text-left transition ${
                        on ? "border-brand bg-brand/15" : "border-line bg-surface hover:bg-ink/7"
                      }`}
                    >
                      <span className={`text-[15px] font-medium ${on ? "text-brand-light" : "text-foreground"}`}>
                        {mode === "face" ? t("swap.face") : t("swap.full")}
                      </span>
                      <span className="text-[11px] text-muted">{mode === "face" ? t("swap.faceTagline") : t("swap.fullTagline")}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {/* One slot per required photo, in the order the AI maps them to the template. On desktop a single slot
              keeps a tile's size instead of filling the column. */}
          {template.usesCharacterSheet &&
            (hasSheet ? (
              // The saved character sheet, on by default; the user can switch to a photo for this video.
              <div
                className={`flex items-center gap-3 rounded-2xl border p-3 transition ${
                  useSheet ? "border-brand bg-brand/15 shadow-[0_0_24px_rgba(47,91,255,0.25)]" : "border-line bg-surface"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={sheetImage}
                  alt={sheetName}
                  className="h-14 w-20 shrink-0 rounded-lg bg-black/30 object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{influencer ? influencer.name : t("sheet.use")}</p>
                  <p className="text-xs text-foreground/60">{t(influencer ? "influencer.useHint" : "sheet.useHint")}</p>
                  {!influencer && (
                    <button type="button" onClick={removeSheet} className="mt-0.5 text-[11px] text-foreground/45 underline">
                    {t("sheet.delete")}
                  </button>
                  )}
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={useSheet}
                  aria-label={influencer ? influencer.name : t("sheet.use")}
                  onClick={() => setUseSheet((v) => !v)}
                  className={`relative h-7 w-12 shrink-0 rounded-full transition ${useSheet ? "bg-brand" : "bg-ink/15"}`}
                >
                  <span className={`absolute top-1 size-5 rounded-full bg-white transition-all ${useSheet ? "left-6" : "left-1"}`} />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-2xl border border-brand-light/25 bg-brand/10 p-3 text-sm">
                <span className="min-w-0 flex-1 text-foreground/80">{t("sheet.tip")}</span>
                <button type="button" onClick={() => setGuideOpen(true)} className="shrink-0 font-semibold text-brand-light underline">
                  {t("sheet.tipCta")}
                </button>
              </div>
            ))}
          {/* One slot per required photo, in the order the AI maps them to the template. */}
          <div
            className={
              template.characterSheet && needed > 1
                ? "grid grid-cols-2 gap-3 sm:grid-cols-4"
                : needed > 1
                  ? "grid grid-cols-3 gap-3"
                  : "lg:grid lg:grid-cols-3 lg:gap-3"
            }
          >
            {photos.map((file, i) => {
              if (sheetActive && i === 0) {
                return (
                  <div key={i} className="text-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={sheetImage}
                      alt={sheetName}
                      className="aspect-square w-full rounded-[22px] border border-brand bg-black/30 object-cover shadow-[0_0_24px_rgba(47,91,255,0.35)]"
                    />
                    <span className="mt-2 block text-[13px] font-semibold">{sheetName}</span>
                    <button type="button" onClick={() => setUseSheet(false)} className="text-[11px] text-foreground/55 underline">
                      {t("sheet.uploadInstead")}
                    </button>
                  </div>
                );
              }
              const role = template.characterSheet ? SHEET_SLOTS[i] : null;
              return (
                <PhotoSlot
                  key={i}
                  label={
                    role
                      ? t(`sheet.slot.${role}`)
                      : template.photoLabels[i] || (needed > 1 ? t("gen.slotPhoto", { n: i + 1 }) : t("gen.slotYourPhoto"))
                  }
                  hint={role ? t(`sheet.hint.${role}`) : undefined}
                  badge={
                    role
                      ? role === "face"
                        ? t("sheet.required")
                        : role === "expression"
                          ? t("sheet.optional")
                          : t("sheet.recommended")
                      : undefined
                  }
                  file={file}
                  onSelect={(f) => setPhotos((prev) => prev.map((p, j) => (j === i ? f : p)))}
                />
              );
            })}
          </div>
          {template.characterSheet ? (
            <>
              <p className="text-xs text-foreground/60">{t("sheet.photosNote")}</p>
              {needed > 1 && photos[0] && !photos[1] && <p className="text-xs text-amber-200/80">{t("sheet.noBody")}</p>}
              <div>
                <p className="mb-2 text-sm font-medium text-foreground">{t("sheet.outfit")}</p>
                <div role="radiogroup" aria-label={t("sheet.outfit")} className="flex flex-wrap gap-2">
                  {OUTFITS.map((o) => {
                    const on = outfit === o;
                    return (
                      <button
                        key={o}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setOutfit(o)}
                        className={`rounded-full border px-4 py-2 text-[13px] font-medium transition ${
                          on ? "border-brand bg-brand/20 text-foreground" : "border-line bg-surface text-foreground/80 hover:bg-ink/7"
                        }`}
                      >
                        {t(`sheet.outfit.${o}`)}
                      </button>
                    );
                  })}
                </div>
                {outfit === "custom" && (
                  <input
                    type="text"
                    value={outfitText}
                    maxLength={MAX_OUTFIT_TEXT}
                    onChange={(e) => setOutfitText(e.target.value)}
                    placeholder={t("sheet.outfitPlaceholder")}
                    aria-label={t("sheet.outfit.custom")}
                    className="mt-2 w-full rounded-xl border border-line bg-surface px-4 py-3 text-sm outline-none focus:border-brand"
                  />
                )}
              </div>
            </>
          ) : (
            needed > 1 && <p className="text-xs text-foreground/60">{t("gen.addPhotos").trim()}</p>
          )}
          <PhotoHint mode={swapMode} text={hint} />
          {hdPrice !== null && (
            <ResolutionSelector
              value={activeResolution}
              onChange={(id) => setResolution(id as Resolution)}
              groupLabel={t("res.groupLabel")}
              options={[
                { id: "480p", label: RESOLUTION_LABELS["480p"].label, tagline: t("res.tagline.480p"), credits: template.creditCost },
                { id: "720p", label: RESOLUTION_LABELS["720p"].label, tagline: t("res.tagline.720p"), credits: hdPrice },
              ]}
            />
          )}
          {imageTiers && (
            <ResolutionSelector
              value={activeTier}
              onChange={setImageTier}
              groupLabel={t("res.groupLabelImage")}
              options={imageTiers.map((tier) => ({
                id: tier.id,
                label: tier.id.toUpperCase(),
                tagline: t(`res.tagline.${tier.id}` as "res.tagline.1k"),
                credits: tier.credits,
              }))}
            />
          )}
          {!isVideo && template.ratioMode && (
            <RatioSelector
              mode={template.ratioMode}
              ratios={template.ratios}
              userRatio={template.userRatio}
              fixed={template.ratioFixed}
              value={ratio}
              onChange={setRatio}
              detected={detectedRatio}
            />
          )}
          <PhotoQualityNotice mode={swapMode} when="before" />
          <button
            disabled={!anyPhotoSelected}
            onClick={generate}
            className="w-full btn-primary disabled:opacity-40"
          >
            <MagicIcon />
            {generateLabel}
          </button>
          <p className="text-center text-xs text-foreground/60">{t("gen.aiNote")}</p>
        </div>
      )}


      {step === "processing" && (
        <>
          <GenerationProgress elapsed={elapsed} isVideo={isVideo} />
          <div className="mt-4">
            <PhotoQualityNotice mode={swapMode} when="during" />
          </div>
        </>
      )}

      {step === "error" && error && (
        <div className="mt-6 space-y-3 text-center" role="alert">
          <p className="font-semibold">{error.title}</p>
          <p className="text-sm text-foreground/70">{error.message}</p>
          {error.buyCredits ? (
            <Link
              href="/pricing"
              className="w-full btn-primary"
            >
              {t("gen.buy")}
            </Link>
          ) : (
            <button
              onClick={() => setStep("upload")}
              className="w-full btn-primary"
            >
              {t("gen.tryAgain")}
            </button>
          )}
          <button onClick={reset} className="w-full text-sm text-foreground/60">
            {t("gen.cancel")}
          </button>
        </div>
      )}

      {step === "result" && videoUrl && (
        <div className="space-y-3">
          <p className="text-center font-semibold">{t("gen.ready")}</p>
          {template.type === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={videoUrl}
              alt={name}
              className="mx-auto max-h-[70vh] w-full rounded-2xl bg-black object-contain"
            />
          ) : (
            <video
              src={videoUrl}
              controls
              playsInline
              autoPlay
              loop
              className="mx-auto max-h-[70vh] w-full rounded-2xl bg-black"
            />
          )}
          {isAuthenticated ? (
            <>
              {template.characterSheet &&
                (saveState === "saved" ? (
                  <div className="rounded-2xl border border-emerald-400/35 bg-emerald-400/10 p-3 text-center text-sm text-emerald-100">
                    <p>{t("sheet.saved")}</p>
                    <Link href="/templates?type=video" className="mt-1 inline-block font-semibold underline">
                      {t("sheet.browseVideos")}
                    </Link>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={saveSheet}
                      disabled={saveState === "saving"}
                      className="btn-primary btn-glow w-full disabled:opacity-60"
                    >
                      {saveState === "saving" ? t("sheet.saving") : t("sheet.save")}
                    </button>
                    {saveState === "error" && <p className="text-center text-xs text-red-300">{t("sheet.saveFailed")}</p>}
                  </>
                ))}
              <WatermarkToggle className="mx-auto flex w-fit" />
              <SaveButton href={`${videoUrl}?download=1`} label={t("gen.download")} prefetch className="w-full" />
              <p className="text-center text-xs text-foreground/60">
                {t("gen.savedPre")}
                <Link href="/history" className="underline">
                  {t("gen.savedHistory")}
                </Link>
                {t("gen.savedPost")}
              </p>
            </>
          ) : (
            // Guests can preview but must log in before downloading.
            <button
              onClick={() => setShowLogin(true)}
              className="w-full btn-primary"
            >
              {t("gen.download")}
            </button>
          )}
          <button
            onClick={reset}
            className="w-full rounded-full border border-foreground/30 py-3 font-semibold"
          >
            {t("gen.another")}
          </button>
        </div>
      )}
      </div>

      {showPay && (
        <QPayModal
          packages={packages}
          required={cost}
          balance={balance ?? 0}
          onPaid={setCredits}
          onClose={() => setShowPay(false)}
        />
      )}

      {guideOpen && <CharacterSheetGuide onClose={() => setGuideOpen(false)} />}

      {showLogin && (
        <LoginModal
          redirectTo={generationId ? `/templates/${template.id}?g=${generationId}` : `/templates/${template.id}`}
          onClose={() => setShowLogin(false)}
        />
      )}
    </div>
  );
}
