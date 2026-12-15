import Link from "next/link";
import { headers } from "next/headers";
import { DailyVisitorsChart } from "@/components/admin/DailyVisitorsChart";
import { LinkBuilder } from "@/components/admin/LinkBuilder";
import { baseUrlFromHeaders } from "@/lib/actor";
import { prisma } from "@/lib/db";
import { ZODIAC_PAGE, ZODIAC_TEMPLATE_ID } from "@/lib/zodiac";
import {
  getTrafficReport,
  getVisitorOverview,
  UNTRACKED,
  type SourceRow,
} from "@/lib/traffic";

export const dynamic = "force-dynamic";

const PERIODS = [
  { key: "7", label: "7 days", days: 7 },
  { key: "30", label: "30 days", days: 30 },
  { key: "90", label: "90 days", days: 90 },
  { key: "all", label: "All time", days: null },
] as const;

const num = (n: number) => n.toLocaleString("en-US");
const mnt = (n: number) => `${n.toLocaleString("en-US")}₮`;
const pct = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part / whole) * 100)}%` : "–";

/** Where visitors come from and which sources turn into sign-ups and payments, plus tagged links for posts. */
export default async function TrafficPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const { period: periodParam } = await searchParams;
  const period = PERIODS.find((p) => p.key === periodParam) ?? PERIODS[1];
  const [overview, report, templates, firstVisit, hdrs] = await Promise.all([
    getVisitorOverview(period.days),
    getTrafficReport(period.days),
    prisma.template.findMany({
      where: { active: true, id: { not: ZODIAC_TEMPLATE_ID } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, nameMn: true },
    }),
    prisma.visit.findFirst({
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
    headers(),
  ]);
  const siteUrl = (
    process.env.APP_URL?.trim() || baseUrlFromHeaders(hdrs)
  ).replace(/\/+$/, "");
  const linkPages = [
    { path: "/", label: "Home page" },
    { path: "/templates", label: "All templates" },
    { path: ZODIAC_PAGE, label: "2027 Zodiac Vision" },
    { path: "/pricing", label: "Credits / pricing" },
    ...templates.map((t) => ({
      path: `/templates/${t.id}`,
      label: `Template: ${t.nameMn || t.name}`,
    })),
  ];

  return (
    <div className="space-y-8 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Traffic</h1>
          <p className="text-sm text-foreground/60">
            Where visitors come from, and which sources bring sign-ups and
            payments. Admins and test accounts are not counted.
            {firstVisit
              ? ` Tracking since ${firstVisit.createdAt.toISOString().slice(0, 10)}.`
              : " No visits recorded yet."}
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

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile
          label="Active now"
          value={overview.activeNow}
          hint="visits started in the last 30 minutes"
          live
        />
        <Tile
          label="Today"
          value={overview.today.visitors}
          hint={`${num(overview.today.visits)} visits · Ulaanbaatar time`}
        />
        <Tile
          label="Last 7 days"
          value={overview.week.visitors}
          hint={`${num(overview.week.visits)} visits`}
        />
        <Tile
          label="Last 30 days"
          value={overview.month.visitors}
          hint={`${num(overview.month.visits)} visits`}
        />
      </section>

      <section className="glass-panel space-y-4 rounded-2xl p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">Visitors per day</h2>
          <p className="text-xs text-foreground/50">
            {period.days
              ? `Last ${overview.daily.length} days`
              : "Last 90 days"}{" "}
            · unique visitors · hover a bar for the numbers
          </p>
        </div>
        <DailyVisitorsChart points={overview.daily} />
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        <Breakdown
          title="New vs returning"
          rows={[
            { name: "New visitors", visitors: overview.newVisitors },
            {
              name: "Returning visitors",
              visitors: overview.returningVisitors,
            },
          ]}
        />
        <Breakdown
          title="Devices"
          rows={overview.devices.map((d) => ({
            ...d,
            name: DEVICE_NAMES[d.name] ?? d.name,
          }))}
        />
        <Breakdown
          title="Countries"
          rows={overview.countries.map((c) => ({
            ...c,
            name: countryName(c.name),
          }))}
        />
      </section>

      <section className="glass-panel space-y-3 rounded-2xl p-5">
        <h2 className="text-lg font-semibold">Make a link for a post</h2>
        <p className="text-sm text-foreground/60">
          Put this link in the post, bio or ad. Everyone who opens it is counted
          under its name, and so are their sign-ups and payments for the next 30
          days.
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
                <th className="px-3 py-2 text-right font-medium">
                  Made something
                </th>
                <th className="px-3 py-2 text-right font-medium">Paid</th>
                <th className="px-3 py-2 text-right font-medium">Revenue</th>
                <th className="px-3 py-2 text-right font-medium">
                  Visitor → sign-up
                </th>
                <th className="px-3 py-2 text-right font-medium">
                  Sign-up → paid
                </th>
              </tr>
            </thead>
            <tbody>
              {report.sources.length === 0 && (
                <tr>
                  <td
                    colSpan={9}
                    className="px-3 py-6 text-center text-foreground/50"
                  >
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
          Sign-ups, paid and revenue count the people who signed up in this
          period, credited to the source that brought them (the last tagged link
          or app within 30 days). Revenue is everything they have paid so far. “
          {UNTRACKED}” are accounts made before tracking was added.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Landing pages</h2>
        <div className="overflow-x-auto rounded-2xl border border-foreground/15">
          <table className="w-full text-sm">
            <thead className="bg-foreground/5 text-left text-foreground/70">
              <tr>
                <th className="px-3 py-2 font-medium">
                  First page of the visit
                </th>
                <th className="px-3 py-2 text-right font-medium">Visits</th>
                <th className="px-3 py-2 text-right font-medium">Visitors</th>
              </tr>
            </thead>
            <tbody>
              {report.pages.length === 0 && (
                <tr>
                  <td
                    colSpan={3}
                    className="px-3 py-6 text-center text-foreground/50"
                  >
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
    <tr
      className={`border-t border-foreground/10 ${bold ? "font-semibold" : ""}`}
    >
      <td className="px-3 py-2">
        {row.source === UNTRACKED ? (
          <span className="text-foreground/50">{row.source}</span>
        ) : (
          row.source
        )}
      </td>
      <td className="px-3 py-2 text-right">{num(row.visits)}</td>
      <td className="px-3 py-2 text-right">{num(row.visitors)}</td>
      <td className="px-3 py-2 text-right">{num(row.signups)}</td>
      <td className="px-3 py-2 text-right">{num(row.creators)}</td>
      <td className="px-3 py-2 text-right">{num(row.buyers)}</td>
      <td className="px-3 py-2 text-right">{mnt(row.revenueMnt)}</td>
      <td className="px-3 py-2 text-right">
        {row.source === UNTRACKED ? "–" : pct(row.signups, row.visitors)}
      </td>
      <td className="px-3 py-2 text-right">{pct(row.buyers, row.signups)}</td>
    </tr>
  );
}

const DEVICE_NAMES: Record<string, string> = {
  mobile: "Phone",
  tablet: "Tablet",
  desktop: "Computer",
  unknown: "Unknown (before this was recorded)",
};

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
function countryName(code: string) {
  if (code === "unknown") return "Unknown";
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

function Tile({
  label,
  value,
  hint,
  live = false,
}: {
  label: string;
  value: number;
  hint: string;
  live?: boolean;
}) {
  return (
    <div className="glass-panel rounded-2xl p-4">
      <div className="flex items-center gap-2 text-sm text-foreground/60">
        {live && (
          <span
            className="size-2 rounded-full bg-emerald-400"
            aria-hidden="true"
          />
        )}
        {label}
      </div>
      <div className="mt-1 text-3xl font-bold tabular-nums">{num(value)}</div>
      <div className="text-xs text-foreground/50">
        {live ? hint : `visitors · ${hint}`}
      </div>
    </div>
  );
}

/** A small ranked list with a thin share bar per row (the share is also written out, so it never relies on the bar alone). */
function Breakdown({
  title,
  rows,
}: {
  title: string;
  rows: { name: string; visitors: number }[];
}) {
  const total = rows.reduce((sum, r) => sum + r.visitors, 0);
  return (
    <div className="glass-panel space-y-3 rounded-2xl p-4">
      <h3 className="font-semibold">{title}</h3>
      {total === 0 ? (
        <p className="text-sm text-foreground/50">
          No visitors in this period.
        </p>
      ) : (
        <ul className="space-y-2 text-sm">
          {rows.map((r) => (
            <li key={r.name} className="space-y-1">
              <div className="flex justify-between gap-2">
                <span className="truncate">{r.name}</span>
                <span className="shrink-0 tabular-nums text-foreground/70">
                  {num(r.visitors)} · {pct(r.visitors, total)}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-foreground/10">
                <div
                  className="h-full rounded-full bg-[#5b8cff]"
                  style={{ width: `${(r.visitors / total) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
