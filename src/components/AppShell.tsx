"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CharacterSheetGuide } from "@/components/CharacterSheetGuide";
import { CreditIcon } from "@/components/CreditIcon";
import { useT } from "@/components/I18nProvider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { LoginModal } from "@/components/LoginModal";
import { Logo } from "@/components/Logo";
import { MagicIcon } from "@/components/MagicIcon";
import { NavIcon, NavIconGradient, type NavIconName } from "@/components/NavIcon";
import { QPayModal } from "@/components/QPayModal";
import { ThemeToggle } from "@/components/ThemeToggle";
import { formatCredits } from "@/config/pricing";
import { setCarriedPhoto } from "@/lib/carried-photo";
import { useCreditsOnFocus, useLiveCredits } from "@/lib/credits-client";
import type { MessageKey } from "@/lib/i18n/translate";
import type { CreditPackage } from "@/types";

export interface ShellUser {
  name: string | null;
  email: string | null;
  credits: number;
}

type Place = "home" | "create" | "video" | "image" | "history" | "pricing" | "profile";

const PLACES: Record<Place, { href: string; label: MessageKey; icon: NavIconName }> = {
  home: { href: "/", label: "nav.explore", icon: "home" },
  create: { href: "/create", label: "nav.create", icon: "wand" },
  video: { href: "/templates?type=video", label: "nav.videos", icon: "video" },
  image: { href: "/templates?type=image", label: "nav.images", icon: "image" },
  history: { href: "/history", label: "nav.history", icon: "clock" },
  pricing: { href: "/pricing", label: "nav.pricing", icon: "card" },
  profile: { href: "/profile", label: "nav.profileShort", icon: "user" },
};
const SIDE: Place[] = ["home", "create", "video", "image", "history", "pricing"];
const DOCK: Place[] = ["home", "image", "create", "history", "profile"];

/** Which menu item the current page belongs to; null for pages outside the menu (a template, the terms). */
function placeOf(pathname: string, type: string | null): Place | null {
  if (pathname === "/") return "home";
  if (pathname === "/templates") return type === "image" ? "image" : "video";
  for (const place of ["create", "history", "pricing", "profile"] as const) {
    if (pathname === `/${place}` || pathname.startsWith(`/${place}/`)) return place;
  }
  return null;
}

function initialsOf(user: ShellUser) {
  const source = (user.name || user.email || "?").trim();
  const words = source.split(/[\s@._-]+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : source.slice(0, 2);
  return letters.toUpperCase();
}

/**
 * The frame around every page, like an app: on a computer a menu on the left (icons only on small laptops), on phones
 * and tablets a slim top bar and a tab bar at the bottom. `top` sits above the page (the New Year bar).
 */
export function AppShell({ user, top, children }: { user: ShellUser | null; top?: ReactNode; children: ReactNode }) {
  const t = useT();
  const router = useRouter();
  const here = placeOf(usePathname() ?? "/", useSearchParams().get("type"));
  // Live: changes as soon as a generation is charged or refunded, or credits are bought, without a reload.
  const credits = useLiveCredits(user ? user.credits : null);
  useCreditsOnFocus(Boolean(user));
  const [authRedirect, setAuthRedirect] = useState<string | null>(null);
  const [packages, setPackages] = useState<CreditPackage[] | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  // Signing out also forgets the photo carried from the Create page.
  const signedIn = Boolean(user);
  const wasSignedIn = useRef(signedIn);
  useEffect(() => {
    if (wasSignedIn.current && !signedIn) setCarriedPhoto(null);
    wasSignedIn.current = signedIn;
  }, [signedIn]);

  // After signing in, come back to the page the visitor was on.
  const openLogin = () => setAuthRedirect(window.location.pathname + window.location.search);

  async function openTopUp() {
    try {
      const res = await fetch("/api/packages", { cache: "no-store" });
      const data = (await res.json()) as { packages: CreditPackage[] };
      setPackages(data.packages);
    } catch {
      router.push("/pricing"); // the pricing page is the fallback if the packs can't load
    }
  }

  const amount = formatCredits(credits ?? user?.credits ?? 0);
  const balance = t("nav.creditsLine", { amount });

  return (
    <div className="flex min-h-dvh">
      <NavIconGradient />

      <aside className="side-menu sticky top-0 z-30 hidden h-dvh w-[var(--side-w)] flex-none flex-col overflow-y-auto px-3 pb-4 pt-5 lg:flex">
        <Link href="/" aria-label={t("nav.homeLabel")} className="mb-6 flex flex-none items-center px-2 max-xl:justify-center max-xl:px-0">
          <Logo className="max-xl:hidden" />
          <Logo emblem className="xl:hidden" />
        </Link>

        <nav aria-label={t("nav.mainLabel")} className="grid gap-1">
          {SIDE.map((place) => {
            const { href, label, icon } = PLACES[place];
            return (
              <Link key={place} href={href} title={t(label)} aria-current={here === place ? "page" : undefined} className="side-item">
                <NavIcon name={icon} />
                <span className="max-xl:sr-only">{t(label)}</span>
              </Link>
            );
          })}
          <button type="button" title={t("nav.bestResults")} onClick={() => setGuideOpen(true)} className="side-item">
            <NavIcon name="star" />
            <span className="max-xl:sr-only">{t("nav.bestResults")}</span>
          </button>
        </nav>

        <div className="mt-auto grid grid-cols-[minmax(0,1fr)] gap-3 pt-6">
          {user ? (
            <>
              <div className="rounded-[20px] border border-line bg-card/70 p-3.5 max-xl:hidden">
                <p className="flex items-center gap-2.5">
                  <CreditIcon className="size-[30px]" glow />
                  <span className="text-[22px] font-semibold leading-none tabular-nums">{amount}</span>
                  <span className="text-[13px] text-muted">{t("nav.creditsWord")}</span>
                </p>
                <button type="button" onClick={() => void openTopUp()} className="btn-primary btn-compact mt-3 w-full">
                  <MagicIcon /> {t("nav.topUp")}
                </button>
              </div>
              <button
                type="button"
                title={`${balance} · ${t("nav.topUp")}`}
                aria-label={`${balance} · ${t("nav.topUp")}`}
                onClick={() => void openTopUp()}
                className="grid justify-items-center gap-1.5 rounded-2xl py-2 text-[12px] font-semibold tabular-nums transition hover:bg-brand-light/8 xl:hidden"
              >
                <CreditIcon className="size-[30px]" glow />
                {amount}
              </button>
              <Link href="/profile" title={t("nav.profileShort")} aria-current={here === "profile" ? "page" : undefined} className="side-item !px-2">
                <span className="grid size-8 flex-none place-items-center rounded-full bg-[linear-gradient(145deg,var(--brand-light),var(--brand))] text-[12px] font-semibold text-white">
                  {initialsOf(user)}
                </span>
                <span className="min-w-0 truncate max-xl:sr-only">{user.name || user.email || t("nav.profileShort")}</span>
              </Link>
            </>
          ) : (
            <button type="button" onClick={openLogin} aria-label={t("nav.logIn")} className="btn-primary btn-compact w-full max-xl:!px-0">
              <NavIcon name="user" className="xl:hidden" />
              <span className="max-xl:hidden">{t("nav.logIn")}</span>
            </button>
          )}
          <div className="flex items-center justify-center gap-2">
            <ThemeToggle />
            <span className="max-xl:hidden">
              <LanguageSwitcher />
            </span>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-[var(--dock-h)]">
        {top}
        <header className="phone-bar sticky top-0 z-40 lg:hidden [padding-top:env(safe-area-inset-top)]">
          <div className="flex h-[60px] items-center justify-between gap-3 px-3 sm:px-4 md:px-6">
            <Link href="/" aria-label={t("nav.homeLabel")} className="flex min-h-11 flex-none items-center">
              <Logo />
            </Link>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={t("nav.bestResults")}
                title={t("nav.bestResults")}
                onClick={() => setGuideOpen(true)}
                className="grid size-11 place-items-center rounded-full border border-line bg-card/70 text-brand-light"
              >
                <NavIcon name="star" />
              </button>
              {user ? (
                <button
                  type="button"
                  aria-label={`${balance} · ${t("nav.topUp")}`}
                  onClick={() => void openTopUp()}
                  className="flex h-11 items-center gap-2 rounded-full border border-line bg-card/70 pl-2.5 pr-4 font-semibold tabular-nums"
                >
                  <CreditIcon className="size-6" />
                  {amount}
                </button>
              ) : (
                <button type="button" onClick={openLogin} className="btn-primary !px-5 !py-2.5 !text-[14px]">
                  {t("nav.logIn")}
                </button>
              )}
            </div>
          </div>
        </header>
        {children}
      </div>

      <nav aria-label={t("nav.mobileLabel")} className="dock fixed inset-x-0 bottom-0 z-40 lg:hidden">
        <div className="mx-auto grid h-16 max-w-xl grid-cols-5 px-1">
          {DOCK.map((place) => {
            const { href, label, icon } = PLACES[place];
            return (
              <Link key={place} href={href} aria-current={here === place ? "page" : undefined} className="dock-item">
                {place === "create" ? (
                  <span className="dock-make">
                    <MagicIcon />
                  </span>
                ) : (
                  <NavIcon name={icon} className="!size-[23px]" />
                )}
                {t(label)}
              </Link>
            );
          })}
        </div>
      </nav>

      {guideOpen && <CharacterSheetGuide onClose={() => setGuideOpen(false)} />}
      {authRedirect !== null && <LoginModal redirectTo={authRedirect} onClose={() => setAuthRedirect(null)} />}
      {packages && <QPayModal packages={packages} balance={credits ?? undefined} onClose={() => setPackages(null)} />}
    </div>
  );
}
