import { Prisma } from "@/generated/prisma/client";
import { getActor, getBaseUrl, type Actor } from "@/lib/actor";
import { prisma } from "@/lib/db";
import { failGeneration, refreshGeneration } from "@/lib/generations";
import { submitImageEdit } from "@/lib/higgsfield";
import { creditsForCostUsd } from "@/lib/pricing";
import { getPricingConfig } from "@/lib/pricing-settings";
import { writeReading, type ZodiacDetails } from "@/lib/zodiac-reading";
import {
  ZODIAC_TEMPLATE_ID,
  ageIn2027,
  parseBirthdate,
  parseGoals,
  parseStyle,
  portraitPrompt,
  signOf,
} from "@/lib/zodiac";

export const dynamic = "force-dynamic";

/** What one 2K Medium portrait is expected to cost at Higgsfield, for the price set on a new template. */
const PORTRAIT_COST_USD = 0.18;
/** Free generations from one network address per day: guests could otherwise clear cookies for endless free ones. */
const FREE_PER_IP_PER_DAY = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Free generations handed out per network address in the last day. In memory: enough for one server. */
const freeByIp = new Map<string, number[]>();

function clientIp(req: Request) {
  return (req.headers.get("x-forwarded-for")?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "unknown").trim();
}

function recentFree(ip: string) {
  const now = Date.now();
  const kept = (freeByIp.get(ip) ?? []).filter((t) => now - t < DAY_MS);
  freeByIp.set(ip, kept);
  if (freeByIp.size > 10_000) freeByIp.clear(); // never grows without bound
  return kept;
}

/**
 * The hidden template zodiac generations are recorded under, so history, status polling and refunds work as for any
 * image. Made the first time it is needed, inactive (so it is not listed until the admin adds a preview and turns it
 * on); its credit price is what a generation after the free one costs.
 */
async function zodiacTemplate() {
  const existing = await prisma.template.findUnique({ where: { id: ZODIAC_TEMPLATE_ID } });
  if (existing) return existing;
  const cfg = await getPricingConfig();
  try {
    return await prisma.template.create({
      data: {
        id: ZODIAC_TEMPLATE_ID,
        name: "2027 Zodiac Vision",
        nameMn: "2027 Зурхайн төсөөлөл",
        description: "Your personal 2027 zodiac poster, from your selfie and birthdate.",
        descriptionMn: "Сэлфи, төрсөн өдрөөрөө 2027 оны хувийн зурхайн постероо бүтээ.",
        type: "IMAGE",
        aspectRatio: "9:16",
        requiredPhotoCount: 1,
        photoRequirement: "FACE",
        creditCost: creditsForCostUsd(PORTRAIT_COST_USD, cfg, "image"),
        active: false,
        excludeFromTrending: true,
        generationConfig: {
          provider: "marketing-image",
          prompt: "Written per person by the 2027 Zodiac Vision page.",
          quality: "medium",
          resolution: "2k",
          aspectRatio: "9:16",
        },
      },
    });
  } catch {
    // Made by a parallel request just now.
    return prisma.template.findUniqueOrThrow({ where: { id: ZODIAC_TEMPLATE_ID } });
  }
}

/** Admins test the feature: for them every generation takes the free path (and skips the per-address limit). */
async function isAdmin(actor: Actor) {
  if (!actor.userId) return false;
  const user = await prisma.user.findUnique({ where: { id: actor.userId }, select: { isAdmin: true } });
  return user?.isAdmin === true;
}

/** Whether this person still has their free generation: no earlier one that did not fail. */
async function hasFreeLeft(actor: Actor) {
  if (await isAdmin(actor)) return true;
  const owners = [
    ...(actor.userId ? [{ userId: actor.userId }] : []),
    ...(actor.guestId ? [{ guestId: actor.guestId }] : []),
  ];
  if (owners.length === 0) return true;
  const used = await prisma.generation.count({
    where: { templateId: ZODIAC_TEMPLATE_ID, status: { not: "FAILED" }, OR: owners },
  });
  return used === 0;
}

/** GET /api/zodiac: whether the next generation is free, and its price otherwise. */
export async function GET() {
  const actor = await getActor();
  const template = await zodiacTemplate();
  return Response.json({ free: await hasFreeLeft(actor), price: Number(template.creditCost), signedIn: Boolean(actor.userId) });
}

class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, readonly extra?: object) {
    super(code);
  }
}

/**
 * POST /api/zodiac  { uploadId, birthdate: "YYYY-MM-DD", goals: string[1..2], style?, name? }
 *
 * The sign, age and prompt are worked out here from the birthdate (never by a model). The reading is written now and
 * kept with the generation (private to its owner, like the picture), so /zodiac-2027/<id> can show it again from
 * History. The log never contains the birthdate, name or reading.
 * The portrait then runs like any image generation (poll /api/status/:id). The first one is free; after that it costs
 * the template's credits and needs an account.
 */
export async function POST(req: Request) {
  const actor = await getActor({ createGuest: true });
  let body: { uploadId?: unknown; birthdate?: unknown; goals?: unknown; style?: unknown; name?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  const birth = parseBirthdate(body.birthdate);
  const goals = parseGoals(body.goals);
  const style = parseStyle(body.style);
  const name = typeof body.name === "string" ? body.name.replace(/\s+/g, " ").trim().slice(0, 30) : "";
  if (typeof body.uploadId !== "string" || !birth || !goals) {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  const upload = await prisma.upload.findFirst({ where: { id: body.uploadId, ownerKey: { in: actor.keys } }, select: { id: true } });
  if (!upload) return Response.json({ error: "invalid_image" }, { status: 400 });

  const template = await zodiacTemplate();
  const owner = actor.userId ? { userId: actor.userId } : { guestId: actor.guestId, userId: null };

  // One zodiac portrait at a time per person (settle ones left behind first, refunding failures).
  const running = await prisma.generation.findMany({
    where: { templateId: ZODIAC_TEMPLATE_ID, status: { in: ["QUEUED", "PROCESSING"] }, ...owner },
    take: 5,
  });
  await Promise.all(running.map(refreshGeneration));
  const stillRunning = await prisma.generation.count({
    where: {
      templateId: ZODIAC_TEMPLATE_ID,
      status: { in: ["QUEUED", "PROCESSING"] },
      createdAt: { gt: new Date(Date.now() - 30 * 60 * 1000) },
      ...owner,
    },
  });
  if (stillRunning > 0) return Response.json({ error: "too_many_active" }, { status: 429 });

  const ip = clientIp(req);
  const admin = await isAdmin(actor);
  const free = admin || ((await hasFreeLeft(actor)) && recentFree(ip).length < FREE_PER_IP_PER_DAY);
  const cost = template.creditCost;

  let generation;
  try {
    generation = await prisma.$transaction(async (tx) => {
      if (!free) {
        if (!actor.userId) throw new HttpError(401, "login_required");
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${actor.userId} FOR UPDATE`;
        const charged = await tx.user.updateMany({
          where: { id: actor.userId, credits: { gte: cost } },
          data: { credits: { decrement: cost } },
        });
        if (charged.count === 0) {
          const user = await tx.user.findUnique({ where: { id: actor.userId }, select: { credits: true } });
          throw new HttpError(402, "insufficient_credits", { required: Number(cost), balance: Number(user?.credits ?? 0) });
        }
      }
      const created = await tx.generation.create({
        data: {
          userId: actor.userId,
          guestId: actor.guestId,
          templateId: ZODIAC_TEMPLATE_ID,
          status: "QUEUED",
          inputKeys: [upload.id],
          creditCost: free ? new Prisma.Decimal(0) : cost,
          resolution: "2k",
        },
      });
      if (!free) {
        await tx.creditLedger.create({
          data: { userId: actor.userId!, delta: cost.neg(), reason: "GENERATION", generationId: created.id },
        });
      }
      return created;
    });
  } catch (e) {
    if (e instanceof HttpError) return Response.json({ error: e.code, ...e.extra }, { status: e.status });
    throw e;
  }
  if (free && !admin) recentFree(ip).push(Date.now());

  const sign = signOf(birth.month, birth.day);
  try {
    // The portrait and the reading are made at the same time; the reading never fails (it has a fallback).
    const [taskId, reading] = await Promise.all([
      submitImageEdit({
        imageUrls: [`${getBaseUrl(req)}/api/uploads/${upload.id}`],
        prompt: portraitPrompt(sign, goals, style),
        quality: "medium",
        resolution: "2k",
        aspectRatio: "9:16",
      }),
      writeReading(sign, goals, ageIn2027(birth)),
    ]);
    const details: ZodiacDetails = { kind: "zodiac-2027", signId: sign.id, goals, birthdate: body.birthdate as string, name, reading };
    await prisma.generation.update({
      where: { id: generation.id },
      data: { providerTaskId: taskId, status: "PROCESSING", details: details as object },
    });
    // No birthdate, goals or reading in the log: only what is needed to follow a job.
    console.log(`[zodiac] ${generation.id} submitted (${free ? "free" : "paid"}, ${style})`);
    return Response.json({ id: generation.id, free }, { status: 202 });
  } catch (e) {
    console.error("[zodiac] submit failed", e instanceof Error ? e.message : e);
    await failGeneration(generation.id, "provider_submit_failed"); // refunds a paid one
    return Response.json({ error: "generation_failed" }, { status: 502 });
  }
}
