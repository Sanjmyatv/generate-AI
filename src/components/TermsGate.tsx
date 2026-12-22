"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { signOutAction } from "@/app/actions/auth";
import { acceptTermsAction } from "@/app/actions/terms";
import { useT } from "@/components/I18nProvider";
import { REFUND_DAYS } from "@/lib/terms";

/**
 * Asks a signed-in person who has not agreed to the current terms to do so, once: right after signing up (Google,
 * Facebook or email alike), and again when the terms change. The terms and privacy pages stay readable without it.
 */
export function TermsGate({ version }: { version: string }) {
  const t = useT();
  const path = usePathname();
  const [checked, setChecked] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  if (path === "/terms" || path === "/privacy") return null;

  const accept = () =>
    startTransition(async () => {
      setFailed(false);
      try {
        await acceptTermsAction(version);
      } catch {
        setFailed(true);
      }
    });

  const link = "text-foreground underline underline-offset-2";
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="terms-title"
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/80 p-4 backdrop-blur-sm sm:items-center"
    >
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-line bg-secondary p-6">
        <h2 id="terms-title" className="text-xl font-semibold text-foreground">
          {t("terms.title")}
        </h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted marker:text-brand-light">
          <li>{t("terms.refund", { days: REFUND_DAYS })}</li>
          <li>{t("terms.ai")}</li>
          <li>{t("terms.photos")}</li>
          <li>{t("terms.age")}</li>
        </ul>
        <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-surface p-4 text-sm leading-relaxed text-foreground">
          <input
            type="checkbox"
            autoFocus
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            className="mt-0.5 size-5 shrink-0 accent-brand"
          />
          <span>
            {t("terms.agree.pre")}
            <Link href="/terms" target="_blank" className={link}>{t("terms.agree.terms")}</Link>
            {t("terms.agree.and")}
            <Link href="/privacy" target="_blank" className={link}>{t("terms.agree.privacy")}</Link>
            {t("terms.agree.post")}
          </span>
        </label>
        {failed && <p role="alert" className="mt-3 text-sm text-red-400">{t("qpay.err.connection")}</p>}
        <button type="button" disabled={!checked || pending} onClick={accept} className="btn-primary mt-5 w-full disabled:opacity-50">
          {pending ? t("email.wait") : t("terms.button")}
        </button>
        <form action={signOutAction}>
          <button className="mt-3 w-full text-sm text-muted hover:text-foreground">{t("terms.logout")}</button>
        </form>
      </div>
    </div>
  );
}
