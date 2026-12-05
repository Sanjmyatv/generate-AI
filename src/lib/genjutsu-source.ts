import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GENJUTSU_LIGHT_MAX_SECONDS } from "@/config/pricing";
import { prisma } from "@/lib/db";
import { storeAsset } from "@/lib/assets";
import { probeVideo, runFfmpeg, type VideoInfo } from "@/lib/ffmpeg";
import { assetIdFromUrl } from "@/lib/media";

/**
 * Genjutsu fails a request outright (no reason given, nothing charged) when it cannot take the template video in.
 * Seen so far: Genjutsu Light refuses a video even 0.02 s over 15 s, Object Swap refuses small frames, and phone
 * originals (HEVC, 10-bit, tens of megabytes) are a risk. So every template video is checked before it is sent and,
 * when needed, a safe copy is made once per template and kind of request, stored as an asset and reused.
 */

/** Object Swap refuses videos with fewer pixels per frame than this (motion transfer has no such limit). */
export const OBJECT_SWAP_MIN_PIXELS = 409_600;
/** Aim a little above the limit, so rounding on Higgsfield's side cannot push it under. */
const TARGET_PIXELS = OBJECT_SWAP_MIN_PIXELS * 1.08;
/** Regular Genjutsu takes source videos up to 30 s. */
const GENJUTSU_MAX_SECONDS = 30;
/** Cut a little short of the limit: re-encoded audio can run a few hundredths past the cut. */
const LENGTH_MARGIN = 0.1;
/** Larger files are re-encoded (a 15 s phone original can be 60 MB; a good 1080p copy is a few MB). */
const MAX_BYTES = 25 * 1024 * 1024;
/** Longer side kept at most 1080p-sized. */
const MAX_SIDE = 1920;

export interface SourceNeeds {
  light: boolean;
  /** Object Swap (face swap) also needs a big enough frame. */
  faceOnly: boolean;
}

/** Stored in the template's generationConfig, per kind of request: the copy made for `source`. */
export interface PreparedVideo {
  source: string;
  /** Our asset path of the safe copy, or the source itself when it needed nothing. */
  url: string;
}

const variantOf = (needs: SourceNeeds) => `${needs.light ? "light" : "genjutsu"}-${needs.faceOnly ? "swap" : "motion"}`;

/** The size an under-sized frame is scaled up to: same shape, just over the minimum, even numbers for H.264. */
export function upscaledSize(width: number, height: number) {
  if (width * height >= OBJECT_SWAP_MIN_PIXELS) return null;
  const factor = Math.sqrt(TARGET_PIXELS / (width * height));
  return { width: Math.ceil((width * factor) / 2) * 2, height: Math.ceil((height * factor) / 2) * 2 };
}

/** What has to change for this video to be accepted, or null when it can be sent as it is. */
export function sourcePlan(info: VideoInfo, bytes: number, needs: SourceNeeds) {
  const maxSeconds = needs.light ? GENJUTSU_LIGHT_MAX_SECONDS : GENJUTSU_MAX_SECONDS;
  const trimTo = info.duration !== null && info.duration > maxSeconds ? maxSeconds - LENGTH_MARGIN : null;
  const upscale = needs.faceOnly ? upscaledSize(info.width, info.height) : null;
  const longSide = Math.max(info.width, info.height);
  const downscale = !upscale && longSide > MAX_SIDE ? MAX_SIDE / longSide : null;
  const reencode = info.codec !== "h264" || info.pixelFormat !== "yuv420p" || bytes > MAX_BYTES;
  if (!trimTo && !upscale && !downscale && !reencode) return null;
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  const size = upscale ?? (downscale ? { width: even(info.width * downscale), height: even(info.height * downscale) } : null);
  return { trimTo, size };
}

async function sourceBytes(source: string) {
  const id = assetIdFromUrl(source);
  if (id) {
    const asset = await prisma.asset.findUnique({ where: { id }, select: { data: true } });
    if (asset) return asset.data;
  }
  const res = await fetch(source, { signal: AbortSignal.timeout(60_000), cache: "no-store" });
  if (!res.ok) throw new Error(`could not download the template video (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}

async function prepare(templateId: string, source: string, needs: SourceNeeds): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "zyro-src-"));
  let url = source;
  try {
    const input = join(dir, "in");
    await writeFile(input, await sourceBytes(source));
    const info = await probeVideo(input);
    const plan = sourcePlan(info, (await stat(input)).size, needs);
    if (plan) {
      const out = join(dir, "out.mp4");
      await runFfmpeg(
        [
          "-i", input,
          ...(plan.trimTo ? ["-t", plan.trimTo.toFixed(2)] : []),
          "-map", "0:v:0", "-map", "0:a?",
          ...(plan.size ? ["-vf", `scale=${plan.size.width}:${plan.size.height}:flags=lanczos`] : []),
          "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
          "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out,
        ],
        240_000,
      );
      const stored = await storeAsset(new Uint8Array(await readFile(out)));
      url = stored.url;
      const what = [
        plan.trimTo && `cut ${info.duration?.toFixed(2)}s to ${plan.trimTo.toFixed(2)}s`,
        plan.size && `scaled ${info.width}x${info.height} to ${plan.size.width}x${plan.size.height}`,
        `${info.codec}/${info.pixelFormat} to h264`,
      ].filter(Boolean);
      console.log(`[genjutsu-source] ${templateId} (${variantOf(needs)}): ${what.join(", ")}`);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }

  // Remember it on the template (merged into the current config, which may have changed meanwhile).
  const current = await prisma.template.findUnique({ where: { id: templateId }, select: { generationConfig: true } });
  const config = (current?.generationConfig ?? {}) as Record<string, unknown>;
  if (config.templateVideoUrl === source) {
    const preparedVideos = { ...((config.preparedVideos as Record<string, PreparedVideo>) ?? {}), [variantOf(needs)]: { source, url } };
    await prisma.template.update({ where: { id: templateId }, data: { generationConfig: { ...config, preparedVideos } as object } });
  }
  return url;
}

const jobs = new Map<string, Promise<string>>();

/**
 * The template video to send to Genjutsu: the source itself when it is fine, else a safe copy (cut to the length
 * limit, H.264, frame size within limits), made once (the first request on the template waits for it). Returns a
 * path or a full URL.
 */
export function genjutsuSource(templateId: string, config: unknown, source: string, needs: SourceNeeds): Promise<string> {
  const variant = variantOf(needs);
  const saved = (config as { preparedVideos?: Record<string, PreparedVideo> } | null)?.preparedVideos?.[variant];
  if (saved?.source === source && saved.url) return Promise.resolve(saved.url);
  const key = `${templateId}\n${variant}\n${source}`;
  let job = jobs.get(key);
  if (!job) {
    job = prepare(templateId, source, needs).finally(() => jobs.delete(key));
    jobs.set(key, job);
  }
  return job;
}
