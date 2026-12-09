import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import { ZodiacFlow } from "@/components/zodiac/ZodiacFlow";
import { ZODIAC_YEAR } from "@/lib/zodiac";

// The poster's display face: bold geometric, with Cyrillic for Mongolian titles.
const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin", "cyrillic"],
  weight: ["600", "700", "800", "900"],
});

export const metadata: Metadata = {
  title: `${ZODIAC_YEAR} Зурхайн төсөөлөл — үнэгүй`,
  description: `Сэлфи, төрсөн өдрөөрөө ${ZODIAC_YEAR} оны хувийн зурхайн тайлбар, кино мэт постероо бүтээ.`,
};

/** The 2027 Zodiac Vision: free for the first poster, no account needed. */
export default function ZodiacPage() {
  return (
    <div className={`${montserrat.variable} pt-[clamp(28px,6vw,64px)]`}>
      <header className="mx-auto mb-8 max-w-[1100px]">
        <p className="text-[13px] font-semibold uppercase tracking-[0.28em] text-amber-200/90">Зурхайн төсөөлөл</p>
        <h1 className="mt-3 font-[family-name:var(--font-montserrat)] text-[clamp(48px,9vw,112px)] font-black leading-[0.92] tracking-[-0.04em]">
          <span className="text-gold">{ZODIAC_YEAR}</span>
          <span className="block text-[0.42em] tracking-[-0.02em] text-white">Таны одны жил</span>
        </h1>
        <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-foreground/75">
          Сэлфи, төрсөн өдөр, зорилгоо оруулаад өөрийн ордод тохирсон хувийн тайлбар, кино мэт постероо аваарай. Эхнийх нь үнэгүй.
        </p>
      </header>
      <ZodiacFlow displayFont={montserrat.style.fontFamily} />
    </div>
  );
}
