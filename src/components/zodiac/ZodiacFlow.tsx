"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GenerationProgress } from "@/components/GenerationProgress";
import { LoginModal } from "@/components/LoginModal";
import { refreshCredits } from "@/lib/credits-client";
import { prepareImage } from "@/lib/image-client";
import {
  DEFAULT_STYLE,
  GOALS,
  MAX_GOALS,
  STYLES,
  ZODIAC_PAGE,
  ZODIAC_YEAR,
  ageIn2027,
  parseBirthdate,
  signById,
  signOf,
  type GoalId,
  type StyleId,
} from "@/lib/zodiac";
import type { SectionKey, ZodiacReading } from "@/lib/zodiac-reading";
import { DEFAULT_POSTER_OPTIONS, drawPoster, posterFile, type PosterOptions } from "./poster";

const ACCEPT = "image/jpeg,image/png,image/webp";
const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
const POLL_MS = 3000;
/** Kept in this tab only, so a refresh mid-generation can pick up the result; never sent anywhere else. */
const SESSION_KEY = "zyro.zodiac.current";

interface Current {
  id: string;
  signId: string;
  goals: GoalId[];
  birthdate: string;
  name: string;
  reading: ZodiacReading;
}

const SECTIONS: { key: SectionKey; title: string; goals: GoalId[] }[] = [
  { key: "career", title: "Карьер, амжилт", goals: ["career"] },
  { key: "finance", title: "Санхүүгийн боломж, тогтвортой байдал", goals: ["finance"] },
  { key: "love", title: "Хайр дурлал, харилцаа", goals: ["love"] },
  { key: "health", title: "Эрүүл мэнд, сайн сайхан байдал", goals: ["health", "happiness"] },
  { key: "travel", title: "Аялал, шинэ туршлага", goals: ["travel"] },
  { key: "strengths", title: `${ZODIAC_YEAR} оны таны давуу тал`, goals: ["growth"] },
  { key: "attention", title: "Анхаарах зүйлс", goals: [] },
];

const ERRORS: Record<string, string> = {
  invalid_image: "Зургийг уншиж чадсангүй. JPEG, PNG эсвэл WebP зураг оруулна уу.",
  rate_limited: "Түр хугацаанд хэт олон зураг орууллаа. Хэсэг хүлээгээд дахин оролдоно уу.",
  too_many_active: "Таны өмнөх төсөөлөл бүтээгдэж байна. Дуусахыг хүлээнэ үү.",
  generation_failed: "Зураг бүтээхэд алдаа гарлаа. Дахин оролдоно уу.",
  failed: "Зураг бүтээхэд алдаа гарлаа. Таны кредит буцаагдсан.",
  network: "Сүлжээний алдаа гарлаа. Интернэтээ шалгаад дахин оролдоно уу.",
};

const POSTER_TOGGLES: { key: keyof PosterOptions; label: string }[] = [
  { key: "showSign", label: "Ордын нэр, тэмдэг" },
  { key: "showReading", label: "Товч тайлбар" },
  { key: "showGoals", label: "Сонгосон зорилго" },
  { key: "showName", label: "Миний нэр" },
  { key: "showAge", label: "Нас" },
  { key: "showBirthdate", label: "Төрсөн огноо" },
];

const today = () => new Date().toISOString().slice(0, 10);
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

export function ZodiacFlow({ displayFont }: { displayFont: string }) {
  const [step, setStep] = useState<"form" | "generating" | "result" | "error">("form");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [birthdate, setBirthdate] = useState("");
  const [goals, setGoals] = useState<GoalId[]>([]);
  const [style, setStyle] = useState<StyleId>(DEFAULT_STYLE);
  const [offer, setOffer] = useState<{ free: boolean; price: number; signedIn: boolean } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; buy?: boolean } | null>(null);
  const [showLogin, setShowLogin] = useState(false);
  const [current, setCurrent] = useState<Current | null>(null);
  const [portrait, setPortrait] = useState<HTMLImageElement | null>(null);
  const [options, setOptions] = useState<PosterOptions>(DEFAULT_POSTER_OPTIONS);
  const [showOptions, setShowOptions] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [fonts, setFonts] = useState<{ display: string; body: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const birth = useMemo(() => parseBirthdate(birthdate), [birthdate]);
  const sign = birth ? signOf(birth.month, birth.day) : null;

  useEffect(() => {
    void fetch("/api/zodiac", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setOffer(d))
      .catch(() => {});
    // Fonts for the poster: Montserrat (this page) and Geologica (the site's own), loaded before drawing.
    const body = getComputedStyle(document.documentElement).getPropertyValue("--font-geologica").trim() || "sans-serif";
    void Promise.all([
      document.fonts.load(`900 100px ${displayFont}`, "2027 ҮХРИЙН"),
      document.fonts.load(`800 50px ${displayFont}`, "ҮХРИЙН ОРД"),
      document.fonts.load(`400 36px ${body}`, "Таны 2027"),
      document.fonts.load(`600 36px ${body}`, "Таны 2027"),
      document.fonts.load(`700 36px ${body}`, "Таны 2027"),
    ]).finally(() => setFonts({ display: displayFont, body }));
    // A generation this tab started (the page was refreshed): pick it up once the page is on screen.
    void Promise.resolve().then(() => {
      try {
        const saved = sessionStorage.getItem(SESSION_KEY);
        if (saved) {
          setCurrent(JSON.parse(saved) as Current);
          setStep("generating");
        }
      } catch {
        /* private mode, or nothing usable saved */
      }
    });
  }, [displayFont]);

  useEffect(() => () => {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
  }, [photoUrl]);

  const pickPhoto = (file: File | undefined) => {
    setFormError(null);
    if (!file) return;
    if (!ACCEPT.split(",").includes(file.type)) return setFormError("JPEG, PNG эсвэл WebP зураг сонгоно уу.");
    if (file.size > MAX_PHOTO_BYTES) return setFormError("Зураг хэт том байна (15MB хүртэл).");
    setPhoto(file);
    setPhotoUrl(URL.createObjectURL(file));
  };

  const toggleGoal = (id: GoalId) =>
    setGoals((g) => (g.includes(id) ? g.filter((x) => x !== id) : g.length >= MAX_GOALS ? [g[1], id] : [...g, id]));

  const fail = (code: string, extra?: { buy?: boolean }) => {
    setError({ message: ERRORS[code] ?? ERRORS.generation_failed, ...extra });
    setStep("error");
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
  };

  async function generate() {
    setFormError(null);
    if (!photo) return setFormError("Сэлфи зургаа оруулна уу.");
    if (!birth) return setFormError("Төрсөн огноогоо зөв оруулна уу.");
    if (goals.length === 0) return setFormError("Дор хаяж нэг зорилго сонгоно уу.");
    setStep("generating");
    setElapsed(0);
    try {
      const blob = await prepareImage(photo, { maxSide: 2048, quality: 0.92, videoLimits: false });
      const form = new FormData();
      form.append("file", blob, "photo.jpg");
      const up = await fetch("/api/uploads", { method: "POST", body: form });
      const upData = await up.json().catch(() => ({}));
      if (!up.ok) return fail(upData.error ?? "invalid_image");

      const res = await fetch("/api/zodiac", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uploadId: upData.id, birthdate, goals, style }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setStep("form");
        setShowLogin(true);
        return;
      }
      if (res.status === 402) return fail("insufficient", { buy: true });
      if (!res.ok) return fail(data.error ?? "generation_failed");
      if (!data.free) void refreshCredits();
      const next: Current = { id: data.id, signId: data.sign, goals, birthdate, name, reading: data.reading };
      setCurrent(next);
      try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
      } catch {
        /* private mode: the result still shows, it just won't survive a refresh */
      }
    } catch {
      fail("network");
    }
  }

  // Poll the portrait until it is ready.
  useEffect(() => {
    if (step !== "generating" || !current) return;
    let cancelled = false;
    const started = Date.now();
    const tick = async () => {
      try {
        const res = await fetch(`/api/status/${current.id}`, { cache: "no-store" });
        if (cancelled) return;
        if (res.status === 404) return fail("generation_failed");
        const data = (await res.json()) as { status: string; videoUrl: string | null; elapsedSeconds?: number };
        if (typeof data.elapsedSeconds === "number") setElapsed(data.elapsedSeconds);
        if (data.status === "COMPLETED" && data.videoUrl) {
          const img = await loadImage(data.videoUrl);
          if (cancelled) return;
          setPortrait(img);
          setStep("result");
        } else if (data.status === "FAILED") {
          void refreshCredits();
          fail("failed");
        }
      } catch {
        /* a missed poll is retried */
      }
    };
    void tick();
    const poll = setInterval(tick, POLL_MS);
    const clock = setInterval(() => setElapsed((e) => Math.max(e, Math.floor((Date.now() - started) / 1000))), 1000);
    return () => {
      cancelled = true;
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [step, current]);

  const resultSign = current ? signById(current.signId) ?? null : null;
  const resultBirth = current ? parseBirthdate(current.birthdate) : null;

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !portrait || !current || !resultSign || !resultBirth || !fonts) return;
    drawPoster(
      canvas,
      {
        portrait,
        sign: resultSign,
        reading: current.reading,
        goals: current.goals,
        birthdateText: current.birthdate.replaceAll("-", "."),
        age: ageIn2027(resultBirth),
        name: current.name,
      },
      options,
      fonts,
    );
  }, [portrait, current, resultSign, resultBirth, options, fonts]);

  // The preview is redrawn the moment an option changes; download and share export this same canvas.
  useEffect(() => {
    if (step === "result") draw();
  }, [step, draw]);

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

  function again() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
    setCurrent(null);
    setPortrait(null);
    setOptions(DEFAULT_POSTER_OPTIONS);
    setShowOptions(false);
    setNote(null);
    setError(null);
    setStep("form");
    void fetch("/api/zodiac", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => d && setOffer(d));
  }

  const priceLabel = !offer ? "" : offer.free ? "Үнэгүй" : `${offer.price} кредит`;

  return (
    <div className="mx-auto w-full max-w-[1100px] pb-16">
      {step === "form" && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-6">
            {/* Selfie */}
            <section className="zodiac-card">
              <h2 className="zodiac-label">1. Сэлфи зураг</h2>
              <div className="mt-3 flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="relative grid aspect-[3/4] w-[120px] flex-none place-items-center overflow-hidden rounded-2xl border border-amber-200/25 bg-white/5 text-amber-100/80 hover:border-amber-200/60"
                >
                  {photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photoUrl} alt="Таны сэлфи" className="absolute inset-0 size-full object-cover" />
                  ) : (
                    <span className="px-2 text-center text-[13px]">+ Зураг оруулах</span>
                  )}
                </button>
                <div className="space-y-2 text-[13px] text-foreground/70">
                  <p>Нүүр тод харагдсан, урдаас нь авсан, сайн гэрэлтэй зураг хамгийн сайн үр дүн өгнө.</p>
                  {photo && (
                    <button type="button" onClick={() => fileRef.current?.click()} className="font-semibold text-amber-200 underline">
                      Зураг солих
                    </button>
                  )}
                </div>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPT}
                className="hidden"
                onChange={(e) => {
                  pickPhoto(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </section>

            {/* Birthdate */}
            <section className="zodiac-card">
              <h2 className="zodiac-label">2. Төрсөн огноо</h2>
              <div className="mt-3 flex flex-wrap items-center gap-4">
                <input
                  type="date"
                  value={birthdate}
                  min="1920-01-01"
                  max={today()}
                  onChange={(e) => setBirthdate(e.target.value)}
                  className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-[16px] [color-scheme:dark]"
                />
                {sign && birth && (
                  <div className="flex items-center gap-3 rounded-2xl border border-amber-200/30 bg-amber-200/10 px-4 py-2">
                    <span className="text-3xl text-amber-200">{sign.symbol}{"︎"}</span>
                    <div>
                      <p className="font-bold">{sign.nameMn}</p>
                      <p className="text-[12px] text-foreground/70">
                        {sign.nameEn} · {ZODIAC_YEAR} онд {ageIn2027(birth)} нас
                      </p>
                    </div>
                  </div>
                )}
              </div>
              <label className="mt-4 block text-[13px] text-foreground/70">
                Нэр (заавал биш, зөвхөн та зөвшөөрвөл постерт гарна)
                <input
                  value={name}
                  maxLength={30}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 block w-full max-w-sm rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-[15px] text-foreground"
                />
              </label>
            </section>

            {/* Goals */}
            <section className="zodiac-card">
              <h2 className="zodiac-label">3. {ZODIAC_YEAR} онд юунд илүү анхаармаар байна вэ?</h2>
              <p className="mt-1 text-[13px] text-foreground/60">Хоёр хүртэлхийг сонгоно уу.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {GOALS.map((g) => {
                  const on = goals.includes(g.id);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleGoal(g.id)}
                      className={`rounded-full border px-4 py-2 text-[14px] transition ${
                        on ? "border-amber-200 bg-[linear-gradient(135deg,#f7d27a,#c9902a)] font-semibold text-black" : "border-white/15 bg-white/5 hover:border-amber-200/50"
                      }`}
                    >
                      {g.mn}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Style */}
            <section className="zodiac-card">
              <h2 className="zodiac-label">4. Загвар</h2>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {STYLES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={style === s.id}
                    onClick={() => setStyle(s.id)}
                    className={`rounded-2xl border px-3 py-3 text-left text-[13px] font-semibold transition ${
                      style === s.id ? "border-amber-200 bg-amber-200/15 text-amber-100" : "border-white/12 bg-white/5 hover:border-amber-200/40"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* Summary + action */}
          <aside className="zodiac-card h-fit space-y-4 lg:sticky lg:top-24">
            <p className="font-[family-name:var(--font-montserrat)] text-[64px] font-black leading-none text-gold">{ZODIAC_YEAR}</p>
            <p className="text-[15px] text-foreground/75">
              Таны орд, зорилгод тохирсон хувийн зурхайн тайлбар, кино мэт хөрөг бүхий постер.
            </p>
            {formError && <p className="rounded-xl bg-red-500/15 p-3 text-[13px] text-red-200">{formError}</p>}
            <button type="button" onClick={generate} className="btn-gold w-full">
              Төсөөллөө бүтээх {priceLabel && <span className="opacity-80">· {priceLabel}</span>}
            </button>
            <p className="text-[12px] leading-relaxed text-foreground/55">
              Бүртгүүлэх шаардлагагүй. Зурхайн тайлбар нь зугаа цэнгэл, өөрийгөө эргэцүүлэх зорилготой бөгөөд шинжлэх ухааны таамаг биш.
              Таны зураг 24 цагийн дотор устгагдана.
            </p>
          </aside>
        </div>
      )}

      {step === "generating" && (
        <div className="mx-auto max-w-lg">
          <GenerationProgress elapsed={elapsed} isVideo={false} />
          <p className="mt-4 text-center text-[13px] text-foreground/60">Таны ордын од эрхсийг уншиж, хөргийг тань бүтээж байна…</p>
        </div>
      )}

      {step === "error" && error && (
        <div className="zodiac-card mx-auto max-w-lg space-y-4 text-center" role="alert">
          <p className="font-semibold">
            {error.buy ? "Кредит хүрэлцэхгүй байна. Таны үнэгүй төсөөлөл аль хэдийн ашиглагдсан." : error.message}
          </p>
          {error.buy ? (
            <Link href="/pricing" className="btn-gold w-full">
              Кредит авах
            </Link>
          ) : (
            <button type="button" onClick={again} className="btn-gold w-full">
              Дахин оролдох
            </button>
          )}
        </div>
      )}

      {step === "result" && current && resultSign && (
        <div className="grid gap-8 lg:grid-cols-[420px_minmax(0,1fr)]">
          <div className="space-y-4">
            <canvas
              ref={canvasRef}
              aria-label={`${ZODIAC_YEAR} оны зурхайн постер`}
              className="aspect-[9/16] w-full rounded-[24px] border border-amber-200/25 shadow-[0_30px_90px_rgba(0,0,0,0.6),0_0_60px_rgba(247,210,122,0.15)]"
            />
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
                {POSTER_TOGGLES.filter((o) => o.key !== "showName" || current.name.trim()).map((o) => (
                  <Switch key={o.key} label={o.label} on={options[o.key]} onChange={(on) => setOptions((p) => ({ ...p, [o.key]: on }))} />
                ))}
              </div>
            )}
            <button type="button" onClick={again} className="w-full text-[14px] text-foreground/60 hover:text-foreground">
              Дахин бүтээх
            </button>
          </div>

          <article className="space-y-5">
            <div>
              <p className="text-[13px] font-semibold uppercase tracking-[0.2em] text-amber-200">
                {resultSign.symbol}{"︎"} {resultSign.nameMn} · {ZODIAC_YEAR}
              </p>
              <h2 className="mt-2 font-[family-name:var(--font-montserrat)] text-[clamp(30px,4vw,48px)] font-black leading-[1.05] tracking-[-0.03em] text-gold">
                {current.reading.title}
              </h2>
              <p className="mt-3 text-[17px] leading-relaxed text-foreground/85">{current.reading.theme}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {current.reading.keywords.map((k) => (
                <span key={k} className="rounded-full border border-amber-200/50 bg-amber-200/10 px-3 py-1 text-[13px] text-amber-100">
                  {k}
                </span>
              ))}
            </div>
            {SECTIONS.map((s) => {
              const focus = s.goals.some((g) => current.goals.includes(g));
              return (
                <section key={s.key} className={`zodiac-card ${focus ? "border-amber-200/45" : ""}`}>
                  <h3 className="flex items-center gap-2 font-[family-name:var(--font-montserrat)] text-[18px] font-extrabold">
                    {s.title}
                    {focus && <span className="rounded-full bg-amber-200/20 px-2 py-0.5 text-[11px] font-semibold text-amber-200">Таны зорилго</span>}
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-foreground/80">{current.reading.sections[s.key]}</p>
                </section>
              );
            })}
            <p className="font-[family-name:var(--font-montserrat)] text-[22px] font-extrabold text-gold">“{current.reading.motto}”</p>
            <p className="text-[12px] text-foreground/50">
              Энэ тайлбар нь зугаа цэнгэл, өөрийгөө эргэцүүлэх зорилготой бөгөөд ирээдүйг баталгаатай таамаглахгүй.
            </p>
          </article>
        </div>
      )}

      {showLogin && <LoginModal redirectTo={ZODIAC_PAGE} onClose={() => setShowLogin(false)} />}
    </div>
  );
}
