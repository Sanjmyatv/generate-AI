import type { Metadata } from "next";
import Link from "next/link";
import { Prisma } from "@/generated/prisma/client";
import { ZodiacFlow } from "@/components/zodiac/ZodiacFlow";
import { getActor } from "@/lib/actor";
import { prisma } from "@/lib/db";
import { ZODIAC_PAGE, ZODIAC_TEMPLATE_ID, ZODIAC_YEAR, signById } from "@/lib/zodiac";
import { parseZodiacDetails } from "@/lib/zodiac-reading";
import { montserrat, zodiacSymbols } from "./fonts";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `${ZODIAC_YEAR} Зурхайн төсөөлөл — үнэгүй`,
  description: `Сэлфи, төрсөн өдрөөрөө ${ZODIAC_YEAR} оны хувийн зурхайн тайлбар, кино мэт постероо бүтээ.`,
};

/**
 * This visitor's earlier zodiac posters: their account's, or (without an account) the ones made in this browser,
 * which the guest cookie keeps for a year. So a guest can always come back to their poster from this page.
 */
async function recentPosters() {
  const actor = await getActor();
  const owners = [
    ...(actor.userId ? [{ userId: actor.userId }] : []),
    ...(actor.guestId ? [{ guestId: actor.guestId, userId: null }] : []),
  ];
  if (owners.length === 0) return { posters: [], signedIn: false };
  const rows = await prisma.generation.findMany({
    where: { templateId: ZODIAC_TEMPLATE_ID, status: { not: "FAILED" }, deletedAt: null, details: { not: Prisma.DbNull }, OR: owners },
    orderBy: { createdAt: "desc" },
    take: 6,
    select: { id: true, status: true, details: true },
  });
  const posters = rows.flatMap((r) => {
    const d = parseZodiacDetails(r.details);
    const sign = d ? signById(d.signId) : undefined;
    return d && sign ? [{ id: r.id, done: r.status === "COMPLETED", title: d.reading.title, sign }] : [];
  });
  return { posters, signedIn: Boolean(actor.userId) };
}

/** The 2027 Zodiac Vision: free for the first poster, no account needed. */
export default async function ZodiacPage() {
  const { posters, signedIn } = await recentPosters();
  return (
    <div className={`${montserrat.variable} ${zodiacSymbols.variable} pt-[clamp(28px,6vw,64px)]`}>
      <header className="mx-auto mb-8 max-w-[1100px]">
        <p className="text-[13px] font-semibold uppercase tracking-[0.28em] text-amber-200/90">Зурхайн төсөөлөл</p>
        <h1 className="mt-3 font-[family-name:var(--font-montserrat)] text-[clamp(48px,9vw,112px)] font-black leading-[0.92] tracking-[-0.04em]">
          <span className="text-gold">{ZODIAC_YEAR}</span>
          <span className="block text-[0.42em] tracking-[-0.02em] text-foreground">Таны одны жил</span>
        </h1>
        <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-foreground/75">
          Сэлфи, төрсөн өдөр, зорилгоо оруулаад өөрийн ордод тохирсон хувийн тайлбар, кино мэт постероо аваарай. Эхнийх нь үнэгүй.
        </p>
      </header>

      {posters.length > 0 && (
        <section className="mx-auto mb-8 max-w-[1100px]">
          <h2 className="mb-3 text-[15px] font-bold">Таны өмнөх төсөөлөл</h2>
          <ul className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
            {posters.map((p) => (
              <li key={p.id} className="flex-none">
                <Link
                  href={`${ZODIAC_PAGE}/${p.id}`}
                  className="flex w-[180px] flex-col gap-2 rounded-2xl border border-amber-200/25 bg-ink/5 p-2 hover:border-amber-200/60"
                >
                  <span className="relative block aspect-[9/16] overflow-hidden rounded-xl bg-amber-200/10">
                    {p.done && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/api/generations/${p.id}/video`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
                    )}
                    <span data-theme="dark" className="zodiac-glyph absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[13px] text-amber-200">
                      {p.sign.symbol}
                      {"︎"}
                    </span>
                  </span>
                  <span className="line-clamp-1 px-1 text-[13px] font-semibold">{p.title}</span>
                  <span className="btn-gold btn-compact w-full whitespace-nowrap" style={{ paddingInline: 8, fontSize: 13 }}>{p.done ? "Дэлгэрэнгүй харах" : "Явцыг харах"}</span>
                </Link>
              </li>
            ))}
          </ul>
          {!signedIn && (
            <p className="mt-2 text-[12px] text-foreground/60">
              Эдгээр нь зөвхөн энэ хөтөч дээр хадгалагдаж байна. Нэвтэрвэл таны Түүх хэсэгт хадгалагдаж, өөр төхөөрөмжөөс ч харах боломжтой.
            </p>
          )}
        </section>
      )}

      <ZodiacFlow />
    </div>
  );
}
