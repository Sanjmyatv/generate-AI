import type { Metadata, Viewport } from "next";
import type { CSSProperties } from "react";
import { cookies } from "next/headers";
import { Geist_Mono, Google_Sans } from "next/font/google";
import { auth, emailLoginEnabled, enabledProviders } from "@/auth";
import { AppShell } from "@/components/AppShell";
import { AuthConfigProvider } from "@/components/AuthConfig";
import { Footer } from "@/components/Footer";
import { I18nProvider } from "@/components/I18nProvider";
import { NewYearBar } from "@/components/NewYearBar";
import { SiteMotion } from "@/components/SiteMotion";
import { TermsGate } from "@/components/TermsGate";
import { VisitTracker } from "@/components/VisitTracker";
import { MESSAGES } from "@/lib/i18n/messages";
import { getT } from "@/lib/i18n/server";
import { TERMS_VERSION } from "@/lib/terms";
import { THEME_COLOR, THEME_COOKIE, themeOf } from "@/lib/theme";
import { getUserById } from "@/lib/users";
import "./globals.css";

// Google Sans (open licence) in the two weights the site uses: Regular and SemiBold. Mongolian needs both Cyrillic sets:
// Ө and Ү are in the extended one.
const siteFont = Google_Sans({
  variable: "--font-site",
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  weight: ["400", "600"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const savedTheme = async () => themeOf((await cookies()).get(THEME_COOKIE)?.value);

/** The New Year bar shows from 1 December to 20 January, Mongolian time. */
function holidaySeason(now = new Date()) {
  const mn = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const month = mn.getUTCMonth() + 1;
  const day = mn.getUTCDate();
  return month === 12 || (month === 1 && day <= 20);
}

/** The public address, so link previews (Facebook, Messenger, X…) get absolute URLs for the share image. */
function siteUrl() {
  const fromEnv = process.env.APP_URL;
  try {
    if (fromEnv?.startsWith("http")) return new URL(fromEnv);
  } catch {
    /* fall through */
  }
  return new URL("https://www.zyro.one");
}

/**
 * Phones get the page at its natural size and cannot zoom out below it (it behaves like an app); zooming in is still
 * allowed, for people who need larger text.
 */
export async function generateViewport(): Promise<Viewport> {
  return {
    width: "device-width",
    initialScale: 1,
    minimumScale: 1,
    viewportFit: "cover",
    themeColor: THEME_COLOR[await savedTheme()],
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getT();
  const title = t("meta.title");
  const description = t("meta.description");
  // The share image and the tab icon come from app/opengraph-image.png, twitter-image.png, icon.png and apple-icon.png.
  return {
    metadataBase: siteUrl(),
    title,
    description,
    openGraph: { type: "website", siteName: "zyro.ai", title, description, locale: locale === "mn" ? "mn_MN" : "en_US" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [session, { locale }, theme] = await Promise.all([auth(), getT(), savedTheme()]);
  const user = session?.user?.id ? await getUserById(session.user.id) : null;

  return (
    <html
      lang={locale}
      data-theme={theme}
      className={`${siteFont.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="relative min-h-full">
        {/* Soft blue lights behind the page that drift and move with scroll (data-speed, see SiteMotion). */}
        <div aria-hidden="true" className="sky pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div data-speed="-0.15" className="absolute left-[-320px] top-[-360px] size-[1000px] opacity-[0.34] max-md:size-[640px]">
            <div className="sky-blob" data-drift="" />
          </div>
          <div data-speed="-0.3" className="absolute right-[-300px] top-[40px] size-[900px] opacity-60 max-md:size-[560px]">
            <div className="sky-blob" data-drift="reverse" style={{ "--c": "var(--sky-deep)" } as CSSProperties} />
          </div>
          <div data-speed="-0.2" className="absolute left-[calc(25%-120px)] top-[1380px] size-[840px] opacity-20">
            <div className="sky-blob" />
          </div>
          <div data-speed="-0.12" className="absolute right-[calc(5%-120px)] top-[2380px] size-[860px] opacity-[0.13]">
            <div className="sky-blob" style={{ "--c": "var(--brand-light)" } as CSSProperties} />
          </div>
        </div>
        <SiteMotion />
        <VisitTracker />
        <I18nProvider locale={locale} messages={MESSAGES[locale]}>
          <AuthConfigProvider value={{ providers: enabledProviders, emailLogin: emailLoginEnabled }}>
            <AppShell
              user={user ? { name: user.name, email: user.email, credits: Number(user.credits) } : null}
              top={holidaySeason() && <NewYearBar zodiacLink={process.env.ZODIAC_BANNER === "1" ? "/zodiac-2027" : null} />}
            >
              <main className="mx-auto w-full max-w-[1760px] flex-1 px-3 sm:px-4 md:px-6 lg:px-8">{children}</main>
              <Footer />
            </AppShell>
            {user && user.termsVersion !== TERMS_VERSION && <TermsGate version={TERMS_VERSION} />}
          </AuthConfigProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
