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
