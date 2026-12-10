import { prisma } from "@/lib/db";
import { ZODIAC_TEMPLATE_ID } from "@/lib/zodiac";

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

/**
 * How the 2027 Zodiac Vision is used. "People" are distinct accounts plus distinct guest browsers that made a poster
 * that did not fail; admin and test accounts (your own testing) are left out.
 */
export async function getZodiacStats() {
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const rows = await prisma.generation.findMany({
    where: { templateId: ZODIAC_TEMPLATE_ID, OR: [{ userId: null }, { user: { isAdmin: false, isTest: false } }] },
    select: { userId: true, guestId: true, status: true, creditCost: true, createdAt: true },
  });
  const ok = rows.filter((r) => r.status !== "FAILED");
  const owner = (r: (typeof rows)[number]) => (r.userId ? `u:${r.userId}` : `g:${r.guestId}`);
  const people = new Set(ok.map(owner));
  return {
    people: people.size,
    signedIn: [...people].filter((p) => p.startsWith("u:")).length,
    guests: [...people].filter((p) => p.startsWith("g:")).length,
    posters: ok.filter((r) => r.status === "COMPLETED").length,
    free: ok.filter((r) => r.creditCost.eq(0)).length,
    paid: ok.filter((r) => r.creditCost.gt(0)).length,
    failed: rows.length - ok.length,
    lastWeek: ok.filter((r) => r.createdAt.getTime() >= weekAgo).length,
  };
}
