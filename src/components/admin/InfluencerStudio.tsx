"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createInfluencerAction, deleteInfluencerAction, influencersAction } from "@/app/actions/influencer";
import { useLocale } from "@/components/I18nProvider";
import { TemplateCard } from "@/components/TemplateCard";
import {
  category,
  DEFAULT_LOOK,
  LOOK_TABS,
  MAX_DETAILS,
  MAX_INFLUENCER_NAME,
  QUICK_LOOKS,
  randomLook,
  toggleLook,
  type InfluencerSummary,
  type Look,
  type LookCategoryId,
} from "@/lib/influencer";
import type { Template } from "@/types";

const POLL_MS = 4000;
const PRICE = "$0.05";
const field = "mt-1 w-full rounded-xl border border-foreground/30 bg-background px-3 py-2 text-sm";

export const influencerImage = (id: string) => `/api/influencer/${id}/image`;

/** Mongolian or English, whichever the site is set to. */
export function useWords() {
  const locale = useLocale();
  return (mn: string, en: string) => (locale === "mn" ? mn : en);
}

/** One influencer as a tile: its close-up when ready, a pulse while it is being made. */
export function InfluencerTile({ influencer, active, onClick }: { influencer: InfluencerSummary; active: boolean; onClick: () => void }) {
  const w = useWords();
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className="w-28 shrink-0 text-center">
      <span
        className={`flex aspect-square items-center justify-center overflow-hidden rounded-2xl border-2 bg-foreground/5 transition ${
          active ? "border-brand-light shadow-[0_0_24px_rgba(47,91,255,0.45)]" : "border-transparent hover:border-foreground/30"
        }`}
      >
        {influencer.status === "ready" ? (
          // eslint-disable-next-line @next/next/no-img-element -- private picture of the signed-in user
          <img src={influencerImage(influencer.id)} alt="" className="size-full object-cover object-left" />
        ) : influencer.status === "pending" ? (
          <span className="animate-pulse text-xs text-foreground/60">{w("Бүтээж байна…", "Creating…")}</span>
        ) : (
          <span className="text-xs text-red-400">{w("Амжилтгүй", "Failed")}</span>
        )}
      </span>
      <span className="mt-1.5 block truncate text-xs font-medium">{influencer.name}</span>
    </button>
  );
}

/** The choices of one category: pictures, colour dots or words, whichever Higgsfield has for them. */
function Choices({ id, look, pictures, onTap }: { id: LookCategoryId; look: Look; pictures: Record<string, string> | null; onTap: (option: string) => void }) {
  const w = useWords();
  const c = category(id);
  // "Mongolian" is ours: it borrows the East Asian picture.
  const key = (option: string) => `${id}:${option === "mongolian" ? "east_asian" : option}`;
  // An option Higgsfield has taken away since is not offered.
  const options = c.options.filter((o) => !pictures || key(o.id) in pictures);
  if (options.length === 0) return null;
  const withPictures = !options[0].color && options.some((o) => pictures?.[key(o.id)]);
  return (
    <div>
      <p className="mb-2 text-sm font-semibold">
        {w(c.mn, c.en)}
        {c.max > 1 && <span className="ml-2 text-xs font-normal text-foreground/50">{w(`${c.max} хүртэл`, `up to ${c.max}`)}</span>}
      </p>
      <div className={withPictures ? "grid grid-cols-3 gap-2.5 sm:grid-cols-5 lg:grid-cols-7" : "flex flex-wrap gap-2.5"}>
        {options.map((o) => {
          const active = look[id]?.includes(o.id) ?? false;
          const picture = pictures?.[key(o.id)];
          const ring = active ? "border-brand-light bg-brand/25 shadow-[0_0_18px_rgba(47,91,255,0.4)]" : "border-foreground/12 bg-foreground/5 hover:border-foreground/35";
          if (withPictures) {
            return (
              <button key={o.id} type="button" aria-pressed={active} onClick={() => onTap(o.id)} className={`overflow-hidden rounded-xl border-2 text-center transition ${ring}`}>
                <span className="flex aspect-square items-center justify-center bg-white">
                  {picture ? (
                    // eslint-disable-next-line @next/next/no-img-element -- small picture from Higgsfield's catalogue
                    <img src={picture} alt="" loading="lazy" className="size-full object-cover" />
                  ) : (
                    <span className="text-2xl text-black/30">—</span>
                  )}
                </span>
                <span className="block truncate px-1 py-1.5 text-[11px] font-medium">{w(o.mn, o.en)}</span>
              </button>
            );
          }
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={active}
              onClick={() => onTap(o.id)}
              className={`flex min-h-11 items-center gap-2 rounded-full border-2 px-3.5 text-[13px] font-medium transition ${ring}`}
            >
              {o.color && <span className="size-5 rounded-full border border-white/30" style={{ background: o.color }} />}
              {w(o.mn, o.en)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Maker({ pictures, first, onCreated }: { pictures: Record<string, string> | null; first: boolean; onCreated: (id: string) => Promise<void> }) {
  const w = useWords();
  const [look, setLook] = useState<Look>({ ...DEFAULT_LOOK, ...QUICK_LOOKS[0].look });
  const [quick, setQuick] = useState<string | null>(QUICK_LOOKS[0].id);
  const [tab, setTab] = useState(LOOK_TABS[0].id);
  const [name, setName] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chosen = LOOK_TABS.flatMap((t) => t.categories).flatMap((id) =>
    (look[id] ?? []).map((o) => ({ id, option: category(id).options.find((x) => x.id === o)! })),
  );

  async function create() {
    setBusy(true);
    setError(null);
    const result = await createInfluencerAction({ look, name, details }).catch(() => ({ ok: false as const, error: "Could not create the influencer." }));
    if (result.ok) await onCreated(result.id);
    else setError(result.error);
    setBusy(false);
  }

  return (
    <section className="glass-panel space-y-5 rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          {first ? w("Анхны инфлүенсерээ бүтээ", "Create your first influencer") : w("Шинэ инфлүенсер", "New influencer")}
        </h2>
        <button
          type="button"
          className="btn-glass btn-compact"
          onClick={() => {
            setLook(randomLook(look));
            setQuick(null);
          }}
        >
          🎲 {w("Санамсаргүй", "Surprise me")}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {QUICK_LOOKS.map((q) => (
          <button
            key={q.id}
            type="button"
            aria-pressed={quick === q.id}
            onClick={() => {
              setLook({ ...DEFAULT_LOOK, ...q.look });
              setQuick(q.id);
            }}
            className={`btn-compact ${quick === q.id ? "btn-primary" : "btn-glass"}`}
          >
            {w(q.mn, q.en)}
          </button>
        ))}
      </div>

      <div className="border-t border-foreground/10 pt-4">
        <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto rounded-full bg-foreground/5 p-1">
          {LOOK_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === tab}
              onClick={() => setTab(t.id)}
              className={`min-h-10 flex-1 rounded-full px-4 text-sm font-medium transition ${t.id === tab ? "bg-brand text-white" : "text-foreground/65 hover:text-foreground"}`}
            >
              {w(t.mn, t.en)}
            </button>
          ))}
        </div>
        <div className="space-y-5">
          {LOOK_TABS.find((t) => t.id === tab)!
            .categories.filter((id) => id !== "facial_hair" || look.gender?.[0] === "male")
            .map((id) => (
              <Choices
                key={id}
                id={id}
                look={look}
                pictures={pictures}
                onTap={(option) => {
                  setLook((l) => toggleLook(l, id, option));
                  setQuick(null);
                }}
              />
            ))}
        </div>
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-foreground/65">{w("Нэр, нэмэлт тайлбар (заавал биш)", "Name and extra details (optional)")}</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label>
            {w("Нэр", "Name")}
            <input value={name} maxLength={MAX_INFLUENCER_NAME} placeholder="Номин" onChange={(e) => setName(e.target.value)} className={field} />
          </label>
          <label>
            {w("Нэмэлт тайлбар", "Extra details")}
            <input value={details} maxLength={MAX_DETAILS} placeholder={w("ногоон малгайтай", "wears a green cap")} onChange={(e) => setDetails(e.target.value)} className={field} />
          </label>
        </div>
      </details>

      <div className="space-y-3 border-t border-foreground/10 pt-4">
        {/* Right above the paid button, whichever tab is open: who is about to be made, gender and age first. */}
        <p className="text-sm leading-relaxed text-foreground/60">
          <strong className="text-base text-foreground">
            {chosen.filter(({ id }) => id === "gender" || id === "age").map(({ option }) => w(option.mn, option.en)).join(", ")}
          </strong>
          {" · "}
          {chosen.filter(({ id }) => id !== "gender" && id !== "age").map(({ option }) => w(option.mn, option.en)).join(" · ")}
        </p>
        <button type="button" className="btn-primary w-full sm:w-auto" disabled={busy} onClick={create}>
          {busy ? w("Эхлүүлж байна…", "Starting…") : `${w("Инфлүенсер бүтээх", "Create influencer")} (${PRICE})`}
        </button>
        {error && <p className="text-sm text-red-400">{error}</p>}
      </div>
    </section>
  );
}

/** Admin test: tap a person together once, then use them in videos and product photos. */
export function InfluencerStudio({
  initial,
  pictures,
  videos,
  initialId,
}: {
  initial: InfluencerSummary[];
  pictures: Record<string, string> | null;
  videos: Template[];
  initialId?: string;
}) {
  const w = useWords();
  const [list, setList] = useState(initial);
  const [selectedId, setSelectedId] = useState<string | null>((initial.find((x) => x.id === initialId) ?? initial[0])?.id ?? null);
  const [showVideos, setShowVideos] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const videosRef = useRef<HTMLElement>(null);
  const selected = list.find((x) => x.id === selectedId) ?? null;

  const pending = list.some((x) => x.status === "pending");
  useEffect(() => {
    if (!pending) return;
    let cancelled = false;
    let checking = false;
    const timer = setInterval(async () => {
      if (checking) return;
      checking = true;
      const next = await influencersAction().catch(() => null);
      if (!cancelled && next) setList(next);
      checking = false;
    }, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [pending]);

  useEffect(() => {
    if (showVideos) videosRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [showVideos]);

  function select(id: string | null) {
    setSelectedId(id);
    setShowVideos(false);
    setConfirming(false);
    setError(null);
  }

  async function created(id: string) {
    const next = await influencersAction().catch(() => null);
    if (next) setList(next);
    select(id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function anotherFace(from: InfluencerSummary) {
    setBusy(true);
    setError(null);
    const result = await createInfluencerAction({ look: from.look, name: "", details: "" }).catch(() => ({ ok: false as const, error: "Could not create the influencer." }));
    if (result.ok) await created(result.id);
    else setError(result.error);
    setBusy(false);
  }

  async function remove(id: string) {
    setBusy(true);
    const done = await deleteInfluencerAction(id).then(() => true, () => false);
    setBusy(false);
    if (!done) return setError("Could not delete.");
    const rest = list.filter((x) => x.id !== id);
    setList(rest);
    select(rest[0]?.id ?? null);
  }

  return (
    <div className="space-y-5 pt-6">
      <div>
        <h1 className="text-2xl font-bold">{w("AI инфлүенсер", "AI Influencer")} (test)</h1>
        <p className="text-sm text-foreground/60">
          {w(
            "Нэг удаа бүтээгээд видео, бүтээгдэхүүний зурагтаа дахин дахин ашигла.",
            "Create a person once, then use them again and again in videos and product photos.",
          )}
        </p>
      </div>

      {list.length > 0 && (
        <div className="flex gap-3 overflow-x-auto pb-2">
          <button type="button" onClick={() => select(null)} aria-pressed={selected === null} className="w-28 shrink-0 text-center">
            <span className={`flex aspect-square items-center justify-center rounded-2xl border-2 border-dashed text-3xl transition ${selected === null ? "border-brand-light bg-brand/20" : "border-foreground/30 hover:border-foreground/60"}`}>
              +
            </span>
            <span className="mt-1.5 block text-xs font-medium">{w("Шинэ", "New")}</span>
          </button>
          {list.map((x) => (
            <InfluencerTile key={x.id} influencer={x} active={x.id === selectedId} onClick={() => select(x.id)} />
          ))}
        </div>
      )}

      {!selected && <Maker pictures={pictures} first={list.length === 0} onCreated={created} />}

      {selected && (
        <section className="glass-panel space-y-4 rounded-2xl p-5">
          <h2 className="text-lg font-semibold">{selected.name}</h2>
          <div className="grid items-start gap-4 md:grid-cols-[3fr_2fr]">
          <div className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl bg-foreground/5">
            {selected.status === "ready" ? (
              // eslint-disable-next-line @next/next/no-img-element -- private picture of the signed-in user
              <img src={influencerImage(selected.id)} alt={selected.name} className="size-full object-contain" />
            ) : selected.status === "pending" ? (
              <p className="animate-pulse px-4 text-center text-sm text-foreground/60">
                {w("Бүтээж байна, 1 минут орчим. Хуудсаа хааж болно, энд хадгалагдана.", "Creating, about 1 minute. You can close the page; it is saved here.")}
              </p>
            ) : (
              <p className="px-4 text-center text-sm text-red-400">
                {w("Амжилтгүй боллоо. Дахин оролдоно уу.", "This one failed. Try again.")} {selected.error && `(${selected.error})`}
              </p>
            )}
          </div>

          {selected.status === "ready" && (
            <div className="grid gap-3">
              <button type="button" onClick={() => setShowVideos(true)} className="btn-primary !h-auto flex-col gap-1 !rounded-2xl py-4">
                <span className="text-base font-semibold">🎬 {w("Вирал видео хийх", "Make a viral video")}</span>
                <span className="text-xs font-normal opacity-80">{w("Загвар сонгоход л болно", "Just pick a template")}</span>
              </button>
              <Link href={`/admin/product-studio?i=${selected.id}`} className="btn-primary !h-auto flex-col gap-1 !rounded-2xl py-4">
                <span className="text-base font-semibold">🛍️ {w("Бүтээгдэхүүнээ харуулах", "Show my product")}</span>
                <span className="text-xs font-normal opacity-80">{w("Нэг зураг оруулаад 4 зураг ав", "Upload one photo, get four")}</span>
              </Link>
            </div>
          )}

          </div>

          {selected.status !== "pending" && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn-glass btn-compact" disabled={busy} onClick={() => anotherFace(selected)}>
                🔄 {w("Өөр царай", "Another face")} ({PRICE})
              </button>
              {confirming ? (
                <>
                  <button type="button" className="btn-glass btn-compact !text-red-300" disabled={busy} onClick={() => remove(selected.id)}>
                    {w("Тийм, устга", "Yes, delete")}
                  </button>
                  <button type="button" className="btn-glass btn-compact" onClick={() => setConfirming(false)}>
                    {w("Болих", "Cancel")}
                  </button>
                </>
              ) : (
                <button type="button" className="btn-glass btn-compact" onClick={() => setConfirming(true)}>
                  {w("Устгах", "Delete")}
                </button>
              )}
            </div>
          )}
          {error && <p className="text-sm text-red-400">{error}</p>}
        </section>
      )}

      {selected?.status === "ready" && showVideos && (
        <section ref={videosRef} className="scroll-mt-28 space-y-4">
          <h2 className="text-lg font-semibold">{w(`${selected.name} аль видеонд тоглох вэ?`, `Which video should ${selected.name} star in?`)}</h2>
          {videos.length === 0 ? (
            <p className="text-sm text-foreground/60">{w("Тохирох видео загвар алга.", "No suitable video templates yet.")}</p>
          ) : (
            <div className="grid grid-cols-2 items-start gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {videos.map((v) => (
                <TemplateCard key={v.id} template={v} query={`?i=${selected.id}`} />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
