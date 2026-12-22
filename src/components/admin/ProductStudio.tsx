"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { posterStatusAction } from "@/app/actions/poster-studio";
import { productCostAction, startProductAction } from "@/app/actions/product-studio";
import { InfluencerTile, useWords } from "@/components/admin/InfluencerStudio";
import { Chip, Step, UploadSlot, type Upload } from "@/components/admin/studio-ui";
import {
  MAX_NOTE,
  PRODUCT_QUALITIES,
  PRODUCT_RATIOS,
  PRODUCT_RESOLUTIONS,
  PRODUCT_STYLES,
  PRODUCT_TYPES,
  shotList,
  SHOTS,
  validateProductInput,
  type ProductInput,
  type ProductStyle,
  type ProductType,
} from "@/lib/product-studio";
import type { InfluencerSummary } from "@/lib/influencer";

const field = "mt-1 w-full rounded-xl border border-foreground/30 bg-background px-3 py-2 text-sm";
const POLL_MS = 4000;
/** This browser remembers the shop's contact line. */
const CONTACT_KEY = "zyro-product-contact";

interface Job {
  id: string;
  shot: number;
  label: string;
  /** Exactly what it was made from, so a redo uses the same photos even if the form changed since. */
  input: ProductInput;
  /** The seller's own photo that this one is compared with. */
  original: string;
  status: "pending" | "completed" | "failed";
  url?: string;
  error?: string;
  verdict?: "match" | "wrong";
}

function readStored<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}

function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing: it just isn't remembered.
  }
}

/** Draws the name, price and contact over a finished photo with the site's own font, and downloads it. */
async function downloadWithPrice(job: Job, price: string, contact: string) {
  const res = await fetch(`/api/admin/poster/${job.id}`);
  if (!res.ok) throw new Error("download_failed");
  const bitmap = await createImageBitmap(await res.blob());
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();

  const w = canvas.width;
  const pad = w * 0.055;
  const max = w - pad * 2;
  const family = getComputedStyle(document.body).fontFamily;
  const lines = [
    { text: job.input.name.trim(), size: w * 0.045, weight: 600 },
    { text: price.trim(), size: w * 0.085, weight: 700 },
    { text: contact.trim(), size: w * 0.032, weight: 500 },
  ].filter((l) => l.text);
  await Promise.all(lines.map((l) => document.fonts.load(`${l.weight} ${l.size}px ${family}`, l.text)));

  const height = lines.reduce((sum, l) => sum + l.size * 1.3, 0);
  const top = canvas.height - pad - height;
  const shade = ctx.createLinearGradient(0, top - pad * 2.5, 0, canvas.height);
  shade.addColorStop(0, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(0,0,0,0.72)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, top - pad * 2.5, w, canvas.height);
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "top";
  let y = top;
  for (const l of lines) {
    // A long line is made smaller until it fits, never cut off.
    let size = l.size;
    ctx.font = `${l.weight} ${size}px ${family}`;
    const width = ctx.measureText(l.text).width;
    if (width > max) {
      size *= max / width;
      ctx.font = `${l.weight} ${size}px ${family}`;
    }
    ctx.fillText(l.text, pad, y);
    y += l.size * 1.3;
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.93));
  if (!blob) throw new Error("encode_failed");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `zyro-product-${job.id.slice(0, 8)}.jpg`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** A big tappable choice: an icon and a word. */
function IconTile({ icon, label, active, onClick }: { icon: string; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex min-h-24 flex-1 basis-32 flex-col items-center justify-center gap-1.5 rounded-2xl border-2 p-3 transition ${
        active ? "border-brand-light bg-brand/25 shadow-[0_0_18px_rgba(47,91,255,0.4)]" : "border-foreground/12 bg-foreground/5 hover:border-foreground/35"
      }`}
    >
      <span className="text-3xl" aria-hidden="true">
        {icon}
      </span>
      <span className="text-sm font-medium">{label}</span>
    </button>
  );
}

/** Admin test: one product photo → influencer → style → 4 photos → check against the real item → download. */
export function ProductStudio({ influencers, initialId }: { influencers: InfluencerSummary[]; initialId?: string }) {
  const w = useWords();
  const [front, setFront] = useState<Upload | null>(null);
  const [back, setBack] = useState<Upload | null>(null);
  const [detail, setDetail] = useState<Upload | null>(null);
  const [type, setType] = useState<ProductType>("clothing");
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [contact, setContact] = useState("");

  // Null: no person, for an object shown on its own.
  const [influencerId, setInfluencerId] = useState<string | null>((influencers.find((x) => x.id === initialId) ?? influencers[0])?.id ?? null);
  const [own, setOwn] = useState<Upload | null>(null);

  const [style, setStyle] = useState<ProductStyle>("studio");
  const [ratio, setRatio] = useState<ProductInput["ratio"]>("3:4");
  const [resolution, setResolution] = useState<ProductInput["resolution"]>("1k");
  const [quality, setQuality] = useState<ProductInput["quality"]>("high");

  const [cost, setCost] = useState<{ usdEach: number; creditsEach: number; creditsTotal: number } | null>(null);
  const [costNote, setCostNote] = useState<string | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const round = useRef(0);

  // Read after the first render, so the server's HTML and the browser's match.
  useEffect(() => {
    const timer = setTimeout(() => {
      setContact(readStored<string>(CONTACT_KEY, ""));
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const input: ProductInput = useMemo(() => {
    return {
      type,
      name,
      style,
      ratio,
      resolution,
      quality,
      front: front?.id ?? "",
      back: back?.id ?? null,
      detail: detail?.id ?? null,
      model: own ? { kind: "upload", id: own.id } : influencerId ? { kind: "influencer", id: influencerId } : null,
    };
  }, [type, name, style, ratio, resolution, quality, front, back, detail, own, influencerId]);
  const missing = validateProductInput(input);

  // The price follows the choices (debounced so typing doesn't spam Higgsfield).
  useEffect(() => {
    if (missing) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setCost(null);
      setCostNote("Working out the price…");
      const result = await productCostAction(input).catch(() => ({ ok: false as const, error: "Could not get the price." }));
      if (cancelled) return;
      setCost(result.ok ? result : null);
      setCostNote(result.ok ? null : result.error);
    }, 900);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [input, missing]);

  // Poll unfinished photos.
  const pendingKey = jobs.filter((j) => j.status === "pending").map((j) => j.id).slice(0, 12).join(",");
  useEffect(() => {
    if (!pendingKey) return;
    const timer = setInterval(async () => {
      const statuses = await posterStatusAction(pendingKey.split(",")).catch(() => []);
      setJobs((prev) =>
        prev.map((j) => {
          const s = statuses.find((x) => x.id === j.id);
          return s && s.status !== "pending" ? { ...j, status: s.status, url: s.url, error: s.error } : j;
        }),
      );
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [pendingKey]);

  async function start(from: ProductInput, original: string, shots: number[], title: string, note = "") {
    setBusy(true);
    setError(null);
    const result = await startProductAction(from, shots, note).catch(() => ({ ok: false as const, error: "Could not start." }));
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    const names = shotList(from.type, Boolean(from.back), Boolean(from.model));
    const failed = result.started.filter((s) => !s.id);
    if (failed.length) setError(`${failed.length} of ${shots.length} did not start. ${failed[0].error ?? ""}`);
    setJobs((prev) => [
      ...result.started
        .filter((s): s is typeof s & { id: string } => s.id !== null)
        .map((s) => ({ id: s.id, shot: s.shot, label: `${title} · ${names[s.shot].label}`, input: from, original, status: "pending" as const })),
      ...prev,
    ]);
    return failed.length < shots.length;
  }

  async function generate() {
    if (!front) return;
    const person = input.model?.kind === "influencer" ? influencers.find((x) => x.id === influencerId)?.name : null;
    const from = person ? ` · ${person}` : "";
    if (await start(input, front.preview, Array.from({ length: SHOTS }, (_, i) => i), `Set ${round.current + 1}${from}`)) round.current += 1;
  }

  const judge = (id: string, verdict: Job["verdict"]) => setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, verdict } : j)));
  const judged = jobs.filter((j) => j.verdict);
  const matches = judged.filter((j) => j.verdict === "match").length;

  return (
    <div className="space-y-5 pt-6">
      <div>
        <h1 className="text-2xl font-bold">{w("Бүтээгдэхүүний зураг", "Product Studio")} (test)</h1>
        <p className="text-sm text-foreground/60">
          {w("Зөвхөн админд. Зураг бүр Higgsfield дээр төлбөртэй; таны кредитээс хасахгүй.", "Admin only. Each photo is a real, paid Higgsfield generation; your credits are not charged.")}
        </p>
      </div>

      <Step n={1} title={w("Бүтээгдэхүүнээ оруул", "Add your product")}>
        <UploadSlot label={w("Нэг зураг хангалттай. Өдрийн гэрэлд, бүтнээр нь аваарай.", "One photo is enough. Take it in daylight with the whole item visible.")} upload={front} onChange={setFront} />
        <div className="flex gap-3">
          {PRODUCT_TYPES.map((t) => (
            <IconTile
              key={t.id}
              icon={t.icon}
              label={t.label}
              active={t.id === type}
              onClick={() => {
                setType(t.id);
                setStyle(PRODUCT_STYLES.find((s) => s.for === t.id)!.id);
              }}
            />
          ))}
        </div>
      </Step>

      <Step n={2} title={w("Хэн харуулах вэ?", "Who shows it?")}>
        <div className={`flex gap-3 overflow-x-auto pb-2 ${own ? "pointer-events-none opacity-40" : ""}`}>
          {influencers.map((x) => (
            <InfluencerTile key={x.id} influencer={x} active={x.id === influencerId} onClick={() => setInfluencerId(x.id)} />
          ))}
          {type === "object" && (
            <button type="button" aria-pressed={influencerId === null} onClick={() => setInfluencerId(null)} className="w-28 shrink-0 text-center">
              <span className={`flex aspect-square items-center justify-center rounded-2xl border-2 bg-foreground/5 text-3xl ${influencerId === null ? "border-brand-light" : "border-transparent hover:border-foreground/30"}`}>
                📦
              </span>
              <span className="mt-1.5 block text-xs font-medium">{w("Хүнгүй", "No person")}</span>
            </button>
          )}
          <Link href="/admin/influencer" className="w-28 shrink-0 text-center">
            <span className="flex aspect-square items-center justify-center rounded-2xl border-2 border-dashed border-foreground/30 text-3xl hover:border-foreground/60">+</span>
            <span className="mt-1.5 block text-xs font-medium">{w("Шинэ инфлүенсер", "New influencer")}</span>
          </Link>
        </div>
      </Step>

      <Step n={3} title={w("Хаана?", "Where?")}>
        <div className="flex flex-wrap gap-3">
          {PRODUCT_STYLES.filter((s) => s.for === type).map((s) => (
            <IconTile key={s.id} icon={s.icon} label={s.label} active={s.id === style} onClick={() => setStyle(s.id)} />
          ))}
        </div>
      </Step>

      <details className="glass-panel rounded-2xl p-5">
        <summary className="cursor-pointer text-sm font-medium text-foreground/75">
          {w("Нэмэлт тохиргоо (заавал биш)", "More options (not needed)")}
        </summary>
        <div className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <UploadSlot label={w("Ар тал", "Back")} upload={back} onChange={setBack} />
            <UploadSlot label={w("Ойрын зураг", "Close-up")} upload={detail} onChange={setDetail} />
            <UploadSlot label={w("Өөрийн моделийн зураг", "Photo of your own model")} upload={own} onChange={setOwn} />
          </div>
          <p className="text-xs text-foreground/50">
            {w("Ар тал, ойрын зураг нэмбэл илүү яг таарна. Зөвхөн зөвшөөрөл өгсөн хүний зургийг ашиглаарай.", "The back and a close-up make the result more accurate. Only use photos of people who agreed to it.")}
          </p>
          <label className="block text-sm">
            <span className="text-foreground/70">{w("Бүтээгдэхүүний нэр", "Product name")}</span>
            <input value={name} maxLength={80} placeholder="Улаан ноосон цамц" onChange={(e) => setName(e.target.value)} className={field} />
          </label>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            {(
              [
                ["Ratio", PRODUCT_RATIOS, ratio, setRatio],
                ["Size", PRODUCT_RESOLUTIONS, resolution, setResolution],
                ["Quality", PRODUCT_QUALITIES, quality, setQuality],
              ] as [string, readonly string[], string, (v: never) => void][]
            ).map(([title, options, value, set]) => (
              <div key={title} className="flex items-center gap-2">
                <span className="text-foreground/70">{title}</span>
                {options.map((o) => (
                  <Chip key={o} active={o === value} onClick={() => set(o as never)}>
                    {o}
                  </Chip>
                ))}
              </div>
            ))}
          </div>
        </div>
      </details>

      <section className="glass-panel space-y-3 rounded-2xl p-5">
        <div className="text-sm text-foreground/60">
          {missing ? (
            <p>{missing}</p>
          ) : cost ? (
            <p>
              <span className="text-2xl font-bold text-foreground">{cost.creditsTotal}</span> credits for {SHOTS} photos (what a customer
              would pay) · provider cost ≈ ${cost.usdEach.toFixed(3)} each
            </p>
          ) : (
            <>
              <p>{costNote}</p>
              {costNote && costNote !== "Working out the price…" && (
                <p className="text-xs">You can still generate. Check the real cost in your Higgsfield account.</p>
              )}
            </>
          )}
        </div>
        <button type="button" className="btn-primary w-full sm:w-auto" disabled={Boolean(missing) || busy} onClick={generate}>
          {jobs.length ? w(`Дахин ${SHOTS} зураг`, `Generate ${SHOTS} new photos`) : w(`${SHOTS} зураг бүтээх`, `Generate ${SHOTS} photos`)}
        </button>
        {error && <p className="text-sm text-red-400">{error}</p>}
      </section>

      {jobs.length > 0 && (
        <Step n={4} title={w("Жинхэнэтэй таарч байна уу?", "Does it match the real product?")}>
          <p className="text-sm text-foreground/60">
            Compare colour, pattern, buttons, logo and cut with your photo.{" "}
            {judged.length > 0 && (
              <strong className="text-foreground">
                {matches} of {judged.length} match ({Math.round((matches / judged.length) * 100)}%). Goal: at least 80%.
              </strong>
            )}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="text-foreground/70">{w("Зураг дээр бичих үнэ", "Price to write on the photo")}</span>
              <input value={price} maxLength={30} placeholder="89,000₮" onChange={(e) => setPrice(e.target.value)} className={field} />
            </label>
            <label className="block text-sm">
              <span className="text-foreground/70">{w("Дэлгүүр, утас", "Shop and phone")}</span>
              <input
                value={contact}
                maxLength={80}
                placeholder="Манай дэлгүүр · 9911 0000"
                onChange={(e) => {
                  setContact(e.target.value);
                  store(CONTACT_KEY, e.target.value);
                }}
                className={field}
              />
            </label>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            {jobs.map((j) => (
              <div key={j.id} className="space-y-2">
                <div
                  style={{ aspectRatio: j.input.ratio.replace(":", " / ") }}
                  className={`relative flex w-full items-center justify-center overflow-hidden rounded-xl border-2 bg-foreground/5 ${
                    j.verdict === "match" ? "border-emerald-400" : j.verdict === "wrong" ? "border-red-400" : "border-transparent"
                  }`}
                >
                  {j.status === "completed" && j.url ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element -- provider-hosted result */}
                      <img src={j.url} alt={j.label} className="h-full w-full object-cover" />
                      {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
                      <img src={j.original} alt="Your photo" className="absolute left-2 top-2 h-28 w-24 rounded-lg border border-white/70 object-cover" />
                    </>
                  ) : j.status === "failed" ? (
                    <span className="p-3 text-xs text-red-400">Failed{j.error ? `: ${j.error}` : ""}</span>
                  ) : (
                    <span className="animate-pulse text-xs text-foreground/50">Photographing…</span>
                  )}
                </div>
                <div className="text-xs text-foreground/60">{j.label}</div>
                {j.status === "completed" && (
                  <div className="flex flex-wrap gap-1.5">
                    <Chip active={j.verdict === "match"} onClick={() => judge(j.id, "match")}>
                      Matches
                    </Chip>
                    <Chip active={j.verdict === "wrong"} onClick={() => judge(j.id, "wrong")}>
                      Wrong
                    </Chip>
                    {j.url && (
                      <a href={j.url} target="_blank" rel="noreferrer" className="btn-glass btn-compact">
                        Open
                      </a>
                    )}
                    <a href={`/api/admin/poster/${j.id}`} className="btn-glass btn-compact">
                      Download
                    </a>
                    {(price.trim() || contact.trim()) && (
                      <button
                        type="button"
                        className="btn-glass btn-compact"
                        onClick={() => downloadWithPrice(j, price, contact).catch(() => setError("Could not make the version with the price."))}
                      >
                        Download with price
                      </button>
                    )}
                  </div>
                )}
                {(j.verdict === "wrong" || j.status === "failed") && (
                  <div className="space-y-2">
                    {j.verdict === "wrong" && (
                      <input
                        value={notes[j.id] ?? ""}
                        maxLength={MAX_NOTE}
                        placeholder="What is wrong? e.g. the buttons are gold, not black"
                        aria-label="What is wrong"
                        onChange={(e) => setNotes((n) => ({ ...n, [j.id]: e.target.value }))}
                        className={field}
                      />
                    )}
                    <button
                      type="button"
                      className="btn-glass btn-compact"
                      disabled={busy}
                      onClick={() => start(j.input, j.original, [j.shot], "Redo", notes[j.id] ?? "")}
                    >
                      Redo this photo (1 image)
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </Step>
      )}
    </div>
  );
}
