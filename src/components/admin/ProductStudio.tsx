"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { posterStatusAction } from "@/app/actions/poster-studio";
import { createModelAction, productCostAction, saveModelAction, startProductAction } from "@/app/actions/product-studio";
import { Chip, Step, UploadSlot, type Upload } from "@/components/admin/studio-ui";
import {
  MAX_NOTE,
  MODEL_MAKERS,
  MODEL_PRESETS,
  PRODUCT_QUALITIES,
  PRODUCT_RATIOS,
  PRODUCT_RESOLUTIONS,
  PRODUCT_STYLES,
  PRODUCT_TYPES,
  shotList,
  SHOTS,
  validateProductInput,
  type ModelMaker,
  type ModelPreset,
  type ProductInput,
  type ProductStyle,
  type ProductType,
} from "@/lib/product-studio";

const field = "mt-1 w-full rounded-xl border border-foreground/30 bg-background px-3 py-2 text-sm";
const POLL_MS = 4000;
/** This browser remembers which ready-made models were already created, and the shop's contact line. */
const MODELS_KEY = "zyro-product-models";
const CONTACT_KEY = "zyro-product-contact";

type SavedModels = Record<string, { assetId: string; url: string } | undefined>;
/** Each maker has its own saved picture of a model, so the two can be compared. Sunburst's came first and has the plain key. */
const modelKey = (preset: ModelPreset, maker: ModelMaker) => (maker === "sunburst" ? preset : `${maker}:${preset}`);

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

/** Admin test: product photo → type → model → style → details → 4 photos → check against the real item → download. */
export function ProductStudio() {
  const [front, setFront] = useState<Upload | null>(null);
  const [back, setBack] = useState<Upload | null>(null);
  const [detail, setDetail] = useState<Upload | null>(null);
  const [type, setType] = useState<ProductType>("clothing");
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [contact, setContact] = useState("");

  const [preset, setPreset] = useState<ModelPreset>("w20");
  const [maker, setMaker] = useState<ModelMaker>("influencer");
  const [own, setOwn] = useState<Upload | null>(null);
  const [saved, setSaved] = useState<SavedModels>({});
  const [creating, setCreating] = useState<{ key: string; taskId: string } | null>(null);
  const [modelError, setModelError] = useState<string | null>(null);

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
      setSaved(readStored<SavedModels>(MODELS_KEY, {}));
      setContact(readStored<string>(CONTACT_KEY, ""));
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const input: ProductInput = useMemo(() => {
    const ready = saved[modelKey(preset, maker)];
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
      model: type !== "clothing" ? null : own ? { kind: "upload", id: own.id } : ready ? { kind: "asset", id: ready.assetId } : null,
    };
  }, [type, name, style, ratio, resolution, quality, front, back, detail, own, saved, preset, maker]);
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

  // A ready-made model being created: when its picture is finished it is saved for good.
  useEffect(() => {
    if (!creating) return;
    let cancelled = false;
    let checking = false;
    const timer = setInterval(async () => {
      if (checking) return;
      checking = true;
      const [s] = await posterStatusAction([creating.taskId]).catch(() => []);
      if (!cancelled && s?.status === "failed") {
        setModelError(`The model failed${s.error ? `: ${s.error}` : "."}`);
        setCreating(null);
      } else if (!cancelled && s?.status === "completed") {
        const result = await saveModelAction(creating.taskId).catch(() => ({ ok: false as const, error: "Could not save the model." }));
        if (!cancelled) {
          if (result.ok) {
            setSaved((prev) => {
              const next = { ...prev, [creating.key]: { assetId: result.assetId, url: result.url } };
              store(MODELS_KEY, next);
              return next;
            });
          } else setModelError(result.error);
          setCreating(null);
        }
      }
      checking = false;
    }, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [creating]);

  const madeBy = MODEL_MAKERS.find((m) => m.id === maker)!;

  async function createModel() {
    setModelError(null);
    setBusy(true);
    const result = await createModelAction(preset, maker).catch(() => ({ ok: false as const, error: "Could not create the model." }));
    setBusy(false);
    if (result.ok) setCreating({ key: modelKey(preset, maker), taskId: result.id });
    else setModelError(result.error);
  }

  async function start(from: ProductInput, original: string, shots: number[], title: string, note = "") {
    setBusy(true);
    setError(null);
    const result = await startProductAction(from, shots, note).catch(() => ({ ok: false as const, error: "Could not start." }));
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    const names = shotList(from.type, Boolean(from.back));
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
    // The label says which maker the model came from, for comparing two sets side by side.
    const from = input.model?.kind === "asset" ? ` · ${madeBy.label}` : "";
    if (await start(input, front.preview, Array.from({ length: SHOTS }, (_, i) => i), `Set ${round.current + 1}${from}`)) round.current += 1;
  }

  const judge = (id: string, verdict: Job["verdict"]) => setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, verdict } : j)));
  const judged = jobs.filter((j) => j.verdict);
  const matches = judged.filter((j) => j.verdict === "match").length;
  const savedModel = saved[modelKey(preset, maker)];

  return (
    <div className="space-y-5">
      <Step n={1} title="Product photos">
        <div className="grid gap-4 sm:grid-cols-3">
          <UploadSlot label="Front *" upload={front} onChange={setFront} />
          <UploadSlot label="Back (optional)" upload={back} onChange={setBack} />
          <UploadSlot label="Close-up (optional)" upload={detail} onChange={setDetail} />
        </div>
        <p className="text-xs text-foreground/50">
          Lay the item flat or hang it up in daylight. The back and a close-up of the fabric or logo make the result more accurate.
        </p>
      </Step>

      <Step n={2} title="What is it?">
        <div className="flex flex-wrap gap-2">
          {PRODUCT_TYPES.map((t) => (
            <Chip
              key={t.id}
              active={t.id === type}
              onClick={() => {
                setType(t.id);
                setStyle(PRODUCT_STYLES.find((s) => s.for === t.id)!.id);
              }}
            >
              {t.label}
            </Chip>
          ))}
        </div>
        <p className="text-xs text-foreground/50">{PRODUCT_TYPES.find((t) => t.id === type)!.hint}</p>
        <label className="block text-sm">
          <span className="text-foreground/70">Product name *</span>
          <input value={name} maxLength={80} placeholder="Улаан ноосон цамц" onChange={(e) => setName(e.target.value)} className={field} />
        </label>
      </Step>

      {type === "clothing" && (
        <Step n={3} title="Model">
          <div className={`flex flex-wrap gap-2 ${own ? "pointer-events-none opacity-40" : ""}`}>
            {MODEL_PRESETS.map((m) => (
              <Chip key={m.id} active={m.id === preset} onClick={() => setPreset(m.id)}>
                {m.label}
                {saved[modelKey(m.id, maker)] ? " ✓" : ""}
              </Chip>
            ))}
          </div>
          {!own && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-foreground/70">Made with</span>
              {MODEL_MAKERS.map((m) => (
                <Chip key={m.id} active={m.id === maker} onClick={() => setMaker(m.id)}>
                  {m.label}
                </Chip>
              ))}
            </div>
          )}
          {!own && (
            <div className="flex flex-wrap items-center gap-4">
              {savedModel && (
                // eslint-disable-next-line @next/next/no-img-element -- our own asset
                <img src={savedModel.url} alt="Selected model" className="h-40 rounded-xl object-cover" />
              )}
              <div className="space-y-2">
                <button type="button" className={savedModel ? "btn-glass btn-compact" : "btn-primary"} disabled={busy || creating !== null} onClick={createModel}>
                  {creating ? "Creating… (about 1 minute)" : savedModel ? `Make a different face (${madeBy.price})` : `Create this model (${madeBy.price})`}
                </button>
                <p className="max-w-sm text-xs text-foreground/50">
                  Created once and saved in this browser, so all four photos show the same person.
                </p>
              </div>
            </div>
          )}
          {modelError && <p className="text-sm text-red-400">{modelError}</p>}
          <div className="border-t border-foreground/10 pt-3">
            <UploadSlot label="Or use your own model: a full-body photo or a character sheet" upload={own} onChange={setOwn} />
            <p className="mt-1 text-xs text-foreground/50">Only use photos of people who agreed to it.</p>
          </div>
        </Step>
      )}

      <Step n={type === "clothing" ? 4 : 3} title="Style">
        <div className="flex flex-wrap gap-2">
          {PRODUCT_STYLES.filter((s) => s.for === type).map((s) => (
            <Chip key={s.id} active={s.id === style} onClick={() => setStyle(s.id)}>
              {s.label}
            </Chip>
          ))}
        </div>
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
      </Step>

      <Step n={type === "clothing" ? 5 : 4} title="Price and contact (optional)">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="text-foreground/70">Price</span>
            <input value={price} maxLength={30} placeholder="89,000₮" onChange={(e) => setPrice(e.target.value)} className={field} />
          </label>
          <label className="block text-sm">
            <span className="text-foreground/70">Shop and phone</span>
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
        <p className="text-xs text-foreground/50">Never sent to the AI. zyro writes it on the finished photo with a real font, so it is always spelled right.</p>
      </Step>

      <Step n={type === "clothing" ? 6 : 5} title={`Generate ${SHOTS} photos`}>
        <div className="text-sm text-foreground/60">
          {missing === "Choose a model." ? (
            // Picking a ready-made model is not enough: its picture has to be made once first.
            <div className="space-y-2">
              <p>
                {creating
                  ? "Your model is being created. This button turns on when it is ready (about 1 minute)."
                  : "One step left: this model has no picture yet. Create it once, then you can generate."}
              </p>
              {!creating && (
                <button type="button" className="btn-primary" disabled={busy} onClick={createModel}>
                  Create this model ({madeBy.price})
                </button>
              )}
              {modelError && <p className="text-red-400">{modelError}</p>}
            </div>
          ) : missing ? (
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
        <button type="button" className="btn-primary" disabled={Boolean(missing) || busy} onClick={generate}>
          {jobs.length ? `Generate ${SHOTS} new photos` : `Generate ${SHOTS} photos`}
        </button>
        {error && <p className="text-sm text-red-400">{error}</p>}
      </Step>

      {jobs.length > 0 && (
        <Step n={type === "clothing" ? 7 : 6} title="Does it match the real product?">
          <p className="text-sm text-foreground/60">
            Compare colour, pattern, buttons, logo and cut with your photo.{" "}
            {judged.length > 0 && (
              <strong className="text-foreground">
                {matches} of {judged.length} match ({Math.round((matches / judged.length) * 100)}%). Goal: at least 80%.
              </strong>
            )}
          </p>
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
