"use client";

import { useEffect } from "react";

const SENT_KEY = "zyro-visit-sent";
/** The page this module last reported, so a double-run effect (or a re-mount) does not report it twice. */
let reportedUrl: string | null = null;

/**
 * Tells the server where this visit came from: once per tab, and again whenever a tagged
 * link (?src=…) is opened, so each post's link gets credit. No third-party scripts.
 */
export function VisitTracker() {
  useEffect(() => {
    const { pathname, search } = window.location;
    if (reportedUrl === pathname + search) return;
    const tagged = /[?&](src|utm_source)=/.test(search);
    let sent = false;
    try {
      sent = sessionStorage.getItem(SENT_KEY) === "1";
    } catch {
      // Private mode without storage: send once per page load instead.
    }
    if (sent && !tagged) return;
    reportedUrl = pathname + search;
    try {
      sessionStorage.setItem(SENT_KEY, "1");
    } catch {}
    void fetch("/api/track", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: pathname, search, referrer: document.referrer }),
      keepalive: true,
    }).catch(() => {});
  }, []);
  return null;
}
