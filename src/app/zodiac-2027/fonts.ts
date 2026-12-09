import { Montserrat, Noto_Sans_Symbols } from "next/font/google";

/** The poster's display face: bold geometric, with Cyrillic for Mongolian titles. */
export const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin", "cyrillic"],
  weight: ["600", "700", "800", "900"],
});

/**
 * Text versions of the zodiac signs (♈–♓). Without a font that has them, phones (iPhones above all) fall back to the
 * purple emoji, even when asked for text; with this font listed first they draw as plain gold glyphs, like on desktop.
 */
export const zodiacSymbols = Noto_Sans_Symbols({
  variable: "--font-zodiac-symbols",
  subsets: ["symbols"],
  weight: ["400", "700"],
});
