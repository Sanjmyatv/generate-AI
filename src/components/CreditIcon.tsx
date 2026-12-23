/** The credit mark: the glowing star tile shown next to every balance and price. Sized by its class, 1.25em by default. */
export function CreditIcon({ className = "size-[1.25em]", glow = false }: { className?: string; glow?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/credit.png"
      alt=""
      width={96}
      height={96}
      className={`inline-block flex-none align-[-0.24em] ${glow ? "drop-shadow-[0_0_9px_rgba(150,70,255,0.55)]" : ""} ${className}`}
    />
  );
}
