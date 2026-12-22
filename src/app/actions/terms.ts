"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { TERMS_VERSION } from "@/lib/terms";

/**
 * Records that the signed-in user agreed to the terms. `version` is the one they were shown: if the terms changed while
 * the page was open, nothing is saved and the page asks again with the new ones.
 */
export async function acceptTermsAction(version: string) {
  const session = await auth();
  const id = session?.user?.id;
  if (id && version === TERMS_VERSION) {
    await prisma.user.updateMany({
      // Agreeing twice keeps the first time.
      where: { id, OR: [{ termsVersion: null }, { termsVersion: { not: TERMS_VERSION } }] },
      data: { termsVersion: TERMS_VERSION, termsAcceptedAt: new Date() },
    });
  }
  revalidatePath("/", "layout");
}
