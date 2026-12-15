import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";

/**
 * First-party visit tracking: where visitors come from and which source brings sign-ups and
 * payments. No third-party script; two cookies of our own:
 *  - VISITOR_COOKIE: an anonymous random id, to count unique visitors.
 *  - SOURCE_COOKIE: the last source that brought this browser here (a ?src= link, or a social
 *    app / search engine), kept 30 days and stamped on the account when it signs up.
 */
export const VISITOR_COOKIE = "zv";
export const SOURCE_COOKIE = "zsrc";
const SOURCE_DAYS = 30;

/** Name used for visits with no link tag and no referring site. */
export const DIRECT = "direct";

/** A `?src=` tag as typed into a link: lower case letters, digits, "-" and "_", at most 40 characters. */
export function cleanTag(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const tag = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return tag || null;
}

const REFERRERS: [RegExp, string][] = [
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/, "facebook"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)(tiktok\.com|tiktokv\.com)$/, "tiktok"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
  [/(^|\.)(t\.co|x\.com|twitter\.com)$/, "x"],
  [/(^|\.)threads\.(net|com)$/, "threads"],
  [/(^|\.)google\.[a-z.]+$/, "google"],
  [/(^|\.)(bing\.com|yandex\.[a-z]+|duckduckgo\.com)$/, "search"],
];

/** In-app browsers often send no referrer, but say which app they are in their user agent. */
const APPS: [RegExp, string][] = [
  [/Instagram/i, "instagram"],
  [/FBAN|FBAV|FB_IAB|FBIOS|Messenger/i, "facebook"],
  [/musical_ly|BytedanceWebview|TikTok/i, "tiktok"],
];

const BOTS = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|monitor|curl|wget|python|node-fetch/i;

/** Phone, tablet or computer, from the user agent. */
export function deviceOf(userAgent: string): "mobile" | "tablet" | "desktop" {
  if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(userAgent)) return "tablet";
  if (/Mobi|iPhone|iPod|Android|Windows Phone|IEMobile|Opera Mini/i.test(userAgent)) return "mobile";
  return "desktop";
}

export function isBot(userAgent: string) {
  return !userAgent || BOTS.test(userAgent);
}

/**
 * Where a visit came from: an explicit `?src=` (or utm_source) tag wins, then the referring
 * site, then the app the browser is inside. Null means the referrer is our own site (not a new visit).
 */
export function visitSource(input: { search: string; referrer: string; userAgent: string; ownHost: string }): string | null {
  const params = new URLSearchParams(input.search);
  const tag = cleanTag(params.get("src")) ?? cleanTag(params.get("utm_source"));
  if (tag) return tag;

  let host = "";
  try {
    host = input.referrer ? new URL(input.referrer).hostname.toLowerCase().replace(/^www\./, "") : "";
  } catch {
    host = "";
  }
  if (host) {
    const own = input.ownHost.toLowerCase().replace(/^www\./, "").split(":")[0];
    if (host === own || host.endsWith(`.${own}`) || host === "localhost") return null;
    for (const [pattern, name] of REFERRERS) if (pattern.test(host)) return name;
  }
  for (const [pattern, name] of APPS) if (pattern.test(input.userAgent)) return name;
  return host ? cleanTag(`site-${host}`) ?? "other" : DIRECT;
}

/** Reads (or creates) the visitor id, and records `source` as the attribution unless it is "direct". */
export async function rememberVisit(source: string) {
  const jar = await cookies();
  const secure = process.env.NODE_ENV === "production";
  let visitorId = jar.get(VISITOR_COOKIE)?.value ?? "";
  if (!/^[0-9a-f-]{36}$/.test(visitorId)) {
    visitorId = randomUUID();
    jar.set(VISITOR_COOKIE, visitorId, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 60 * 60 * 24 * 365 });
  }
  // A direct visit never overwrites a real source, so a link click still gets credit when they come back later.
  if (source !== DIRECT || !jar.get(SOURCE_COOKIE)) {
    jar.set(SOURCE_COOKIE, source, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 60 * 60 * 24 * SOURCE_DAYS });
  }
  return visitorId;
}

/** The source and visitor to stamp on a new account; empty outside a request (scripts, tests). */
export async function signupAttribution(): Promise<{ signupSource?: string; visitorId?: string }> {
  try {
    const jar = await cookies();
    const source = cleanTag(jar.get(SOURCE_COOKIE)?.value);
    const visitorId = jar.get(VISITOR_COOKIE)?.value;
    return {
      ...(source ? { signupSource: source } : {}),
      ...(visitorId && /^[0-9a-f-]{36}$/.test(visitorId) ? { visitorId } : {}),
    };
  } catch {
    return {};
  }
}
