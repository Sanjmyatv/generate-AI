"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  checkHiggsfieldAction,
  editPosterAction,
  type CheckRow,
  posterCostAction,
  posterStatusAction,
  startPostersAction,
} from "@/app/actions/poster-studio";
import {
  POSTER_CATEGORIES,
  POSTER_DIRECTIONS,
  POSTER_RATIOS,
  POSTER_RESOLUTIONS,
  POSTER_TEXT_FIELDS,
  type PosterCategory,
  type PosterDirection,
  type PosterInput,
  type PosterText,
} from "@/lib/poster-studio";

const field = "mt-1 w-full rounded-xl border border-foreground/30 bg-background px-3 py-2 text-sm";
const EMPTY_TEXT: PosterText = { business: "", headline: "", subheadline: "", price: "", date: "", contact: "" };
const POLL_MS = 4000;

interface Job {
  id: string;
  label: string;
  text: PosterText;
  ratio: PosterInput["ratio"];
  resolution: PosterInput["resolution"];
  status: "pending" | "completed" | "failed";
  url?: string;
  error?: string;
}

interface Upload {
  id: string;
  preview: string;
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="glass-panel space-y-3 rounded-2xl p-5">
      <h2 className="text-lg font-semibold">
        <span className="mr-2 text-foreground/40">{n}.</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`btn-compact ${active ? "btn-primary" : "btn-glass"}`}>
      {children}
    </button>
  );
}

function UploadSlot({
  label,
  upload,
  onChange,
}: {
  label: string;
  upload: Upload | null;
  onChange: (u: Upload | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body });
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok || !data.id) throw new Error(data.error ?? "upload_failed");
      onChange({ id: data.id, preview: URL.createObjectURL(file) });
    } catch (e) {
      setError(e instanceof Error && e.message === "invalid_image" ? "Use a JPG, PNG or WebP under 8 MB." : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="text-sm text-foreground/70">{label}</div>
      {upload ? (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
          <img src={upload.preview} alt="" className="h-20 w-20 rounded-lg object-cover" />
          <button type="button" className="btn-glass btn-compact" onClick={() => onChange(null)}>
            Remove
          </button>
        </div>
      ) : (
        <label className="btn-glass btn-compact inline-block cursor-pointer">
          {busy ? "Uploading…" : "Choose image"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            disabled={busy}
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </label>
      )}
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}

/** Admin test of the Poster Studio flow: category → text → photos → direction → price → 3 variations → edit → download. */
export function PosterStudio() {
  const [category, setCategory] = useState<PosterCategory>("cafe");
  const [text, setText] = useState<PosterText>(EMPTY_TEXT);
  const [logo, setLogo] = useState<Upload | null>(null);
  const [product, setProduct] = useState<Upload | null>(null);
  const [direction, setDirection] = useState<PosterDirection>("giant-type");
  const [styleRef, setStyleRef] = useState<Upload | null>(null);
  const [ratio, setRatio] = useState<PosterInput["ratio"]>("3:4");
  const [resolution, setResolution] = useState<PosterInput["resolution"]>("2k");

  const [cost, setCost] = useState<{ usdEach: number; creditsEach: number; creditsTotal: number } | null>(null);
  const [costNote, setCostNote] = useState<string | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [editText, setEditText] = useState<PosterText>(EMPTY_TEXT);
  const [colourNote, setColourNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const round = useRef(0);
  const [check, setCheck] = useState<CheckRow[] | null>(null);
  const [checking, setChecking] = useState(false);

  async function runCheck() {
    setChecking(true);
    setCheck(null);
    const rows = await checkHiggsfieldAction(product?.id ?? logo?.id ?? null).catch(() => [
      { label: "Check", ok: false, detail: "Could not run the check." },
    ]);
    setCheck(rows);
    setChecking(false);
  }

  const input: PosterInput = useMemo(
    () => ({
      category,
      direction,
      text,
      ratio,
      resolution,
      // Order matters: the prompt names them first, second, third in this order.
      uploadIds: [styleRef?.id, logo?.id, product?.id].filter((x): x is string => Boolean(x)),
      hasStyle: Boolean(styleRef),
      hasLogo: Boolean(logo),
      hasProduct: Boolean(product),
    }),
    [category, direction, text, ratio, resolution, styleRef, logo, product],
  );
  const ready = Boolean(text.business.trim() && text.headline.trim());

  // Step 6: the price follows the choices (debounced so typing doesn't spam Higgsfield).
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setCostNote("Working out the price…");
      const result = await posterCostAction(input).catch(() => ({ ok: false as const, error: "Could not get the price." }));
      if (cancelled) return;
      if (result.ok) {
        setCost(result);
        setCostNote(null);
      } else {
        setCost(null);
        setCostNote(result.error);
      }
    }, 900);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [input, ready]);

  // Poll unfinished posters.
  const pending = jobs.filter((j) => j.status === "pending").map((j) => j.id);
  const pendingKey = pending.join(",");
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

  async function generate() {
    setBusy(true);
    setError(null);
    const result = await startPostersAction(input).catch(() => ({ ok: false as const, error: "Could not start." }));
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    round.current += 1;
    const r = round.current;
    setJobs((prev) => [
      ...result.ids.map((id, i) => ({
        id,
        label: `Round ${r} · ${"ABC"[i]}`,
        text: { ...text },
        ratio,
        resolution,
        status: "pending" as const,
      })),
      ...prev,
    ]);
    setSelected(null);
  }

  function choose(job: Job) {
    setSelected(job.id);
    setEditText({ ...job.text });
    setColourNote("");
  }

  const chosen = jobs.find((j) => j.id === selected) ?? null;

  async function applyEdit() {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    const result = await editPosterAction({
      sourceId: chosen.id,
      before: chosen.text,
      after: editText,
      colourNote,
      ratio: chosen.ratio,
      resolution: chosen.resolution,
    }).catch(() => ({ ok: false as const, error: "Could not start the edit." }));
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setJobs((prev) => [
      {
        id: result.id,
        label: `Edit of ${chosen.label}`,
        text: { ...editText },
        ratio: chosen.ratio,
        resolution: chosen.resolution,
        status: "pending",
      },
      ...prev,
    ]);
    setSelected(null);
  }

  const aspect = (r: string) => r.replace(":", " / ");

  return (
    <div className="space-y-5">
      <Step n={2} title="Business category">
        <div className="flex flex-wrap gap-2">
          {POSTER_CATEGORIES.map((c) => (
            <Chip key={c.id} active={c.id === category} onClick={() => setCategory(c.id)}>
              {c.label}
            </Chip>
          ))}
        </div>
      </Step>

      <Step n={3} title="Poster information">
        <div className="grid gap-3 sm:grid-cols-2">
          {POSTER_TEXT_FIELDS.map((f) => (
            <label key={f.key} className="block text-sm">
              <span className="text-foreground/70">
                {f.label}
                {f.required ? " *" : ""}
              </span>
              <input
                value={text[f.key]}
                maxLength={120}
                placeholder={f.placeholder}
                onChange={(e) => setText((t) => ({ ...t, [f.key]: e.target.value }))}
                className={field}
              />
            </label>
          ))}
        </div>
        <p className="text-xs text-foreground/50">Leave a field empty to keep it off the poster.</p>
      </Step>

      <Step n={4} title="Logo and product photo (optional)">
        <div className="grid gap-4 sm:grid-cols-2">
          <UploadSlot label="Logo" upload={logo} onChange={setLogo} />
          <UploadSlot label="Product / hero photo" upload={product} onChange={setProduct} />
        </div>
        <p className="text-xs text-foreground/50">Without a product photo, the AI creates one that fits the business.</p>
      </Step>

      <Step n={5} title="Visual direction">
        <div className="grid gap-4 rounded-xl border border-foreground/15 p-4 sm:grid-cols-[auto_1fr] sm:items-center">
          <UploadSlot label="Style reference poster (optional)" upload={styleRef} onChange={setStyleRef} />
          <p className="text-xs text-foreground/60">
            Upload a poster whose design you love (from Pinterest, Behance…). The AI copies its design language (type, layout,
            palette, photo treatment) with your product and text, never its words or subject. With a reference, the recipes below
            are not used. For testing only: in the real product use posters you have the rights to.
          </p>
        </div>
        <div className={`grid gap-3 sm:grid-cols-3 ${styleRef ? "pointer-events-none opacity-40" : ""}`}>
          {POSTER_DIRECTIONS.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDirection(d.id)}
              className={`rounded-xl border p-4 text-left text-sm transition ${
                d.id === direction ? "border-[#5b8cff] bg-[#5b8cff]/10" : "border-foreground/20 hover:border-foreground/40"
              }`}
            >
              <div className="font-semibold">{d.label}</div>
              <div className="mt-1 text-xs text-foreground/60">{d.hint}</div>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-4 pt-1 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-foreground/70">Ratio</span>
            {POSTER_RATIOS.map((r) => (
              <Chip key={r} active={r === ratio} onClick={() => setRatio(r)}>
                {r}
              </Chip>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-foreground/70">Size</span>
            {POSTER_RESOLUTIONS.map((r) => (
              <Chip key={r} active={r === resolution} onClick={() => setResolution(r)}>
                {r.toUpperCase()}
              </Chip>
            ))}
          </div>
        </div>
      </Step>

      <Step n={6} title="Credit cost">
        {!ready ? (
          <p className="text-sm text-foreground/60">Enter the business name and headline to see the price.</p>
        ) : cost ? (
          <div className="text-sm">
            <p>
              <span className="text-2xl font-bold">{cost.creditsTotal}</span> credits for 3 posters ({cost.creditsEach} each) — what a
              customer would pay.
            </p>
            <p className="text-foreground/60">
              Provider cost ≈ ${cost.usdEach.toFixed(3)} per poster · Admin test: your credits are not charged.
            </p>
          </div>
        ) : (
          <div className="space-y-1 text-sm text-foreground/60">
            <p>{costNote}</p>
            {costNote && costNote !== "Working out the price…" && (
              <p className="text-xs">
                You can still generate. Higgsfield lists Marketing Studio images at $0.0126–$0.7219 each; the real cost shows in
                your Higgsfield requests.
              </p>
            )}
          </div>
        )}
      </Step>

      <Step n={7} title="Generate three variations">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-primary" disabled={!ready || busy} onClick={generate}>
            {jobs.length ? "Regenerate 3 new variations" : "Generate 3 posters"}
          </button>
          <span className="text-xs text-foreground/50">Model: Marketing Studio 2.5 Sunburst, High quality. About 1 minute.</span>
        </div>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <details className="rounded-xl border border-foreground/15 p-3 text-sm">
          <summary className="cursor-pointer text-foreground/70">Generation fails? Check Higgsfield</summary>
          <p className="mt-2 text-xs text-foreground/60">
            Sends 6 small test images (1K, mostly Low quality: roughly $0.10–0.50 in all), each changing one setting, and shows
            which one Higgsfield rejects. Upload a product photo first so the photo cases use it.
          </p>
          <button type="button" className="btn-glass btn-compact mt-2" disabled={checking} onClick={runCheck}>
            {checking ? "Checking… (up to a minute)" : "Run the check"}
          </button>
          {check && (
            <table className="mt-3 w-full text-xs">
              <tbody>
                {check.map((r) => (
                  <tr key={r.label} className="border-t border-foreground/10">
                    <td className="py-1.5 pr-2">{r.ok ? "✅" : "❌"}</td>
                    <td className="py-1.5 pr-2">{r.label}</td>
                    <td className="py-1.5 text-foreground/60">{r.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </details>
      </Step>

      {jobs.length > 0 && (
        <Step n={8} title="Choose your favourite">
          <div className="grid gap-4 sm:grid-cols-3">
            {jobs.map((j) => (
              <div key={j.id} className="space-y-2">
                <button
                  type="button"
                  disabled={j.status !== "completed"}
                  onClick={() => choose(j)}
                  style={{ aspectRatio: aspect(j.ratio) }}
                  className={`flex w-full items-center justify-center overflow-hidden rounded-xl border-2 bg-foreground/5 ${
                    j.id === selected ? "border-[#5b8cff]" : "border-transparent"
                  }`}
                >
                  {j.status === "completed" && j.url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- provider-hosted result
                    <img src={j.url} alt={j.label} className="h-full w-full object-cover" />
                  ) : j.status === "failed" ? (
                    <span className="p-3 text-xs text-red-400">Failed{j.error ? `: ${j.error}` : ""}</span>
                  ) : (
                    <span className="animate-pulse text-xs text-foreground/50">Designing…</span>
                  )}
                </button>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-foreground/60">{j.label}</span>
                  {j.status === "completed" && (
                    <span className="flex gap-1">
                      {/* Step 10 */}
                      <a href={`/api/admin/poster/${j.id}`} className="btn-glass btn-compact">
                        Download
                      </a>
                      {j.url && (
                        <a href={j.url} target="_blank" rel="noreferrer" className="btn-glass btn-compact">
                          Open
                        </a>
                      )}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
          {!chosen && jobs.some((j) => j.status === "completed") && (
            <p className="text-xs text-foreground/50">Click a poster to select it and edit its text or colours.</p>
          )}
        </Step>
      )}

      {chosen && (
        <Step n={9} title={`Edit text or colours · ${chosen.label}`}>
          <div className="grid gap-3 sm:grid-cols-2">
            {POSTER_TEXT_FIELDS.map((f) => (
              <label key={f.key} className="block text-sm">
                <span className="text-foreground/70">{f.label}</span>
                <input
                  value={editText[f.key]}
                  maxLength={120}
                  onChange={(e) => setEditText((t) => ({ ...t, [f.key]: e.target.value }))}
                  className={field}
                />
              </label>
            ))}
          </div>
          <label className="block text-sm">
            <span className="text-foreground/70">Colour change (optional)</span>
            <input
              value={colourNote}
              maxLength={300}
              placeholder="e.g. make the background dark green, keep the orange accent"
              onChange={(e) => setColourNote(e.target.value)}
              className={field}
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn-primary" disabled={busy} onClick={applyEdit}>
              Apply changes (1 poster)
            </button>
            <a href={`/api/admin/poster/${chosen.id}`} className="btn-glass">
              Download this one
            </a>
          </div>
        </Step>
      )}
    </div>
  );
}
