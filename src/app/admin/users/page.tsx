import Link from "next/link";
import { adjustUserCreditsAction } from "@/app/actions/admin-users";
import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { prisma } from "@/lib/db";
import { getUserStats, getZodiacStats, MAX_ADJUSTMENT } from "@/lib/user-stats";
import type { Prisma } from "@/generated/prisma/client";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

const NOTICES: Record<string, string> = {
  added: "Credits added.",
  removed: "Credits removed.",
  invalid: `Enter a whole number of credits, up to ${MAX_ADJUSTMENT.toLocaleString("en-US")}, then press Add or Remove.`,
  not_enough: "Not removed: the user doesn't have that many credits.",
  missing: "That user no longer exists.",
};

const date = (d: Date) => d.toISOString().slice(0, 10);
const mnt = (n: number) => `${n.toLocaleString("en-US")}₮`;

/** Every user, newest first: search, balance, activity, credits bought and used, and a box to add or remove credits by hand. */
export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; notice?: string; detail?: string }>;
}) {
  const { q = "", page: pageParam, notice, detail } = await searchParams;
  const query = q.trim();
  const page = Math.max(1, Number(pageParam) || 1);

  const where: Prisma.UserWhereInput = query
    ? {
        OR: [
          { publicId: { contains: query, mode: "insensitive" } },
          { email: { contains: query, mode: "insensitive" } },
          { name: { contains: query, mode: "insensitive" } },
        ],
      }
    : {};

  const [stats, zodiac, matching, users] = await Promise.all([
    getUserStats(),
    getZodiacStats(),
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        publicId: true,
        name: true,
        email: true,
        credits: true,
        isTest: true,
        isAdmin: true,
        createdAt: true,
        termsAcceptedAt: true,
        termsVersion: true,
        _count: { select: { generations: { where: { status: "COMPLETED" } } } },
      },
    }),
  ]);

  const spent = new Map(
    (
      await prisma.payment.groupBy({
        by: ["userId"],
        where: { userId: { in: users.map((u) => u.id) }, status: "SUCCEEDED" },
        _sum: { amountMnt: true },
      })
    ).map((row) => [row.userId, row._sum.amountMnt ?? 0]),
  );

  // What each user bought and really used (generations minus the ones refunded for failing), and when they last spent:
  // the facts needed when someone asks for their money back.
  const ledger = await prisma.creditLedger.groupBy({
    by: ["userId", "reason"],
    where: { userId: { in: users.map((u) => u.id) }, reason: { in: ["PURCHASE", "GENERATION", "REFUND"] } },
    _sum: { delta: true },
    _max: { createdAt: true },
  });
  const usage = new Map<string, { bought: number; used: number; last: Date | null }>();
  for (const row of ledger) {
    const u = usage.get(row.userId) ?? { bought: 0, used: 0, last: null };
    const sum = Number(row._sum.delta ?? 0);
    if (row.reason === "PURCHASE") u.bought += sum;
    else u.used -= sum;
    if (row.reason === "GENERATION") u.last = row._max.createdAt;
    usage.set(row.userId, u);
  }
  const amountOf = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

  const pages = Math.max(1, Math.ceil(matching / PAGE_SIZE));
  const pageHref = (p: number) => `/admin/users?${new URLSearchParams({ ...(query ? { q: query } : {}), page: String(p) })}`;
  const back = pageHref(page);

  return (
    <div className="pt-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Users detail</h1>
        <Link href="/admin" className="text-sm text-foreground/60 hover:text-foreground">
          ← Templates
        </Link>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        {[
          { label: "Users", value: stats.total },
          { label: "New in the last 7 days", value: stats.newThisWeek },
          { label: "Have paid", value: stats.paying },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-foreground/15 p-4">
            <p className="text-2xl font-bold tabular-nums">{s.value.toLocaleString("en-US")}</p>
            <p className="text-xs text-foreground/60">{s.label}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-foreground/50">Test accounts are not counted.</p>

      <section className="mt-6 rounded-2xl border border-amber-200/30 bg-amber-200/5 p-4">
        <h2 className="font-semibold">2027 Zodiac Vision</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "People who used it", value: zodiac.people, note: `${zodiac.signedIn} signed in · ${zodiac.guests} guests` },
            { label: "Posters made", value: zodiac.posters, note: `${zodiac.lastWeek} started in the last 7 days` },
            { label: "Free posters", value: zodiac.free, note: `${zodiac.paid} paid with credits` },
            { label: "Failed (refunded)", value: zodiac.failed, note: "not counted above" },
          ].map((s) => (
            <div key={s.label} className="rounded-xl border border-foreground/10 p-3">
              <p className="text-2xl font-bold tabular-nums">{s.value.toLocaleString("en-US")}</p>
              <p className="text-xs text-foreground/70">{s.label}</p>
              <p className="mt-0.5 text-[11px] text-foreground/45">{s.note}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-foreground/50">Your admin and test accounts are not counted. A guest is one browser.</p>
      </section>

      {notice && NOTICES[notice] && (
        <p className="mt-4 rounded-xl border border-foreground/20 p-3 text-sm">
          {NOTICES[notice]}
          {detail ? ` ${detail}` : ""}
        </p>
      )}

      <form className="mt-6 flex gap-2" action="/admin/users">
        <input
          name="q"
          defaultValue={query}
          placeholder="Search by ID (USR_…), email or name"
          className="w-full rounded-xl border border-foreground/30 bg-transparent px-3 py-2"
        />
        <button className="btn-glass btn-compact">Search</button>
        {query && (
          <Link href="/admin/users" className="btn-glass btn-compact">
            Clear
          </Link>
        )}
      </form>
      <p className="mt-2 text-sm text-foreground/60">
        {matching.toLocaleString("en-US")} {query ? "matching" : "in total"}
        {pages > 1 ? ` · page ${page} of ${pages}` : ""}
      </p>

      <ul className="mt-3 space-y-2">
        {users.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-foreground/15 p-3">
            <div className="min-w-[220px] flex-1">
              <p className="font-semibold">
                {u.publicId}
                {u.isAdmin && <span className="ml-2 rounded-full bg-brand/30 px-2 py-0.5 text-[11px]">admin</span>}
                {u.isTest && <span className="ml-2 rounded-full bg-foreground/15 px-2 py-0.5 text-[11px]">test</span>}
              </p>
              <p className="truncate text-sm text-foreground/70">
                {u.name || "—"} · {u.email || "no email"}
              </p>
              <p className="text-xs text-foreground/50">
                Joined {date(u.createdAt)} · {u._count.generations} generations · paid {mnt(spent.get(u.id) ?? 0)}
              </p>
              <p className="text-xs text-foreground/50">
                Credits bought {amountOf(usage.get(u.id)?.bought ?? 0)} · used {amountOf(usage.get(u.id)?.used ?? 0)}
                {usage.get(u.id)?.last && ` · last used ${date(usage.get(u.id)!.last!)}`}
              </p>
              <p className="text-xs text-foreground/50">
                {u.termsAcceptedAt ? `Agreed to the terms ${date(u.termsAcceptedAt)} (version ${u.termsVersion})` : "Has not agreed to the terms yet"}
              </p>
            </div>
            <p className="w-28 text-right">
              <span className="text-lg font-bold tabular-nums">{Number(u.credits).toLocaleString("en-US", { maximumFractionDigits: 2 })}</span>
              <span className="block text-xs text-foreground/60">credits</span>
            </p>
            <form action={adjustUserCreditsAction} className="flex items-center gap-2">
              <input type="hidden" name="userId" value={u.id} />
              <input type="hidden" name="back" value={back} />
              <input
                name="amount"
                inputMode="numeric"
                placeholder="100"
                aria-label={`Credits to add or remove for ${u.publicId}`}
                className="w-24 rounded-xl border border-foreground/30 bg-transparent px-3 py-2 text-sm"
              />
              <button className="btn-primary btn-compact">Add</button>
              <ConfirmButton
                name="mode"
                value="remove"
                message={`Remove these credits from ${u.publicId}${u.email ? ` (${u.email})` : ""}? They have ${amountOf(Number(u.credits))}.`}
                className="btn-glass btn-compact !text-red-300"
              >
                Remove
              </ConfirmButton>
            </form>
          </li>
        ))}
      </ul>

      {pages > 1 && (
        <div className="mt-4 flex justify-between text-sm">
          {page > 1 ? <Link href={pageHref(page - 1)}>← Newer</Link> : <span />}
          {page < pages ? <Link href={pageHref(page + 1)}>Older →</Link> : <span />}
        </div>
      )}
    </div>
  );
}
