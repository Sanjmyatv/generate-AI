/** Dark is the default; light is the visitor's choice, kept in a cookie so the server draws the page in it right away. */
export type Theme = "dark" | "light";

export const THEME_COOKIE = "theme";

/** The colour of the phone browser's own bars: the page background in each mode. */
export const THEME_COLOR: Record<Theme, string> = { dark: "#05060f", light: "#f6f8fd" };

export const themeOf = (saved: string | undefined): Theme => (saved === "light" ? "light" : "dark");
