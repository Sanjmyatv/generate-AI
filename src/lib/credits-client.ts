"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * The signed-in user's credit balance in the browser, shared by everything that shows it (the header, the generate
 * page), so a charge, a refund or a top-up shows everywhere without reloading the page.
 *
 * The server's balance is the only source: the browser never adds or subtracts on its own. A page render's balance
 * is used only until the first read from the server, because Next can re-show an old copy of a page (going back,
 * the router cache) whose balance is out of date. After a charge, a refund or a payment, `refreshCredits` reads the
 * exact figure; when several reads overlap, only the newest answer is kept.
 */
let value: number | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setCredits(next: number | null) {
  if (next === value) return;
  value = next;
  emit();
}

let latestRead = 0;

/** Reads the exact balance from the server. Safe to call often; failures leave the current value. */
export async function refreshCredits() {
  const read = ++latestRead;
  try {
    const res = await fetch("/api/credits", { cache: "no-store" });
    if (!res.ok || read !== latestRead) return;
    const data = (await res.json()) as { credits: number | null };
    if (read === latestRead && typeof data.credits === "number") setCredits(data.credits);
  } catch {
    /* offline: keep what we have */
  }
}

/** The live balance; `server` is the figure this render got from the server (null for guests). */
export function useLiveCredits(server: number | null) {
  useEffect(() => {
    if (server === null) {
      setCredits(null); // signed out
      return;
    }
    // A fresh page load has nothing yet: show the render's figure at once. Otherwise keep what we have, since this
    // render may be an old cached copy, and let the server settle it.
    if (value === null) setCredits(server);
    void refreshCredits();
  }, [server]);
  const live = useSyncExternalStore(subscribe, () => value, () => null);
  return server === null ? null : (live ?? server);
}

/** Keeps the balance exact while the tab is open: re-read whenever the visitor comes back to it. */
export function useCreditsOnFocus(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const onVisible = () => document.visibilityState === "visible" && void refreshCredits();
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled]);
}
