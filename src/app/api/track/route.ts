import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { DIRECT, deviceOf, isBot, rememberVisit, visitSource } from "@/lib/tracking";

/** Cloudflare's two-letter country code; "XX" (unknown) and "T1" (Tor) are dropped. */
function countryOf(value: string | null) {
  const code = value?.trim().toUpperCase() ?? "";
  return /^[A-Z]{2}$/.test(code) && code !== "XX" && code !== "T1" ? code : null;
}

/** A visit from the same browser and source within this long counts once. */
const SAME_VISIT_MS = 30 * 60 * 1000;

/**
 * Records the first page of a visit (sent once per tab by VisitTracker, and again when a
 * tagged link is opened). Always answers 204: tracking must never break the page.
 */
export async function POST(req: Request) {
  try {
    const userAgent = req.headers.get("user-agent") ?? "";
    if (isBot(userAgent)) return new Response(null, { status: 204 });

    const body = (await req.json().catch(() => ({}))) as { path?: unknown; search?: unknown; referrer?: unknown };
    const path = typeof body.path === "string" ? body.path.slice(0, 200) : "/";
    const search = typeof body.search === "string" ? body.search.slice(0, 500) : "";
    const referrer = typeof body.referrer === "string" ? body.referrer.slice(0, 500) : "";
    const ownHost = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";

    const source = visitSource({ search, referrer, userAgent, ownHost });
    if (!source || path.startsWith("/admin") || path.startsWith("/api")) return new Response(null, { status: 204 });

    const session = await auth();
    const userId = session?.user?.id ?? null;
    if (userId) {
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { isAdmin: true, isTest: true } });
      if (user?.isAdmin || user?.isTest) return new Response(null, { status: 204 });
    }

    const visitorId = await rememberVisit(source);
    const recent = await prisma.visit.findFirst({
      where: { visitorId, source, createdAt: { gt: new Date(Date.now() - SAME_VISIT_MS) } },
      select: { id: true },
    });
    if (!recent) {
      await prisma.visit.create({
        data: {
          visitorId,
          source: source === DIRECT ? DIRECT : source,
          landingPath: path,
          userId,
          device: deviceOf(userAgent),
          country: countryOf(req.headers.get("cf-ipcountry")),
        },
      });
    }
  } catch (e) {
    console.error("[track] visit not recorded", e);
  }
  return new Response(null, { status: 204 });
}
