import { prisma } from "@/lib/db";

/** The most an admin can add or remove in one go: a typo (10000 for 100) cannot hand out a fortune. */
export const MAX_ADJUSTMENT = 10_000;

/** Headline user numbers for the admin panel. Test accounts are left out. */
export async function getUserStats() {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const real = { isTest: false };
  const [total, newThisWeek, paying] = await Promise.all([
    prisma.user.count({ where: real }),
    prisma.user.count({ where: { ...real, createdAt: { gte: weekAgo } } }),
    prisma.user.count({ where: { ...real, payments: { some: { status: "SUCCEEDED" } } } }),
  ]);
  return { total, newThisWeek, paying };
}
