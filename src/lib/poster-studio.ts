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

/**
 * Design recipes: concrete moves a designer would make, not adjectives (adjectives give generic AI results).
 * Each has three compositions; the three variations use one each.
 */
export const POSTER_DIRECTIONS = [
  {
    id: "giant-type",
    label: "Том үсэг + зураг",
    hint: "Giant type is the image; the cut-out product overlaps the letters",
    style:
      "A typographic poster where the type IS the image. The headline is set in an ultra-condensed, heavy display typeface, " +
      "so large it fills about 70% of the poster height, tightly leaded, letters nearly touching the edges. The product is cut out " +
      "cleanly and placed IN FRONT of the letters, overlapping and hiding parts of them, which creates depth. The product photo is " +
      "high-contrast black and white. Palette: a flat light-grey or off-white background, the headline in ONE strong spot colour " +
      "(bold red, orange or a colour taken from the product), everything else black. Supporting info is tiny, in a small bold " +
      "grotesque: a neat row of short columns across the top and a short text block in a bottom corner.",
    compositions: [
      "The headline stacked on two or three lines across the full width; the product rises from the bottom edge and overlaps the lower lines.",
      "The headline runs vertically, rotated 90 degrees, up the left side at full height; the product is large on the right and overlaps it.",
      "The headline on two huge lines; the product sits in the middle and breaks through the letters, its top reaching above the type.",
    ],
  },
  {
    id: "magazine",
    label: "Сэтгүүлийн нүүр",
    hint: "A premium magazine cover: big serif masthead, editorial product shot",
    style:
      "A premium magazine cover. The business name is the masthead across the full width at the top, in a large high-contrast " +
      "serif. The product is shot like an editorial studio photograph, cut out on a solid, rich background colour chosen to complement " +
      "it. The headline is the main cover line; the other info are small cover lines in a clean sans-serif aligned to one margin. " +
      "A small issue-style detail (date or number) beside the masthead. No barcode.",
    compositions: [
      "The product large and centred, its top overlapping the bottom of the masthead.",
      "The product off-centre to the right and cropped by the bottom edge; the cover lines stacked down the left margin.",
      "A tight close-up of the product filling most of the cover; the masthead sits partly behind it.",
    ],
  },
  {
    id: "swiss",
    label: "Швейцар загвар",
    hint: "Strict grid, one bold colour, huge headline vs tiny info",
    style:
      "An International Typographic Style (Swiss) poster. A strict grid, flush-left ragged-right text, one neo-grotesque typeface in " +
      "two or three weights, extreme contrast between a huge headline and tiny info. A flat background in one bold colour, simple " +
      "geometric shapes (a circle or bars) as structure, the product cut out and placed precisely on the grid. Disciplined empty space.",
    compositions: [
      "The headline huge in the top-left; the product in the bottom-right; the info in a narrow column on the left.",
      "A large circle behind the product in the upper half; the headline across the bottom.",
      "The product fills the left half; a text column on the right with the headline set big at its top.",
    ],
  },
  {
    id: "collage",
    label: "Коллаж",
    hint: "Cut-paper collage, halftone, risograph feel",
    style:
      "A contemporary cut-paper collage poster. The product is cut out with a slightly rough white paper edge and combined with two or " +
      "three related cut-outs (ingredients, a hand, a texture), torn paper shapes, halftone dots and a few hand-drawn marks. A chunky " +
      "display headline, partly overlapped by the cut-outs. A limited palette of three colours with a risograph print feel.",
    compositions: [
      "The product in the centre surrounded by the cut-outs; the headline across the top, overlapped by them.",
      "The cut-outs stacked diagonally from the bottom-left to the top-right; the headline along the bottom.",
      "One oversized cut-out of the product with small elements around its edge; the headline set inside a torn paper strip.",
    ],
  },
  {
    id: "minimal",
    label: "Цэвэр минимал",
    hint: "Quiet luxury: lots of space, one small product, fine type",
    style:
      "A quiet-luxury minimal poster. A warm off-white background with a subtle paper texture, the product cut out and fairly SMALL " +
      "with a soft natural shadow, about 70% empty space. Fine, widely letter-spaced type, the headline in an elegant light serif; " +
      "everything aligned to a precise, quiet grid. One muted accent colour taken from the product.",
    compositions: [
      "The product small, just below the centre; the headline small and centred above it; the info at the very bottom.",
      "The product in the lower-right corner; the headline top-left; a thin rule and the info in the lower-left.",
      "The product centred in the upper half; the headline and info in one neat block at the bottom.",
    ],
  },
] as const;
export type PosterDirection = (typeof POSTER_DIRECTIONS)[number]["id"];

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
  /** 0–3 uploads, in this order: a style reference poster, a logo, a product photo. */
  uploadIds: string[];
  /** A poster whose design language to copy; when set it replaces the recipe. */
  hasStyle: boolean;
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
  if (!Array.isArray(input.uploadIds) || input.uploadIds.length > 3 || !input.uploadIds.every((u) => typeof u === "string")) {
    return "Upload at most a style reference, a logo and a product photo.";
  }
  const expected = [input.hasStyle, input.hasLogo, input.hasProduct].filter(Boolean).length;
  if (input.uploadIds.length !== expected) return "Re-upload the images.";
  return null;
}

function textLines(text: PosterText) {
  return POSTER_TEXT_FIELDS.filter((f) => text[f.key].trim()).map((f) => `${TEXT_LABELS[f.key]}: "${text[f.key].trim()}"`);
}

/** With a style reference, the three variations range from close to the reference to freer. */
const STYLE_COMPOSITIONS = [
  "Follow the style reference's layout closely: the same placement of type and image, the same proportions.",
  "Keep the style reference's design language but use a different composition of type and image.",
  "Push the style reference's idea further: bolder scale contrast and a more surprising composition, same design language.",
] as const;

const ORDINALS = ["first", "second", "third"];

/** Which reference image is which, in upload order (style reference, logo, product). */
function referenceLines(input: PosterInput, category: (typeof POSTER_CATEGORIES)[number]) {
  const lines: string[] = [];
  let n = 0;
  if (input.hasStyle) {
    lines.push(
      `The ${ORDINALS[n++]} reference image is a STYLE REFERENCE only. Copy its design language: typeface style and scale, ` +
        "layout structure, how type and image interact, palette logic, photo treatment, grid and small details. " +
        "Copy NONE of its words, subject, people, animals or objects.",
    );
  }
  if (input.hasLogo) lines.push(`The ${ORDINALS[n++]} reference image is the brand logo: place it small and crisp, unchanged.`);
  if (input.hasProduct) {
    lines.push(
      `The ${ORDINALS[n++]} reference image is a photo of the hero ${category.photo}. Cut the ${category.photo} out of it and keep its ` +
        "real shape, colours and details. Throw away everything else in that photo: its background, table, props and decorations. " +
        "Re-photograph it as a clean studio cut-out that fits the design.",
    );
  } else {
    lines.push(`Create a striking studio photograph of a ${category.photo} that suits the business, as a clean cut-out element.`);
  }
  return lines;
}

export function posterPrompt(input: PosterInput, variation: number) {
  const category = POSTER_CATEGORIES.find((c) => c.id === input.category)!;
  const direction = POSTER_DIRECTIONS.find((d) => d.id === input.direction)!;
  const design = input.hasStyle
    ? [STYLE_COMPOSITIONS[variation % STYLE_COMPOSITIONS.length]]
    : [`Design: ${direction.style}`, `Composition: ${direction.compositions[variation % direction.compositions.length]}`];
  return [
    `Design an award-worthy printed poster for a ${category.en}, the kind a top graphic design studio would make. It must have a clear visual idea, not just a photo with a caption.`,
    ...referenceLines(input, category),
    ...design,
    "Typeset EXACTLY these texts (Mongolian Cyrillic where written so), spelled exactly as written, and no other words:",
    ...textLines(input.text),
    "Strong typographic hierarchy: the headline dominates, the details are small, precise and aligned to a grid.",
    "The poster is a full-bleed, opaque, flat rectangle filled edge to edge: no vignette, no circular or oval frame, no faded or " +
      "transparent edges, no border, no mock-up, no wall or frame around it.",
    "No fake text, no lorem ipsum, no watermark. Avoid the typical AI look: no glow, no plastic sheen, no oversaturation, no stock-photo props.",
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
