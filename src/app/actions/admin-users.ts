"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { prisma } from "@/lib/db";
import { MAX_ADJUSTMENT } from "@/lib/user-stats";


/**
 * Adds credits to a user's balance by hand (a gift, a goodwill refund, a payment settled outside QPay), or removes them
 * with the "Remove" button (mode=remove) or a negative amount. Recorded in the credit ledger as an ADJUSTMENT, so the balance always matches its history.
 * A removal never takes the balance below zero.
 */
export async function adjustUserCreditsAction(form: FormData) {
  const admin = await requireAdmin();
  const userId = String(form.get("userId") ?? "");
  const typed = Number(String(form.get("amount") ?? "").trim());
  const amount = form.get("mode") === "remove" ? 0 - Math.abs(typed) : typed;
  const back = String(form.get("back") ?? "/admin/users");
  const to = (notice: string, extra = "") => {
    const url = new URL(back, "http://x");
    url.searchParams.set("notice", notice);
    if (extra) url.searchParams.set("detail", extra);
    return `${url.pathname}?${url.searchParams.toString()}`;
  };

  if (!userId || !Number.isInteger(amount) || amount === 0 || Math.abs(amount) > MAX_ADJUSTMENT) {
    redirect(to("invalid"));
  }

  const result = await prisma.$transaction(async (tx) => {
    const changed = await tx.user.updateMany({
      where: amount < 0 ? { id: userId, credits: { gte: -amount } } : { id: userId },
      data: { credits: { increment: amount } },
    });
    if (changed.count === 0) return null;
    await tx.creditLedger.create({ data: { userId, delta: amount, reason: "ADJUSTMENT" } });
    return tx.user.findUnique({ where: { id: userId }, select: { publicId: true, credits: true } });
  });

  if (!result) redirect(to(amount < 0 ? "not_enough" : "missing"));
  console.log(`[admin] ${admin.email ?? admin.id} adjusted ${result.publicId} by ${amount} credits (now ${result.credits})`);
  revalidatePath("/admin/users");
  redirect(to(amount > 0 ? "added" : "removed", `${result.publicId}: ${amount > 0 ? "+" : ""}${amount} → ${Number(result.credits)}`));
}
