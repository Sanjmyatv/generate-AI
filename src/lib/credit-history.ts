import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

export const HISTORY_TABS = ["all", "used", "purchase", "obtained"] as const;
export type HistoryTab = (typeof HISTORY_TABS)[number];

/** Which ledger reasons each tab shows. A refund sits with the generation it gives back. */
const TAB_REASONS: Record<HistoryTab, Prisma.CreditLedgerWhereInput["reason"]> = {
  all: undefined,
  used: { in: ["GENERATION", "REFUND"] },
  purchase: "PURCHASE",
  obtained: { in: ["BONUS", "ADJUSTMENT"] },
};

export const HISTORY_PAGE_SIZE = 30;

export interface HistoryRow {
  id: string;
  reason: "PURCHASE" | "BONUS" | "GENERATION" | "REFUND" | "ADJUSTMENT";
  delta: number;
  createdAt: Date;
  /** Generation and refund rows: the template used. */
  template: { name: string; nameMn: string | null } | null;
  /** Purchase rows: the pack and what was paid. */
  pack: { name: string; nameMn: string | null; amountMnt: number } | null;
}

/**
 * A user's credit history, read from the ledger (the source of truth for the balance). The totals add up to the
 * balance: purchased + obtained − used, where "used" is generations net of the refunds for failed ones.
 */
export async function getCreditHistory(userId: string, tab: HistoryTab, page: number) {
  const where: Prisma.CreditLedgerWhereInput = { userId, reason: TAB_REASONS[tab] };
  const [sums, total, rows] = await Promise.all([
    prisma.creditLedger.groupBy({ by: ["reason"], where: { userId }, _sum: { delta: true } }),
    prisma.creditLedger.count({ where }),
    prisma.creditLedger.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * HISTORY_PAGE_SIZE,
      take: HISTORY_PAGE_SIZE,
      select: { id: true, reason: true, delta: true, createdAt: true, generationId: true, paymentId: true },
    }),
  ]);

  const sum = (...reasons: string[]) =>
    sums.filter((s) => reasons.includes(s.reason)).reduce((n, s) => n + Number(s._sum.delta ?? 0), 0);
  const totals = {
    purchased: sum("PURCHASE"),
    obtained: sum("BONUS", "ADJUSTMENT"),
    used: 0 - sum("GENERATION", "REFUND"),
  };

  const generationIds = rows.flatMap((r) => r.generationId ?? []);
  const paymentIds = rows.flatMap((r) => r.paymentId ?? []);
  const [generations, payments] = await Promise.all([
    generationIds.length
      ? prisma.generation.findMany({
          where: { id: { in: generationIds } },
          select: { id: true, template: { select: { name: true, nameMn: true } } },
        })
      : [],
    paymentIds.length
      ? prisma.payment.findMany({
          where: { id: { in: paymentIds } },
          select: { id: true, amountMnt: true, package: { select: { name: true, nameMn: true } } },
        })
      : [],
  ]);
  const templateOf = new Map(generations.map((g) => [g.id, g.template]));
  const packOf = new Map(payments.map((p) => [p.id, { ...p.package, amountMnt: p.amountMnt }]));

  const items: HistoryRow[] = rows.map((r) => ({
    id: r.id,
    reason: r.reason,
    delta: Number(r.delta),
    createdAt: r.createdAt,
    template: (r.generationId && templateOf.get(r.generationId)) || null,
    pack: (r.paymentId && packOf.get(r.paymentId)) || null,
  }));

  return { totals, items, total, pages: Math.max(1, Math.ceil(total / HISTORY_PAGE_SIZE)) };
}
