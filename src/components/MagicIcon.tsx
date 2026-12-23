/** The AI sparkle on "make" buttons: one big star and two small ones, which turn and twinkle when the button is hovered. */
export function MagicIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={`magic-icon size-[19px] flex-none overflow-visible ${className}`}>
      <path d="M10 4c.9 5.2 2.800 7.100 8 8-5.200.9-7.100 2.800-8 8-.9-5.200-2.800-7.100-8-8 5.200-.9 7.100-2.800 8-8z" />
      <path d="M19 2c.3 2 1 2.700 3 3-2 .3-2.700 1-3 3-.3-2-1-2.700-3-3 2-.3 2.700-1 3-3z" />
      <path d="M19.500 16.500c.2 1.400.7 1.900 2 2.100-1.300.2-1.800.7-2 2.100-.2-1.400-.7-1.900-2-2.100 1.300-.2 1.800-.7 2-2.100z" />
    </svg>
  );
}
