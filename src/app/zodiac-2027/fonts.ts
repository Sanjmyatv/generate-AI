import { Montserrat } from "next/font/google";

/** The poster's display face: bold geometric, with Cyrillic for Mongolian titles. */
export const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin", "cyrillic"],
  weight: ["600", "700", "800", "900"],
});
