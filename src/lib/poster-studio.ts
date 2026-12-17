/**
 * Poster Studio (admin test): the choices a business owner makes and the prompts they turn into.
 * The posters are rendered by Higgsfield Marketing Studio Image 2.5 Sunburst.
 */

export const POSTER_CATEGORIES = [
  { id: "cafe", label: "Кафе, ресторан", en: "café or restaurant", photo: "food or drink" },
  { id: "beauty", label: "Гоо сайхан, салон", en: "beauty salon", photo: "beauty product or salon service" },
  { id: "fashion", label: "Хувцасны дэлгүүр", en: "clothing store", photo: "clothing item or outfit" },
  { id: "event", label: "Арга хэмжээ, концерт", en: "event or concert", photo: "performer or venue" },
  { id: "education", label: "Сургалт, курс", en: "school or training course", photo: "teacher, classroom or study scene" },
  { id: "shop", label: "Дэлгүүр, бүтээгдэхүүн", en: "retail shop", photo: "product" },
  { id: "other", label: "Бусад", en: "local business", photo: "product or scene" },
] as const;
export type PosterCategory = (typeof POSTER_CATEGORIES)[number]["id"];

export const POSTER_DIRECTIONS = [
  {
    id: "editorial",
    label: "Тансаг сэтгүүл",
    hint: "Editorial luxury: serif type, warm deep tones, magazine feel",
    style:
      "high-end editorial magazine poster. Deep, rich palette drawn from the product with one restrained accent colour. " +
      "Refined high-contrast serif display type, generous negative space, a strict grid with clear margins, subtle paper grain, " +
      "small caption details such as an issue number and a thin rule. Studio photography with soft directional light.",
  },
  {
    id: "bold",
    label: "Тод, орчин үеийн",
    hint: "Bold modern: huge type, strong colour blocks, Swiss grid",
    style:
      "bold modern Swiss-style poster. Two or three flat, confident colours in large blocks, an oversized grotesque sans-serif headline " +
      "that runs edge to edge, tight asymmetric grid, crisp cut-out product photo with a hard shadow, small precise info set in the same sans-serif.",
  },
  {
    id: "minimal",
    label: "Цэвэр минимал",
    hint: "Minimal clean: lots of white space, thin type, calm",
    style:
      "minimal premium poster. Off-white or very light background, one soft accent colour from the product, thin elegant sans-serif type, " +
      "a lot of empty space, a single centred focal point, everything aligned to a quiet grid. Calm, expensive, Scandinavian-Japanese feel.",
  },
] as const;
export type PosterDirection = (typeof POSTER_DIRECTIONS)[number]["id"];

/** The three variations differ by layout; the direction and text stay the same. */
export const POSTER_LAYOUTS = [
  "Layout: the hero photo large and centred in the lower two-thirds; the headline set very large across the top.",
  "Layout: asymmetric. The hero photo on the right half, cropped by the edge; the headline stacked on the left; the details in a small column at the bottom left.",
  "Layout: full-bleed hero photo; the headline overlaid at the top; the details in a clean band along the bottom.",
] as const;

export const POSTER_RATIOS = ["3:4", "1:1", "9:16", "4:3"] as const;
export const POSTER_RESOLUTIONS = ["1k", "2k"] as const;

export interface PosterText {
  business: string;
  headline: string;
  subheadline: string;
  price: string;
  date: string;
  contact: string;
}

export const POSTER_TEXT_FIELDS: { key: keyof PosterText; label: string; placeholder: string; required?: boolean }[] = [
  { key: "business", label: "Бизнесийн нэр", placeholder: "Talkh & Coffee", required: true },
  { key: "headline", label: "Гол гарчиг", placeholder: "ШИНЭ АМТ", required: true },
  { key: "subheadline", label: "Бүтээгдэхүүн / дэд гарчиг", placeholder: "Чацарганатай латте" },
  { key: "price", label: "Үнэ", placeholder: "8,900₮" },
  { key: "date", label: "Огноо", placeholder: "12 сарын 20-ноос эхлэн" },
  { key: "contact", label: "Холбоо барих / хаяг", placeholder: "9911-2233 · Сүхбаатар дүүрэг" },
];

export interface PosterInput {
  category: PosterCategory;
  direction: PosterDirection;
  text: PosterText;
  ratio: (typeof POSTER_RATIOS)[number];
  resolution: (typeof POSTER_RESOLUTIONS)[number];
  /** 0–2 uploads: a logo and/or a product photo. */
  uploadIds: string[];
  hasLogo: boolean;
  hasProduct: boolean;
}

const MAX_TEXT = 120;
const TEXT_LABELS: Record<keyof PosterText, string> = {
  business: "Brand name, small at the top",
  headline: "Headline",
  subheadline: "Sub-headline",
  price: "Price",
  date: "Date",
  contact: "Footer",
};

/** Checks the client's input; returns an error message or null. */
export function validatePosterInput(input: PosterInput): string | null {
  if (!POSTER_CATEGORIES.some((c) => c.id === input.category)) return "Choose a business category.";
  if (!POSTER_DIRECTIONS.some((d) => d.id === input.direction)) return "Choose a visual direction.";
  if (!POSTER_RATIOS.includes(input.ratio)) return "Choose a ratio.";
  if (!POSTER_RESOLUTIONS.includes(input.resolution)) return "Choose a size.";
  for (const f of POSTER_TEXT_FIELDS) {
    const v = input.text?.[f.key];
    if (typeof v !== "string" || v.length > MAX_TEXT) return `${f.label}: up to ${MAX_TEXT} characters.`;
    if (f.required && !v.trim()) return `${f.label}: required.`;
  }
  if (!Array.isArray(input.uploadIds) || input.uploadIds.length > 2 || !input.uploadIds.every((u) => typeof u === "string")) {
    return "Upload at most a logo and a product photo.";
  }
  if (input.uploadIds.length !== Number(Boolean(input.hasLogo)) + Number(Boolean(input.hasProduct))) return "Re-upload the photos.";
  return null;
}

function textLines(text: PosterText) {
  return POSTER_TEXT_FIELDS.filter((f) => text[f.key].trim()).map((f) => `${TEXT_LABELS[f.key]}: "${text[f.key].trim()}"`);
}

/** Which reference image is which, in upload order (logo first, then product). */
function referenceLines(input: PosterInput, category: (typeof POSTER_CATEGORIES)[number]) {
  const lines: string[] = [];
  let n = 1;
  const ord = (i: number) => ["first", "second"][i - 1];
  if (input.hasLogo) lines.push(`The ${ord(n++)} reference image is the brand logo: place it small and crisp, unchanged.`);
  if (input.hasProduct) {
    lines.push(
      `The ${ord(n++)} reference image is the hero ${category.photo}: keep its real shape, colours and details, ` +
        "and re-light it as a professional studio photograph.",
    );
  } else {
    lines.push(`Create a beautiful, realistic hero photograph of a ${category.photo} that suits the business.`);
  }
  return lines;
}

export function posterPrompt(input: PosterInput, variation: number) {
  const category = POSTER_CATEGORIES.find((c) => c.id === input.category)!;
  const direction = POSTER_DIRECTIONS.find((d) => d.id === input.direction)!;
  return [
    `Design a professional, high-end printed poster for a ${category.en}, as a senior graphic designer would.`,
    ...referenceLines(input, category),
    `Style: ${direction.style}`,
    POSTER_LAYOUTS[variation % POSTER_LAYOUTS.length],
    "Typeset EXACTLY these texts (Mongolian Cyrillic where written so), spelled exactly as written, and no other words:",
    ...textLines(input.text),
    "Clear typographic hierarchy: the headline dominates, the details are small and quiet.",
    "No fake text, no lorem ipsum, no watermark. Avoid the typical AI look: no glow, no plastic sheen, no oversaturation, no clutter.",
  ].join("\n");
}

/** Prompt for step 9: change only the listed things on an existing poster (passed as the first reference image). */
export function posterEditPrompt(before: PosterText, after: PosterText, colourNote: string) {
  const changes: string[] = [];
  for (const f of POSTER_TEXT_FIELDS) {
    const a = before[f.key].trim();
    const b = after[f.key].trim();
    if (a === b) continue;
    if (!b) changes.push(`Remove the ${TEXT_LABELS[f.key].toLowerCase()} "${a}".`);
    else if (!a) changes.push(`Add the ${TEXT_LABELS[f.key].toLowerCase()} "${b}", set in the poster's existing typography.`);
    else changes.push(`Replace the text "${a}" with "${b}", same font, size and position.`);
  }
  if (colourNote.trim()) changes.push(`Colours: ${colourNote.trim()}`);
  if (!changes.length) return null;
  return [
    "The first reference image is a finished poster. Recreate it exactly: same layout, photo, typography, spacing and style.",
    "Change only the following, and spell all text exactly as written:",
    ...changes,
    "Everything else must stay identical. No new elements, no watermark.",
  ].join("\n");
}
