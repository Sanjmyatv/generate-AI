import { NavIcon } from "@/components/NavIcon";
import { getT } from "@/lib/i18n/server";

const STEPS = [
  { icon: "pick", title: "how.step1.title", text: "how.step1.text" },
  { icon: "upload", title: "how.step2.title", text: "how.step2.text" },
  { icon: "wand", title: "how.step3.title", text: "how.step3.text" },
] as const;

/** How it works, in three steps with floating icons. */
export async function HowItWorks() {
  const { t } = await getT();
  return (
    <section id="how" className="mt-8 scroll-mt-20 lg:mt-11">
      <h2 className="text-[20px] font-semibold tracking-[-0.01em] lg:text-[22px]">{t("how.title")}</h2>
      <ol className="mt-3 grid gap-3 md:mt-5 md:grid-cols-3 md:gap-8">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flex items-center gap-3.5 md:max-xl:flex-col md:max-xl:items-start md:max-xl:gap-2">
            <span className="float-orb flex-none" style={{ animationDelay: `${i * -1.7}s` }}>
              <NavIcon name={step.icon} glow className="!size-[42px] [stroke-width:1.35]" />
            </span>
            <span>
              <span className="block font-semibold">{t(step.title)}</span>
              <span className="mt-0.5 block max-w-[32ch] text-[14px] leading-snug text-muted">{t(step.text)}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
