import Image from "next/image";

/**
 * The zyro logo: the glass Z emblem and the ZYRO wordmark (684 x 168, transparent), or the emblem alone.
 * The wordmark is white with a glow; light mode shows the file with dark letters (.logo-dark / .logo-light in globals.css).
 */
export function Logo({ emblem = false, className = "" }: { emblem?: boolean; className?: string }) {
  if (emblem) return <Image src="/brand/z-emblem.png" alt="zyro" width={80} height={80} className={`block size-10 ${className}`} />;
  const size = { width: 684, height: 168 };
  return (
    <>
      <Image {...size} alt="zyro" src="/brand/zyro-logo.png" loading="eager" className={`logo-dark h-[30px] w-auto ${className}`} />
      <Image {...size} alt="zyro" src="/brand/zyro-logo-light.png" loading="eager" className={`logo-light h-[30px] w-auto ${className}`} />
    </>
  );
}
