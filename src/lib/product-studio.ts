/**
 * Product Studio (admin test): a shop's phone photo of an item becomes four photos of it being worn or used.
 *
 * The AI only makes pictures; the name and price are drawn afterwards by our own code with a real font. Everything
 * here is pure (no server imports): the page uses the lists, the server actions use the prompts and the check.
 */

export const PRODUCT_TYPES = [
  { id: "clothing", label: "Хувцас", icon: "👗", hint: "Worn by your influencer" },
  { id: "object", label: "Бусад бараа", icon: "☕", hint: "Cup, bag, cosmetics… shown by your influencer, or on its own" },
] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number]["id"];

export const PRODUCT_STYLES = [
  { id: "studio", icon: "📸", for: "clothing", label: "Студи", scene: "a clean photo studio with a plain warm light-grey backdrop and soft daylight" },
  { id: "street", icon: "🏙️", for: "clothing", label: "Гудамж", scene: "a real Ulaanbaatar city street in daylight, the background softly out of focus" },
  { id: "winter", icon: "❄️", for: "clothing", label: "Өвөл", scene: "outdoors on a clear, cold winter day with snow on the ground and low sunlight" },
  { id: "home", icon: "🏠", for: "clothing", label: "Гэр", scene: "a tidy, bright modern apartment with window light" },
  { id: "o-studio", icon: "📸", for: "object", label: "Студи", scene: "a clean studio surface with a plain light backdrop and soft daylight" },
  { id: "o-cafe", icon: "☕", for: "object", label: "Кафе", scene: "a wooden café table beside a window, the café softly out of focus" },
  { id: "o-home", icon: "🏠", for: "object", label: "Гэр", scene: "a bright, lived-in modern home" },
  { id: "o-winter", icon: "❄️", for: "object", label: "Өвөл", scene: "a cosy winter setting with snow outside the window" },
] as const;
export type ProductStyle = (typeof PRODUCT_STYLES)[number]["id"];

export const PRODUCT_RATIOS = ["3:4", "1:1", "9:16"] as const;
export const PRODUCT_RESOLUTIONS = ["1k", "2k"] as const;
export const PRODUCT_QUALITIES = ["medium", "high"] as const;
export const SHOTS = 4;
export const MAX_NOTE = 200;

export interface ProductInput {
  type: ProductType;
  /** What it is, in the seller's words ("Улаан ноосон цамц"); may be empty. Helps the AI tell the item from the rest of the photo. */
  name: string;
  style: ProductStyle;
  ratio: (typeof PRODUCT_RATIOS)[number];
  resolution: (typeof PRODUCT_RESOLUTIONS)[number];
  quality: (typeof PRODUCT_QUALITIES)[number];
  /** Upload ids. */
  front: string;
  back: string | null;
  detail: string | null;
  /** The person wearing or showing it: a saved AI influencer or an uploaded photo. Null shows an object on its own. */
  model: { kind: "upload" | "influencer"; id: string } | null;
}

const ID = /^[\w-]{6,80}$/;
const has = (list: readonly string[], v: unknown) => typeof v === "string" && list.includes(v);

/** Returns what is wrong with the input, or null. */
export function validateProductInput(input: ProductInput): string | null {
  if (!input || typeof input !== "object") return "Invalid request.";
  if (!has(PRODUCT_TYPES.map((t) => t.id), input.type)) return "Choose a product type.";
  if (typeof input.name !== "string") return "Invalid request.";
  if (input.name.length > 80) return "Product name: up to 80 characters.";
  if (!PRODUCT_STYLES.some((s) => s.id === input.style && s.for === input.type)) return "Choose a style.";
  if (!has(PRODUCT_RATIOS, input.ratio) || !has(PRODUCT_RESOLUTIONS, input.resolution) || !has(PRODUCT_QUALITIES, input.quality)) {
    return "Choose a ratio, size and quality.";
  }
  if (typeof input.front !== "string" || !ID.test(input.front)) return "Upload a photo of the product.";
  for (const id of [input.back, input.detail]) if (id !== null && (typeof id !== "string" || !ID.test(id))) return "Invalid photo.";
  if (input.model === null) return input.type === "clothing" ? "Choose an influencer." : null;
  if (typeof input.model !== "object" || !has(["upload", "influencer"], input.model.kind) || typeof input.model.id !== "string" || !ID.test(input.model.id)) {
    return "Choose an influencer.";
  }
  return null;
}

/** The four pictures. Without a back photo the AI would have to invent the back, so no shot shows it. */
export function shotList(type: ProductType, hasBack: boolean, hasModel: boolean): { label: string; shot: string }[] {
  if (type === "object" && hasModel) {
    return [
      { label: "Танилцуулж буй", shot: "The model from the chest up, smiling naturally at the camera and holding the product beside their face, its front turned to the camera." },
      { label: "Хэрэглээнд", shot: "The model naturally using the product the way it is really used, framed from the waist up, the product clearly visible." },
      { label: "Ойроос", shot: "A close-up of the product in the model's hands, showing its material, finish and any printed design; the face may be cropped out." },
      { label: "Орчинд", shot: "The product sharp in the foreground on a surface, the model relaxed behind it and slightly out of focus." },
    ];
  }
  if (type === "object") {
    return [
      { label: "Гол зураг", shot: "The product alone as the clear main subject, front view at eye level, filling about half of the frame." },
      { label: "Хэрэглээнд", shot: "An adult's hands naturally using or holding the product at its real size; no face visible." },
      { label: "Ойроос", shot: "A close-up from a slight angle that shows the material, finish and any printed design." },
      { label: "Орчинд", shot: "A wider view of the product in its setting with two or three simple everyday things around it that do not cover it." },
    ];
  }
  return [
    { label: "Бүтэн", shot: "Full-length front view, standing relaxed and facing the camera, the whole item visible and not covered by hands or hair." },
    { label: "Хөдөлгөөнд", shot: "Three-quarter front view, walking naturally mid-step, framed from the knees up." },
    { label: "Ойроос", shot: "Close-up of the item on the body from the front, showing fabric, stitching and fastenings; the face may be cropped out." },
    hasBack
      ? { label: "Ар тал", shot: "Full-length back view looking slightly over the shoulder, showing the back of the item exactly as in its back photo." }
      : { label: "Сууж буй", shot: "Sitting relaxed and facing the camera, the front of the item clearly visible. Do not show its back." },
  ];
}

const ORDINALS = ["first", "second", "third", "fourth"];

/**
 * The prompt for one of the four shots. Photos are sent in this order: front, back, detail, model. `note` is what the
 * seller said was wrong when redoing a photo.
 */
export function productPrompt(input: ProductInput, shot: number, note = ""): string {
  const style = PRODUCT_STYLES.find((s) => s.id === input.style)!;
  const name = oneLine(input.name);
  const worn = input.type === "clothing";
  const refs: string[] = [];
  const add = (text: (ref: string) => string) => refs.push(text(`The ${ORDINALS[refs.length]} reference image`));
  add((r) => `${r} is the front of the product${name ? `: "${name}"` : ""}.`);
  if (input.back) add((r) => `${r} is the back of the same product.`);
  if (input.detail) add((r) => `${r} is a close-up of its material and details.`);
  if (input.model) {
    add(
      (r) =>
        `${r} is the model. It may be a sheet with several views of one person: use it only for who they are, and show them once. Keep their face, hair, age, skin and body shape exactly; never slim or beautify them. ${worn ? "Ignore the clothes they wear in it." : "They wear simple everyday clothes that do not compete with the product."}`,
    );
  }

  const clean = oneLine(note).slice(0, MAX_NOTE);
  return [
    worn
      ? "Make one realistic photograph for an online clothing shop: the model wearing the product."
      : input.model
        ? "Make one realistic photograph for an online shop: the model showing the product, like a creator recommending something they use."
      : "Make one realistic product photograph for an online shop.",
    refs.join(" "),
    "The product must be the same real item, because customers will receive exactly this one. Copy its colour, pattern (scale and position), material, cut, length, neckline, sleeves, seams, buttons, zips, pockets, labels, logos and printed text exactly. Do not add, remove, restyle, recolour or improve anything on it. Take only the product from its photos, not their background, hanger, mannequin or hands.",
    worn
      ? "It fits the way this item would really fit this body, with natural folds. Any other clothes are plain, neutral and do not compete with it."
      : "Show it at its real size next to other things.",
    `Shot: ${shotList(input.type, Boolean(input.back), Boolean(input.model))[shot].shot}`,
    `Setting: ${style.scene}.`,
    "It looks like an ordinary good camera photo: true colours, natural light, real skin and fabric texture, slight imperfections. No smooth plastic skin, glow, heavy blur or dramatic colour grading.",
    "One single photo filling the frame: no collage, border, added text, price, logo or watermark.",
    ...(clean ? [`A previous attempt got this wrong, so take special care of it: ${clean}.`] : []),
  ].join("\n");
}

function oneLine(s: string) {
  return s.replace(/["\r\n\t<>{}]+/g, " ").replace(/\s+/g, " ").trim();
}
