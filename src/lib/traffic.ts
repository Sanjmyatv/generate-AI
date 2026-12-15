import { prisma } from "@/lib/db";

/** Label for accounts made before tracking existed (no signupSource). */
export const UNTRACKED = "(before tracking)";

export interface SourceRow {
  source: string;
  visits: number;
  visitors: number;
  signups: number;
  /** Sign-ups who finished at least one generation. */
  creators: number;
  /** Sign-ups with at least one paid credit pack. */
  buyers: number;
  revenueMnt: number;
}

export interface TrafficReport {
  sources: SourceRow[];
  pages: { path: string; visits: number; visitors: number }[];
  totals: SourceRow;
}

/**
 * The funnel per source over the last `days` days (null = all time): visits and unique visitors, then the
 * people who signed up in that window from that source, how many made something and how many paid
 * (all their payments so far). Admins and test accounts are left out.
 */
export async function getTrafficReport(days: number | null): Promise<TrafficReport> {
  const from = days ? new Date(Date.now() - days * 24 * 60 * 60 * 1000) : new Date(0);
  const [visitRows, pageRows, users] = await Promise.all([
    prisma.$queryRaw<{ source: string; visits: number; visitors: number }[]>`
      SELECT "source", COUNT(*)::int AS "visits", COUNT(DISTINCT "visitorId")::int AS "visitors"
      FROM "Visit" WHERE "createdAt" >= ${from} GROUP BY "source"`,
    prisma.$queryRaw<{ path: string; visits: number; visitors: number }[]>`
      SELECT "landingPath" AS "path", COUNT(*)::int AS "visits", COUNT(DISTINCT "visitorId")::int AS "visitors"
      FROM "Visit" WHERE "createdAt" >= ${from} GROUP BY "landingPath" ORDER BY "visits" DESC LIMIT 20`,
    prisma.user.findMany({
      where: { createdAt: { gte: from }, isAdmin: false, isTest: false },
      select: {
        signupSource: true,
        generations: { where: { status: "COMPLETED" }, select: { id: true }, take: 1 },
        payments: { where: { status: "SUCCEEDED" }, select: { amountMnt: true } },
      },
    }),
  ]);

  const rows = new Map<string, SourceRow>();
  const row = (source: string) => {
    let r = rows.get(source);
    if (!r) {
      r = { source, visits: 0, visitors: 0, signups: 0, creators: 0, buyers: 0, revenueMnt: 0 };
      rows.set(source, r);
    }
    return r;
  };
  for (const v of visitRows) Object.assign(row(v.source), { visits: v.visits, visitors: v.visitors });
  for (const u of users) {
    const r = row(u.signupSource ?? UNTRACKED);
    r.signups++;
    if (u.generations.length) r.creators++;
    if (u.payments.length) {
      r.buyers++;
      r.revenueMnt += u.payments.reduce((sum, p) => sum + p.amountMnt, 0);
    }
  }

  const sources = [...rows.values()].sort((a, b) => b.revenueMnt - a.revenueMnt || b.signups - a.signups || b.visits - a.visits);
  const totals = sources.reduce<SourceRow>(
    (t, r) => ({
      source: "Total",
      visits: t.visits + r.visits,
      visitors: t.visitors + r.visitors,
      signups: t.signups + r.signups,
      creators: t.creators + r.creators,
      buyers: t.buyers + r.buyers,
      revenueMnt: t.revenueMnt + r.revenueMnt,
    }),
    { source: "Total", visits: 0, visitors: 0, signups: 0, creators: 0, buyers: 0, revenueMnt: 0 },
  );
  return { sources, pages: pageRows, totals };
}

/** Mongolia's offset from UTC (no daylight saving), so "today" and each day start at local midnight. */
const UB_OFFSET = "8 hours";

export interface DayPoint {
  /** YYYY-MM-DD in Ulaanbaatar time. */
  date: string;
  visitors: number;
  visits: number;
}

export interface VisitorOverview {
  /** Visits that started in the last 30 minutes. */
  activeNow: number;
  today: { visitors: number; visits: number };
  week: { visitors: number; visits: number };
  month: { visitors: number; visits: number };
  /** One point per day over the chosen period (at most 90 days), oldest first, days without visits included. */
  daily: DayPoint[];
  /** Over the chosen period: share of unique visitors per device and per country. */
  devices: { name: string; visitors: number }[];
  countries: { name: string; visitors: number }[];
  /** Over the chosen period: visitors seen for the first time in it vs seen before it. */
  newVisitors: number;
  returningVisitors: number;
}

/** Google-Analytics-style headline numbers for the Traffic page. Visits are the first page of a browsing session. */
export async function getVisitorOverview(days: number | null): Promise<VisitorOverview> {
  const now = Date.now();
  const chartDays = Math.min(days ?? 90, 90);
  const from = days ? new Date(now - days * 86_400_000) : new Date(0);
  const chartFrom = new Date(now - chartDays * 86_400_000);
  const ago = (ms: number) => new Date(now - ms);

  const counts = (since: Date) => prisma.$queryRaw<{ visitors: number; visits: number }[]>`
    SELECT COUNT(DISTINCT "visitorId")::int AS "visitors", COUNT(*)::int AS "visits" FROM "Visit" WHERE "createdAt" >= ${since}`;

  const [active, today, week, month, daily, devices, countries, firstSeen] = await Promise.all([
    prisma.visit.count({ where: { createdAt: { gte: ago(30 * 60_000) } } }),
    prisma.$queryRaw<{ visitors: number; visits: number }[]>`
      SELECT COUNT(DISTINCT "visitorId")::int AS "visitors", COUNT(*)::int AS "visits" FROM "Visit"
      WHERE ("createdAt" + ${UB_OFFSET}::interval)::date = (NOW() AT TIME ZONE 'UTC' + ${UB_OFFSET}::interval)::date`,
    counts(ago(7 * 86_400_000)),
    counts(ago(30 * 86_400_000)),
    prisma.$queryRaw<{ day: string; visitors: number; visits: number }[]>`
      SELECT to_char(("createdAt" + ${UB_OFFSET}::interval)::date, 'YYYY-MM-DD') AS "day",
             COUNT(DISTINCT "visitorId")::int AS "visitors", COUNT(*)::int AS "visits"
      FROM "Visit" WHERE "createdAt" >= ${chartFrom} GROUP BY 1 ORDER BY 1`,
    prisma.$queryRaw<{ name: string; visitors: number }[]>`
      SELECT COALESCE("device", 'unknown') AS "name", COUNT(DISTINCT "visitorId")::int AS "visitors"
      FROM "Visit" WHERE "createdAt" >= ${from} GROUP BY 1 ORDER BY 2 DESC`,
    prisma.$queryRaw<{ name: string; visitors: number }[]>`
      SELECT COALESCE("country", 'unknown') AS "name", COUNT(DISTINCT "visitorId")::int AS "visitors"
      FROM "Visit" WHERE "createdAt" >= ${from} GROUP BY 1 ORDER BY 2 DESC LIMIT 12`,
    prisma.$queryRaw<{ fresh: number; returning: number }[]>`
      SELECT COUNT(*) FILTER (WHERE "first" >= ${from})::int AS "fresh", COUNT(*) FILTER (WHERE "first" < ${from})::int AS "returning"
      FROM (SELECT "visitorId", MIN("createdAt") AS "first", MAX("createdAt") AS "last" FROM "Visit" GROUP BY "visitorId") v
      WHERE "last" >= ${from}`,
  ]);

  // Fill in days without visits so the chart has no gaps.
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const points: DayPoint[] = [];
  const ubToday = new Date(now + 8 * 3_600_000);
  for (let i = chartDays - 1; i >= 0; i--) {
    const date = new Date(ubToday.getTime() - i * 86_400_000).toISOString().slice(0, 10);
    const d = byDay.get(date);
    points.push({ date, visitors: d?.visitors ?? 0, visits: d?.visits ?? 0 });
  }

  return {
    activeNow: active,
    today: today[0] ?? { visitors: 0, visits: 0 },
    week: week[0] ?? { visitors: 0, visits: 0 },
    month: month[0] ?? { visitors: 0, visits: 0 },
    daily: points,
    devices,
    countries,
    newVisitors: firstSeen[0]?.fresh ?? 0,
    returningVisitors: firstSeen[0]?.returning ?? 0,
  };
}
