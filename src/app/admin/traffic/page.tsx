import Link from "next/link";
import { headers } from "next/headers";
import { LinkBuilder } from "@/components/admin/LinkBuilder";
import { baseUrlFromHeaders } from "@/lib/actor";
import { prisma } from "@/lib/db";
import { ZODIAC_PAGE, ZODIAC_TEMPLATE_ID } from "@/lib/zodiac";
import { getTrafficReport, UNTRACKED, type SourceRow } from "@/lib/traffic";

export const dynamic = "force-dynamic";

const PERIODS = [
  { key: "7", label: "7 days", days: 7 },
  { key: "30", label: "30 days", days: 30 },
  { key: "90", label: "90 days", days: 90 },
  { key: "all", label: "All time", days: null },
] as const;

const num = (n: number) => n.toLocaleString("en-US");
const mnt = (n: number) => `${n.toLocaleString("en-US")}₮`;
const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "–");

/** Where visitors come from and which sources turn into sign-ups and payments, plus tagged links for posts. */
export default async function TrafficPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const { period: periodParam } = await searchParams;
  const period = PERIODS.find((p) => p.key === periodParam) ?? PERIODS[1];
  const [report, templates, firstVisit, hdrs] = await Promise.all([
    getTrafficReport(period.days),
    prisma.template.findMany({
      where: { active: true, id: { not: ZODIAC_TEMPLATE_ID } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, nameMn: true },
    }),
    prisma.visit.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
    headers(),
  ]);
  const siteUrl = (process.env.APP_URL?.trim() || baseUrlFromHeaders(hdrs)).replace(/\/+$/, "");
  const linkPages = [
    { path: "/", label: "Home page" },
    { path: "/templates", label: "All templates" },
    { path: ZODIAC_PAGE, label: "2027 Zodiac Vision" },
    { path: "/pricing", label: "Credits / pricing" },
    ...templates.map((t) => ({ path: `/templates/${t.id}`, label: `Template: ${t.nameMn || t.name}` })),
  ];

  return (
    <div className="space-y-8 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Traffic</h1>
          <p className="text-sm text-foreground/60">
            Where visitors come from, and which sources bring sign-ups and payments. Admins and test accounts are not counted.
            {firstVisit ? ` Tracking since ${firstVisit.createdAt.toISOString().slice(0, 10)}.` : " No visits recorded yet."}
          </p>
        </div>
        <div className="flex gap-1">
          {PERIODS.map((p) => (
            <Link
              key={p.key}
              href={`/admin/traffic?period=${p.key}`}
              className={`btn-compact ${p.key === period.key ? "btn-primary" : "btn-glass"}`}
            >
              {p.label}
            </Link>
          ))}
        </div>
      </div>

      <section className="glass-panel space-y-3 rounded-2xl p-5">
        <h2 className="text-lg font-semibold">Make a link for a post</h2>
        <p className="text-sm text-foreground/60">
          Put this link in the post, bio or ad. Everyone who opens it is counted under its name, and so are their sign-ups and
          payments for the next 30 days.
        </p>
        <LinkBuilder baseUrl={siteUrl} pages={linkPages} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">By source</h2>
        <div className="overflow-x-auto rounded-2xl border border-foreground/15">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-foreground/5 text-left text-foreground/70">
              <tr>
                <th className="px-3 py-2 font-medium">Source</th>
                <th className="px-3 py-2 text-right font-medium">Visits</th>
                <th className="px-3 py-2 text-right font-medium">Visitors</th>
                <th className="px-3 py-2 text-right font-medium">Sign-ups</th>
                <th className="px-3 py-2 text-right font-medium">Made something</th>
                <th className="px-3 py-2 text-right font-medium">Paid</th>
                <th className="px-3 py-2 text-right font-medium">Revenue</th>
                <th className="px-3 py-2 text-right font-medium">Visitor → sign-up</th>
                <th className="px-3 py-2 text-right font-medium">Sign-up → paid</th>
              </tr>
            </thead>
            <tbody>
              {report.sources.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-3 py-6 text-center text-foreground/50">
                    Nothing yet for this period.
                  </td>
                </tr>
              )}
              {report.sources.map((r) => (
                <Row key={r.source} row={r} />
              ))}
              {report.sources.length > 1 && <Row row={report.totals} bold />}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-foreground/50">
          Sign-ups, paid and revenue count the people who signed up in this period, credited to the source that brought them (the
          last tagged link or app within 30 days). Revenue is everything they have paid so far. “{UNTRACKED}” are accounts made
          before tracking was added.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Landing pages</h2>
        <div className="overflow-x-auto rounded-2xl border border-foreground/15">
          <table className="w-full text-sm">
            <thead className="bg-foreground/5 text-left text-foreground/70">
              <tr>
                <th className="px-3 py-2 font-medium">First page of the visit</th>
                <th className="px-3 py-2 text-right font-medium">Visits</th>
                <th className="px-3 py-2 text-right font-medium">Visitors</th>
              </tr>
            </thead>
            <tbody>
              {report.pages.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-3 py-6 text-center text-foreground/50">
                    Nothing yet for this period.
                  </td>
                </tr>
              )}
              {report.pages.map((p) => (
                <tr key={p.path} className="border-t border-foreground/10">
                  <td className="px-3 py-2 font-mono text-xs">{p.path}</td>
                  <td className="px-3 py-2 text-right">{num(p.visits)}</td>
                  <td className="px-3 py-2 text-right">{num(p.visitors)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Row({ row, bold = false }: { row: SourceRow; bold?: boolean }) {
  return (
    <tr className={`border-t border-foreground/10 ${bold ? "font-semibold" : ""}`}>
      <td className="px-3 py-2">{row.source === UNTRACKED ? <span className="text-foreground/50">{row.source}</span> : row.source}</td>
      <td className="px-3 py-2 text-right">{num(row.visits)}</td>
      <td className="px-3 py-2 text-right">{num(row.visitors)}</td>
      <td className="px-3 py-2 text-right">{num(row.signups)}</td>
      <td className="px-3 py-2 text-right">{num(row.creators)}</td>
      <td className="px-3 py-2 text-right">{num(row.buyers)}</td>
      <td className="px-3 py-2 text-right">{mnt(row.revenueMnt)}</td>
      <td className="px-3 py-2 text-right">{row.source === UNTRACKED ? "–" : pct(row.signups, row.visitors)}</td>
      <td className="px-3 py-2 text-right">{pct(row.buyers, row.signups)}</td>
    </tr>
  );
}
