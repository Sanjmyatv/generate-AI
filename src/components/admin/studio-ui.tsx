"use client";

/** Pieces shared by the admin studios (Poster Studio, Product Studio). */
import { useState } from "react";
import { prepareImage } from "@/lib/image-client";

const MAX_BYTES = 8 * 1024 * 1024;
const PREPARE = { maxSide: 2560, quality: 0.93, videoLimits: false } as const;

export interface Upload {
  id: string;
  preview: string;
}

export function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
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

export function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`btn-compact ${active ? "btn-primary" : "btn-glass"}`}>
      {children}
    </button>
  );
}

export function UploadSlot({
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
      // Phone originals are often over the 8 MB limit: photos are made smaller here. A PNG or WebP that fits is sent
      // untouched, so a logo keeps its transparent background.
      const blob = file.type === "image/jpeg" || file.size > MAX_BYTES ? await prepareImage(file, PREPARE) : file;
      body.append("file", blob, file.name);
      const res = await fetch("/api/uploads", { method: "POST", body });
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok || !data.id) throw new Error(data.error ?? "upload_failed");
      onChange({ id: data.id, preview: URL.createObjectURL(file) });
    } catch (e) {
      setError(e instanceof Error && e.message === "rate_limited" ? "Too many uploads this hour (20). Try again later." : "Could not use this image. Try a JPG, PNG or WebP.");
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
