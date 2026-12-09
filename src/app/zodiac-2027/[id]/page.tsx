import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ZodiacResult } from "@/components/zodiac/ZodiacResult";
import { getActor } from "@/lib/actor";
import { prisma } from "@/lib/db";
import { canAccess, claimIfGuest } from "@/lib/generations";
import { ZODIAC_TEMPLATE_ID, ZODIAC_YEAR } from "@/lib/zodiac";
import { parseZodiacDetails } from "@/lib/zodiac-reading";
import { montserrat } from "../fonts";

export const dynamic = "force-dynamic";

// A private page: never indexed, and its title gives nothing away.
export const metadata: Metadata = { title: `Миний ${ZODIAC_YEAR} оны төсөөлөл`, robots: { index: false, follow: false } };

/** One person's 2027 Zodiac poster and full reading, opened from the form or from History. Owner only. */
export default async function ZodiacResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor();
  let gen = await prisma.generation.findUnique({ where: { id } });
  if (!gen || gen.deletedAt || gen.templateId !== ZODIAC_TEMPLATE_ID || !canAccess(gen, actor)) notFound();
  gen = await claimIfGuest(gen, actor);
  const details = parseZodiacDetails(gen.details);
  if (!details) notFound();

  return (
    <div className={`${montserrat.variable} pt-[clamp(28px,6vw,56px)]`}>
      <header className="mx-auto mb-8 max-w-[1100px]">
        <p className="text-[13px] font-semibold uppercase tracking-[0.28em] text-amber-200/90">Зурхайн төсөөлөл</p>
        <h1 className="mt-2 font-[family-name:var(--font-montserrat)] text-[clamp(36px,6vw,64px)] font-black leading-[0.95] tracking-[-0.04em]">
          <span className="text-gold">{ZODIAC_YEAR}</span> <span className="text-white">Таны одны жил</span>
        </h1>
      </header>
      <ZodiacResult id={gen.id} initialStatus={gen.status} details={details} displayFont={montserrat.style.fontFamily} />
    </div>
  );
}
