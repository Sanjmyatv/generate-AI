"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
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
  signOf,
  type GoalId,
  type StyleId,
} from "@/lib/zodiac";

const ACCEPT = "image/jpeg,image/png,image/webp";
const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

const ERRORS: Record<string, string> = {
  invalid_image: "Зургийг уншиж чадсангүй. JPEG, PNG эсвэл WebP зураг оруулна уу.",
  rate_limited: "Түр хугацаанд хэт олон зураг орууллаа. Хэсэг хүлээгээд дахин оролдоно уу.",
  too_many_active: "Таны өмнөх төсөөлөл бүтээгдэж байна. Түүх хэсгээс харна уу.",
  generation_failed: "Зураг бүтээхэд алдаа гарлаа. Дахин оролдоно уу.",
  network: "Сүлжээний алдаа гарлаа. Интернэтээ шалгаад дахин оролдоно уу.",
};

const today = () => new Date().toISOString().slice(0, 10);
/** The 2027 Zodiac Vision form. Once the generation starts, the person is taken to its own page (ZodiacResult). */
export function ZodiacFlow() {
  const router = useRouter();
  const [step, setStep] = useState<"form" | "sending" | "error">("form");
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
  const fileRef = useRef<HTMLInputElement>(null);

  const birth = useMemo(() => parseBirthdate(birthdate), [birthdate]);
  const sign = birth ? signOf(birth.month, birth.day) : null;

  useEffect(() => {
    void fetch("/api/zodiac", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setOffer(d))
      .catch(() => {});
  }, []);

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
  };

  async function generate() {
    setFormError(null);
    if (!photo) return setFormError("Сэлфи зургаа оруулна уу.");
    if (!birth) return setFormError("Төрсөн огноогоо зөв оруулна уу.");
    if (goals.length === 0) return setFormError("Дор хаяж нэг зорилго сонгоно уу.");
    setStep("sending");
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
        body: JSON.stringify({ uploadId: upData.id, birthdate, goals, style, name }),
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
      router.push(`${ZODIAC_PAGE}/${data.id}`);
    } catch {
      fail("network");
    }
  }

  function again() {
    setError(null);
    setStep("form");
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
                    <span className="zodiac-glyph text-3xl text-amber-200">{sign.symbol}{"︎"}</span>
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

      {step === "sending" && (
        <div className="zodiac-card mx-auto max-w-lg text-center">
          <p className="font-semibold">Таны төсөөллийг эхлүүлж байна…</p>
          <p className="mt-2 text-[13px] text-foreground/60">Зураг илгээгээд, таны хувийн тайлбарыг бичиж байна.</p>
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

      {showLogin && <LoginModal redirectTo={ZODIAC_PAGE} onClose={() => setShowLogin(false)} />}
    </div>
  );
}
