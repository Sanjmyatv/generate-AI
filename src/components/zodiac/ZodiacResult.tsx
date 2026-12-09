"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { GenerationProgress } from "@/components/GenerationProgress";
import { LoginModal } from "@/components/LoginModal";
import { refreshCredits } from "@/lib/credits-client";
import { ZODIAC_PAGE, ZODIAC_YEAR, ageIn2027, parseBirthdate, signById, type GoalId } from "@/lib/zodiac";
import type { SectionKey, ZodiacDetails } from "@/lib/zodiac-reading";
import { DEFAULT_POSTER_OPTIONS, drawPoster, posterFile, type PosterOptions } from "./poster";

const POLL_MS = 3000;

const SECTIONS: { key: SectionKey; title: string; goals: GoalId[] }[] = [
  { key: "career", title: "Карьер, амжилт", goals: ["career"] },
  { key: "finance", title: "Санхүүгийн боломж, тогтвортой байдал", goals: ["finance"] },
  { key: "love", title: "Хайр дурлал, харилцаа", goals: ["love"] },
  { key: "health", title: "Эрүүл мэнд, сайн сайхан байдал", goals: ["health", "happiness"] },
  { key: "travel", title: "Аялал, шинэ туршлага", goals: ["travel"] },
  { key: "strengths", title: `${ZODIAC_YEAR} оны таны давуу тал`, goals: ["growth"] },
  { key: "attention", title: "Анхаарах зүйлс", goals: [] },
];

const POSTER_TOGGLES: { key: keyof PosterOptions; label: string }[] = [
  { key: "showSign", label: "Ордын нэр, тэмдэг" },
  { key: "showReading", label: "Товч тайлбар" },
  { key: "showGoals", label: "Сонгосон зорилго" },
  { key: "showName", label: "Миний нэр" },
  { key: "showAge", label: "Нас" },
  { key: "showBirthdate", label: "Төрсөн огноо" },
];

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

function Switch({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-2 text-[14px]">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => onChange(!on)}
        className={`relative h-6 w-10 flex-none rounded-full border transition-colors ${
          on ? "border-amber-200/60 bg-[linear-gradient(135deg,#f7d27a,#b8801f)]" : "border-white/15 bg-white/10"
        }`}
      >
        <span className={`absolute top-1/2 size-[18px] -translate-y-1/2 rounded-full bg-white shadow transition-[left] ${on ? "left-[19px]" : "left-[2px]"}`} />
      </button>
    </label>
  );
}

/**
 * One zodiac poster's page (/zodiac-2027/<id>): progress while the portrait is made, then the poster with its privacy
 * switches, download and share, and the full reading. Everything comes from the saved generation, so it opens again
 * from History, after a refresh or on another device signed in to the same account.
 */
export function ZodiacResult({
  id,
  initialStatus,
  details,
  displayFont,
  symbolFont,
  signedIn,
}: {
  id: string;
  initialStatus: "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED";
  details: ZodiacDetails;
  displayFont: string;
  symbolFont: string;
  /** Guests are offered to sign in, which moves this poster into their History. */
  signedIn: boolean;
}) {
  const [showLogin, setShowLogin] = useState(false);
  const [status, setStatus] = useState(initialStatus);
  const [portrait, setPortrait] = useState<HTMLImageElement | null>(null);
  const [options, setOptions] = useState<PosterOptions>(DEFAULT_POSTER_OPTIONS);
  const [showOptions, setShowOptions] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [fonts, setFonts] = useState<{ display: string; body: string; symbols: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const sign = signById(details.signId);
  const birth = parseBirthdate(details.birthdate);
  const imageUrl = `/api/generations/${id}/video`;

  // Fonts for the poster: Montserrat (this page) and Geologica (the site's own), loaded before drawing.
  useEffect(() => {
    const body = getComputedStyle(document.documentElement).getPropertyValue("--font-geologica").trim() || "sans-serif";
    void Promise.all([
      document.fonts.load(`900 100px ${displayFont}`, "2027 ҮХРИЙН"),
      document.fonts.load(`800 50px ${displayFont}`, "ҮХРИЙН ОРД"),
      document.fonts.load(`400 36px ${body}`, "Таны 2027"),
      document.fonts.load(`600 36px ${body}`, "Таны 2027"),
      document.fonts.load(`700 36px ${body}`, "Таны 2027"),
      document.fonts.load(`400 58px ${symbolFont}`, "♈♉♊♋♌♍♎♏♐♑♒♓"),
    ]).finally(() => setFonts({ display: displayFont, body, symbols: symbolFont }));
  }, [displayFont, symbolFont]);

  // Until the portrait is ready, follow the job; then load the picture.
  useEffect(() => {
    if (status === "FAILED") return;
    let cancelled = false;
    if (status === "COMPLETED") {
      loadImage(imageUrl).then((img) => !cancelled && setPortrait(img), () => !cancelled && setStatus("FAILED"));
      return () => {
        cancelled = true;
      };
    }
    const tick = async () => {
      try {
        const res = await fetch(`/api/status/${id}`, { cache: "no-store" });
        if (cancelled || !res.ok) return;
        const data = (await res.json()) as { status: "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED"; elapsedSeconds?: number };
        if (typeof data.elapsedSeconds === "number") setElapsed(data.elapsedSeconds);
        if (data.status === "COMPLETED" || data.status === "FAILED") {
          if (data.status === "FAILED") void refreshCredits(); // a paid one was refunded
          setStatus(data.status);
        }
      } catch {
        /* a missed poll is retried */
      }
    };
    void tick();
    const poll = setInterval(tick, POLL_MS);
    const clock = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => {
      cancelled = true;
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [status, id, imageUrl]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !portrait || !sign || !birth || !fonts) return;
    drawPoster(
      canvas,
      {
        portrait,
        sign,
        reading: details.reading,
        goals: details.goals,
        birthdateText: details.birthdate.replaceAll("-", "."),
        age: ageIn2027(birth),
        name: details.name,
      },
      options,
      fonts,
    );
  }, [portrait, sign, birth, fonts, details, options]);

  // The preview is redrawn the moment an option changes; download and share export this same canvas.
  useEffect(() => {
    draw();
  }, [draw]);

  async function download() {
    if (!canvasRef.current) return;
    draw();
    const file = await posterFile(canvasRef.current);
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  async function share() {
    if (!canvasRef.current) return;
    draw();
    setNote(null);
    const file = await posterFile(canvasRef.current);
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.share && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: `Миний ${ZODIAC_YEAR} оны төсөөлөл` });
      } catch {
        /* the person closed the share sheet */
      }
      return;
    }
    setNote("Энэ хөтөч зургаа шууд хуваалцахыг дэмжихгүй байна. Зургаа татаж аваад Instagram, Facebook, TikTok руугаа оруулаарай.");
  }

  if (!sign) return null;

  if (status === "FAILED") {
    return (
      <div className="zodiac-card mx-auto max-w-lg space-y-4 text-center" role="alert">
        <p className="font-semibold">Зураг бүтээхэд алдаа гарлаа. Хэрэв кредит зарцуулсан бол буцаагдсан.</p>
        <Link href={ZODIAC_PAGE} className="btn-gold w-full">
          Дахин оролдох
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1100px] pb-16">
      <div className="grid gap-8 lg:grid-cols-[420px_minmax(0,1fr)]">
        <div className="space-y-4">
          {portrait ? (
            <canvas
              ref={canvasRef}
              aria-label={`${ZODIAC_YEAR} оны зурхайн постер`}
              className="aspect-[9/16] w-full rounded-[24px] border border-amber-200/25 shadow-[0_30px_90px_rgba(0,0,0,0.6),0_0_60px_rgba(247,210,122,0.15)]"
            />
          ) : (
            <div className="space-y-3">
              <GenerationProgress elapsed={elapsed} isVideo={false} />
              <p className="text-center text-[13px] text-foreground/60">Таны хөргийг бүтээж байна… Энэ хуудсаас гарсан ч Түүх хэсгээс дахин харах боломжтой.</p>
            </div>
          )}
          {portrait && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={download} className="btn-gold">
                  Зургаа татах
                </button>
                <button type="button" onClick={share} className="btn-glass">
                  Хуваалцах
                </button>
              </div>
              {note && <p className="rounded-xl bg-white/8 p-3 text-[13px] text-foreground/80">{note}</p>}
              <button
                type="button"
                aria-expanded={showOptions}
                onClick={() => setShowOptions((s) => !s)}
                className="w-full rounded-2xl border border-amber-200/30 px-4 py-3 text-[14px] font-semibold text-amber-100 hover:border-amber-200/60"
              >
                Хуваалцах зураг бэлдэх
              </button>
              {showOptions && (
                <div className="zodiac-card divide-y divide-white/8 py-2">
                  <p className="pb-2 text-[12px] text-foreground/65">Таны төрсөн огноо анхдагч тохиргоогоор бусдад харагдахгүй.</p>
                  {POSTER_TOGGLES.filter((o) => o.key !== "showName" || details.name.trim()).map((o) => (
                    <Switch key={o.key} label={o.label} on={options[o.key]} onChange={(on) => setOptions((p) => ({ ...p, [o.key]: on }))} />
                  ))}
                </div>
              )}
            </>
          )}
          {!signedIn && (
            <div className="zodiac-card space-y-3 text-[13px] text-foreground/75">
              <p>
                Энэ төсөөлөл зөвхөн энэ хөтөч дээр хадгалагдсан. Дахин харахын тулд {ZODIAC_YEAR} Зурхайн хуудас руу орж &ldquo;Таны өмнөх
                төсөөлөл&rdquo; хэсгээс нээнэ үү. Нэвтэрвэл Түүх хэсэгт хадгалагдаж, өөр төхөөрөмжөөс ч харж болно.
              </p>
              <button type="button" onClick={() => setShowLogin(true)} className="btn-glass btn-compact w-full">
                Нэвтэрч хадгалах
              </button>
            </div>
          )}
          <Link href={ZODIAC_PAGE} className="block w-full text-center text-[14px] text-foreground/60 hover:text-foreground">
            Дахин бүтээх
          </Link>
          {showLogin && <LoginModal redirectTo={`${ZODIAC_PAGE}/${id}`} onClose={() => setShowLogin(false)} />}
        </div>

        <article className="space-y-5">
          <div>
            <p className="text-[13px] font-semibold uppercase tracking-[0.2em] text-amber-200">
              <span className="zodiac-glyph">
                {sign.symbol}
                {"\uFE0E"}
              </span>{" "}
              {sign.nameMn} · {ZODIAC_YEAR}
            </p>
            <h2 className="mt-2 font-[family-name:var(--font-montserrat)] text-[clamp(30px,4vw,48px)] font-black leading-[1.05] tracking-[-0.03em] text-gold">
              {details.reading.title}
            </h2>
            <p className="mt-3 text-[17px] leading-relaxed text-foreground/85">{details.reading.theme}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {details.reading.keywords.map((k) => (
              <span key={k} className="rounded-full border border-amber-200/50 bg-amber-200/10 px-3 py-1 text-[13px] text-amber-100">
                {k}
              </span>
            ))}
          </div>
          {SECTIONS.map((s) => {
            const focus = s.goals.some((g) => details.goals.includes(g));
            return (
              <section key={s.key} className={`zodiac-card ${focus ? "border-amber-200/45" : ""}`}>
                <h3 className="flex items-center gap-2 font-[family-name:var(--font-montserrat)] text-[18px] font-extrabold">
                  {s.title}
                  {focus && <span className="rounded-full bg-amber-200/20 px-2 py-0.5 text-[11px] font-semibold text-amber-200">Таны зорилго</span>}
                </h3>
                <p className="mt-2 text-[15px] leading-relaxed text-foreground/80">{details.reading.sections[s.key]}</p>
              </section>
            );
          })}
          <p className="font-[family-name:var(--font-montserrat)] text-[22px] font-extrabold text-gold">“{details.reading.motto}”</p>
          <p className="text-[12px] text-foreground/50">
            Энэ тайлбар нь зугаа цэнгэл, өөрийгөө эргэцүүлэх зорилготой бөгөөд ирээдүйг баталгаатай таамаглахгүй.
          </p>
        </article>
      </div>
    </div>
  );
}
