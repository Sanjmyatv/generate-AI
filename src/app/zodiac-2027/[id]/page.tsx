import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ZodiacResult } from "@/components/zodiac/ZodiacResult";
import { getActor } from "@/lib/actor";
import { prisma } from "@/lib/db";
import { canAccess, claimIfGuest } from "@/lib/generations";
import { ZODIAC_PAGE, ZODIAC_TEMPLATE_ID, ZODIAC_YEAR } from "@/lib/zodiac";
import { parseZodiacDetails } from "@/lib/zodiac-reading";
import { montserrat, zodiacSymbols } from "../fonts";

export const dynamic = "force-dynamic";

// A private page: never indexed, and its title gives nothing away.
export const metadata: Metadata = { title: `Миний ${ZODIAC_YEAR} оны төсөөлөл`, robots: { index: false, follow: false } };

/** One person's 2027 Zodiac poster and full reading, opened from the form or from History. Owner only. */
export default async function ZodiacResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor();
  let gen = await prisma.generation.findUnique({ where: { id } });
  const why = !gen
    ? "missing"
    : gen.deletedAt
      ? "deleted"
      : gen.templateId !== ZODIAC_TEMPLATE_ID
        ? "not zodiac"
        : !canAccess(gen, actor)
          ? `not the owner (${actor.userId ? "signed in" : actor.guestId ? "guest" : "no session"})`
          : null;
  if (why || !gen) {
    console.log(`[zodiac] result page ${id} not shown: ${why}`);
    notFound();
  }
  gen = await claimIfGuest(gen, actor);
  const details = parseZodiacDetails(gen.details);

  // A poster made before readings were saved: show the picture and say why the reading is missing, not a 404.
  if (!details) {
    return (
      <div className="mx-auto max-w-lg space-y-5 py-10 text-center">
        <h1 className="text-2xl font-bold">
          <span className="text-gold">{ZODIAC_YEAR}</span> Зурхайн төсөөлөл
        </h1>
        {gen.status === "COMPLETED" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/generations/${gen.id}/video`} alt="" className="mx-auto w-full max-w-sm rounded-3xl border border-amber-200/25" />
        )}
        <p className="text-[15px] text-foreground/75">
          Энэ постер шинэчлэлтээс өмнө бүтээгдсэн тул дэлгэрэнгүй тайлбар нь хадгалагдаагүй байна. Шинээр бүтээсэн постерын тайлбар Түүх хэсэгт хадгалагдана.
        </p>
        <Link href={ZODIAC_PAGE} className="btn-gold">
          Шинэ төсөөлөл бүтээх
        </Link>
      </div>
    );
  }

  return (
    <div className={`${montserrat.variable} ${zodiacSymbols.variable} pt-[clamp(28px,6vw,56px)]`}>
      <header className="mx-auto mb-8 max-w-[1100px]">
        <p className="text-[13px] font-semibold uppercase tracking-[0.28em] text-amber-200/90">Зурхайн төсөөлөл</p>
        <h1 className="mt-2 font-[family-name:var(--font-montserrat)] text-[clamp(36px,6vw,64px)] font-black leading-[0.95] tracking-[-0.04em]">
          <span className="text-gold">{ZODIAC_YEAR}</span> <span className="text-foreground">Таны одны жил</span>
        </h1>
      </header>
      <ZodiacResult id={gen.id} initialStatus={gen.status} details={details} displayFont={montserrat.style.fontFamily} symbolFont={zodiacSymbols.style.fontFamily} signedIn={Boolean(actor.userId)} />
    </div>
  );
}
