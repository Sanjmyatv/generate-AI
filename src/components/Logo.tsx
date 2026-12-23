import Image from "next/image";

/** The zyro logo: the glass Z emblem and the ZYRO wordmark in one picture (684 x 168, transparent), or the emblem alone. */
export function Logo({ emblem = false, className = "" }: { emblem?: boolean; className?: string }) {
  if (emblem) return <Image src="/brand/z-emblem.png" alt="zyro" width={80} height={80} className={`block size-10 ${className}`} />;
  return (
    <Image
      src="/brand/zyro-logo.png"
      alt="zyro"
      width={684}
      height={168}
      priority
      className={`block h-[30px] w-auto ${className}`}
    />
  );
}
