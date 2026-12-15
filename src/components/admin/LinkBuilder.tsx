"use client";

import { useMemo, useState } from "react";

const field = "mt-1 w-full rounded-xl border border-foreground/30 bg-background px-3 py-2 text-sm";

const clean = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

/** Builds a tagged link to a page or template, so each post's visits, sign-ups and sales show up under its own name. */
export function LinkBuilder({ baseUrl, pages }: { baseUrl: string; pages: { path: string; label: string }[] }) {
  const [path, setPath] = useState(pages[0]?.path ?? "/");
  const [tag, setTag] = useState("");
  const [copied, setCopied] = useState(false);
  const src = clean(tag);
  const url = useMemo(() => `${baseUrl}${path}${src ? `?src=${src}` : ""}`, [baseUrl, path, src]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="text-foreground/70">Page the link opens</span>
          <select value={path} onChange={(e) => setPath(e.target.value)} className={field}>
            {pages.map((p) => (
              <option key={p.path} value={p.path}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="text-foreground/70">Name for this post (e.g. tiktok-horse-1, fb-zodiac-ad)</span>
          <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="tiktok-horse-1" className={field} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded-lg bg-foreground/5 px-3 py-2 text-sm">{url}</code>
        <button type="button" onClick={copy} disabled={!src} className="btn-primary btn-compact disabled:opacity-50">
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>
      {!src && <p className="text-xs text-foreground/50">Type a name to get a trackable link. Use a new name for every post or ad.</p>}
    </div>
  );
}
