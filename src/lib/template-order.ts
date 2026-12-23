import type { Template } from "@/types";

export const VIDEO_EXT = /\.(mp4|webm|mov|m4v)(\?|#|$)/i;

/** The template's own shape ("9:16", "16:9", …); "auto" and anything unreadable fall back to 3:4. */
export function shapeOf(ratio: string) {
  const [w, h] = ratio.split(":").map(Number);
  return w > 0 && h > 0 ? { css: `${w} / ${h}`, wide: w > h, w, h } : { css: "3 / 4", wide: false, w: 3, h: 4 };
}

/**
 * The "Эрэлттэй" order: templates the admin added to Trending (in the order they were added), then the most used
 * ones, then the rest as they came (newest first).
 */
export function hotFirst<T extends Pick<Template, "id" | "trendingFeaturedAt">>(templates: T[], trendingIds: string[]): T[] {
  const chosen = templates
    .filter((t) => t.trendingFeaturedAt)
    .sort((a, b) => a.trendingFeaturedAt!.localeCompare(b.trendingFeaturedAt!));
  const used = trendingIds.flatMap((id) => templates.find((t) => t.id === id) ?? []);
  return [...new Set([...chosen, ...used, ...templates])];
}

/** How many grid rows a tile takes on the wall, where a row is a twentieth of a column's width; 1.2 rows are the gap. */
export function wallSpan(ratio: string) {
  const { w, h } = shapeOf(ratio);
  return Math.max(10, Math.round((h / w) * 20 + 1.2));
}
