import Link from "next/link";
import { auth } from "@/auth";
import { LoginButtons } from "@/components/LoginButtons";
import { Reveal } from "@/components/Reveal";
import { HISTORY_TABS, getCreditHistory, type HistoryRow, type HistoryTab } from "@/lib/credit-history";
import { templateName } from "@/lib/i18n/content";
import { getT } from "@/lib/i18n/server";
import type { Locale } from "@/lib/i18n/config";
import type { T } from "@/lib/i18n/translate";
import { getUserById } from "@/lib/users";

export const dynamic = "force-dynamic";

/** Credits as stored: whole numbers plain, otherwise up to 2 decimals. */
const num = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${num(Math.abs(n))}`;

/** Dates in Mongolian time, whatever timezone the server runs in. */
const when = (d: Date, locale: Locale) =>
  d.toLocaleString(locale === "mn" ? "mn-MN" : "en-GB", {
    timeZone: "Asia/Ulaanbaatar",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

function describe(row: HistoryRow, t: T, locale: Locale): { title: string; detail?: string } {
  const template = row.template ? templateName(row.template, locale) : undefined;
  switch (row.reason) {
    case "PURCHASE": {
      const pack = row.pack ? (locale === "mn" && row.pack.nameMn?.trim()) || row.pack.name : undefined;
      return {
        title: t("credits.row.purchase"),
        detail: row.pack ? `${pack} · ${row.pack.amountMnt.toLocaleString("en-US")}₮` : undefined,
      };
    }
    case "BONUS":
      return { title: t("credits.row.bonus") };
    case "GENERATION":
      return { title: t("credits.row.generation"), detail: template };
    case "REFUND":
      return { title: t("credits.row.refund"), detail: template };
    case "ADJUSTMENT":
      return { title: row.delta >= 0 ? t("credits.row.added") : t("credits.row.removed") };
  }
}

export default async function CreditHistoryPage({ searchParams }: { searchParams: Promise<{ tab?: string; page?: string }> }) {
  const { t, locale } = await getT();
  const session = await auth();
  const user = session?.user?.id ? await getUserById(session.user.id) : null;

  if (!user) {
    return (
      <div className="mx-auto max-w-sm py-10 text-center">
        <h1 className="text-3xl font-bold">{t("credits.title")}</h1>
        <p className="mt-2 mb-6 text-foreground/70">{t("profile.loginPrompt")}</p>
        <LoginButtons redirectTo="/profile/credits" />
      </div>
    );
  }

  const params = await searchParams;
  const tab: HistoryTab = (HISTORY_TABS as readonly string[]).includes(params.tab ?? "") ? (params.tab as HistoryTab) : "all";
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);
  const { totals, items, pages } = await getCreditHistory(user.id, tab, page);
  const href = (nextTab: HistoryTab, nextPage = 1) =>
    `/profile/credits${nextTab === "all" && nextPage === 1 ? "" : `?${new URLSearchParams({ tab: nextTab, ...(nextPage > 1 ? { page: String(nextPage) } : {}) })}`}`;

  const parts = [
    { label: t("credits.purchased"), value: totals.purchased, op: "=" },
    { label: t("credits.obtained"), value: totals.obtained, op: "+" },
    { label: t("credits.used"), value: totals.used, op: "−" },
  ];

  return (
    <div className="mx-auto max-w-2xl py-10">
      <Reveal as="section">
        <Link href="/profile" className="text-sm text-foreground/60 hover:text-foreground">
          ← {t("profile.title")}
        </Link>
        <div className="mt-2 flex items-center justify-between gap-4">
          <h1 className="text-3xl font-bold">{t("credits.title")}</h1>
          <Link href="/pricing" className="btn-primary btn-compact">
            {t("profile.buy")}
          </Link>
        </div>

        {/* Remaining = purchased + bonuses − used, like the ledger itself. */}
        <div className="glass-chip mt-6 grid grid-cols-2 gap-x-4 gap-y-5 rounded-3xl p-5 sm:flex sm:items-center sm:justify-between">
          <div className="col-span-2 sm:col-span-1">
            <p className="text-[13px] text-foreground/60">{t("credits.remaining")}</p>
            <p className="text-3xl font-bold tabular-nums">{num(Number(user.credits))}</p>
          </div>
          {parts.map((p) => (
            <div key={p.label} className="flex items-center gap-3 sm:gap-4">
              <span aria-hidden="true" className="hidden text-xl text-foreground/40 sm:inline">
                {p.op}
              </span>
              <div>
                <p className="text-[13px] text-foreground/60">{p.label}</p>
                <p className="text-xl font-semibold tabular-nums">{num(p.value)}</p>
              </div>
            </div>
          ))}
        </div>

        <nav aria-label={t("credits.title")} className="no-scrollbar mt-8 flex gap-1 overflow-x-auto border-b border-foreground/10">
          {HISTORY_TABS.map((id) => (
            <Link
              key={id}
              href={href(id)}
              aria-current={tab === id ? "page" : undefined}
              className={`-mb-px whitespace-nowrap border-b-2 px-3 pb-3 text-[15px] ${
                tab === id ? "border-foreground font-semibold text-foreground" : "border-transparent text-foreground/60 hover:text-foreground"
              }`}
            >
              {t(`credits.tab.${id}`)}
            </Link>
          ))}
        </nav>

        {items.length === 0 ? (
          <p className="py-16 text-center text-foreground/60">{t("credits.empty")}</p>
        ) : (
          <ul className="mt-4 divide-y divide-foreground/10 rounded-2xl border border-foreground/15">
            {items.map((row) => {
              const { title, detail } = describe(row, t, locale);
              return (
                <li key={row.id} className="flex items-start justify-between gap-4 p-4">
                  <div className="min-w-0">
                    <p className="font-medium">{title}</p>
                    {detail && <p className="truncate text-sm text-foreground/70">{detail}</p>}
                    <p className="mt-0.5 text-xs text-foreground/50">{when(row.createdAt, locale)}</p>
                  </div>
                  <span className={`shrink-0 font-semibold tabular-nums ${row.delta < 0 ? "text-orange-300" : "text-emerald-300"}`}>
                    {signed(row.delta)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {pages > 1 && (
          <div className="mt-4 flex justify-between text-sm">
            {page > 1 ? <Link href={href(tab, page - 1)}>← {t("credits.newer")}</Link> : <span />}
            {page < pages ? <Link href={href(tab, page + 1)}>{t("credits.older")} →</Link> : <span />}
          </div>
        )}
      </Reveal>
    </div>
  );
}
