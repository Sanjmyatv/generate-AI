/**
 * Product Studio (admin test): a shop's phone photo of an item becomes four photos of it being worn or used.
 *
 * The AI only makes pictures; the name and price are drawn afterwards by our own code with a real font. Everything
 * here is pure (no server imports): the page uses the lists, the server actions use the prompts and the check.
 */

export const PRODUCT_TYPES = [
  { id: "clothing", label: "Хувцас", hint: "Worn by a model" },
  { id: "object", label: "Бусад бараа", hint: "Cup, bag, cosmetics… in a scene, no model" },
] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number]["id"];

/** Ready-made models (all adults). Each is generated once and saved, so every photo shows the same person. */
export const MODEL_PRESETS = [
  { id: "w20", label: "Эмэгтэй, 20+", look: "a Mongolian woman aged 23, slim build, long straight black hair" },
  { id: "w30", label: "Эмэгтэй, 30+", look: "a Mongolian woman aged 34, average build, shoulder-length black hair" },
  { id: "w-plus", label: "Эмэгтэй, том размер", look: "a Mongolian woman aged 29, plus-size build with a full figure, long black hair" },
  { id: "w50", label: "Эмэгтэй, 50+", look: "a Mongolian woman aged 54, average build, short dark hair with some grey" },
  { id: "m20", label: "Эрэгтэй, 20+", look: "a Mongolian man aged 24, slim athletic build, short black hair" },
  { id: "m30", label: "Эрэгтэй, 30+", look: "a Mongolian man aged 35, average build, short black hair, light stubble" },
  { id: "m-plus", label: "Эрэгтэй, том размер", look: "a Mongolian man aged 32, large heavy build, short black hair" },
  { id: "m50", label: "Эрэгтэй, 50+", look: "a Mongolian man aged 55, sturdy build, short greying hair" },
] as const;
export type ModelPreset = (typeof MODEL_PRESETS)[number]["id"];

/** What makes the model's picture: AI Influencer (a sheet with a close-up and a full body) or Sunburst (one photo). */
export const MODEL_MAKERS = [
  { id: "influencer", label: "AI Influencer", price: "$0.05" },
  { id: "sunburst", label: "Sunburst", price: "1 image" },
] as const;
export type ModelMaker = (typeof MODEL_MAKERS)[number]["id"];

export const PRODUCT_STYLES = [
  { id: "studio", for: "clothing", label: "Студи", scene: "a clean photo studio with a plain warm light-grey backdrop and soft daylight" },
  { id: "street", for: "clothing", label: "Гудамж", scene: "a real Ulaanbaatar city street in daylight, the background softly out of focus" },
  { id: "winter", for: "clothing", label: "Өвөл", scene: "outdoors on a clear, cold winter day with snow on the ground and low sunlight" },
  { id: "home", for: "clothing", label: "Гэр", scene: "a tidy, bright modern apartment with window light" },
  { id: "o-studio", for: "object", label: "Студи", scene: "a clean studio surface with a plain light backdrop and soft daylight" },
  { id: "o-cafe", for: "object", label: "Кафе", scene: "a wooden café table beside a window, the café softly out of focus" },
  { id: "o-home", for: "object", label: "Гэр", scene: "a bright, lived-in modern home" },
  { id: "o-winter", for: "object", label: "Өвөл", scene: "a cosy winter setting with snow outside the window" },
] as const;
export type ProductStyle = (typeof PRODUCT_STYLES)[number]["id"];

export const PRODUCT_RATIOS = ["3:4", "1:1", "9:16"] as const;
export const PRODUCT_RESOLUTIONS = ["1k", "2k"] as const;
export const PRODUCT_QUALITIES = ["medium", "high"] as const;
export const SHOTS = 4;
export const MAX_NOTE = 200;

export interface ProductInput {
  type: ProductType;
  /** What it is, in the seller's words ("Улаан ноосон цамц"). Helps the AI tell the item from the rest of the photo. */
  name: string;
  style: ProductStyle;
  ratio: (typeof PRODUCT_RATIOS)[number];
  resolution: (typeof PRODUCT_RESOLUTIONS)[number];
  quality: (typeof PRODUCT_QUALITIES)[number];
  /** Upload ids. */
  front: string;
  back: string | null;
  detail: string | null;
  /** Clothing only: the person wearing it, as an upload or as a saved ready-made model. */
  model: { kind: "upload" | "asset"; id: string } | null;
}

const ID = /^[\w-]{6,80}$/;
const has = (list: readonly string[], v: unknown) => typeof v === "string" && list.includes(v);

/** Returns what is wrong with the input, or null. */
export function validateProductInput(input: ProductInput): string | null {
  if (!input || typeof input !== "object") return "Invalid request.";
  if (!has(PRODUCT_TYPES.map((t) => t.id), input.type)) return "Choose a product type.";
  if (typeof input.name !== "string" || !input.name.trim()) return "Write what the product is.";
  if (input.name.length > 80) return "Product name: up to 80 characters.";
  if (!PRODUCT_STYLES.some((s) => s.id === input.style && s.for === input.type)) return "Choose a style.";
  if (!has(PRODUCT_RATIOS, input.ratio) || !has(PRODUCT_RESOLUTIONS, input.resolution) || !has(PRODUCT_QUALITIES, input.quality)) {
    return "Choose a ratio, size and quality.";
  }
  if (typeof input.front !== "string" || !ID.test(input.front)) return "Upload the front photo.";
  for (const id of [input.back, input.detail]) if (id !== null && (typeof id !== "string" || !ID.test(id))) return "Invalid photo.";
  if (input.type === "clothing") {
    if (!input.model || !has(["upload", "asset"], input.model.kind) || typeof input.model.id !== "string" || !ID.test(input.model.id)) {
      return "Choose a model.";
    }
  }
  return null;
}

/** The four pictures. Without a back photo the AI would have to invent the back, so no shot shows it. */
export function shotList(type: ProductType, hasBack: boolean): { label: string; shot: string }[] {
  if (type === "object") {
    return [
      { label: "Гол зураг", shot: "The product alone as the clear hero, front view at eye level, filling about half of the frame." },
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
  const refs: string[] = [];
  const add = (text: (ref: string) => string) => refs.push(text(`The ${ORDINALS[refs.length]} reference image`));
  add((r) => `${r} is the front of the product: "${oneLine(input.name)}".`);
  if (input.back) add((r) => `${r} is the back of the same product.`);
  if (input.detail) add((r) => `${r} is a close-up of its material and details.`);
  if (input.type === "clothing") {
    add(
      (r) =>
        `${r} is the model. It may be a sheet with several views of one person: use it only for who they are, and show them once. Keep their face, hair, age, skin and body shape exactly; never slim or beautify them. Ignore the clothes they wear in it.`,
    );
  }

  const clean = oneLine(note).slice(0, MAX_NOTE);
  return [
    input.type === "clothing"
      ? "Make one realistic photograph for an online clothing shop: the model wearing the product."
      : "Make one realistic product photograph for an online shop.",
    refs.join(" "),
    "The product must be the same real item, because customers will receive exactly this one. Copy its colour, pattern (scale and position), material, cut, length, neckline, sleeves, seams, buttons, zips, pockets, labels, logos and printed text exactly. Do not add, remove, restyle, recolour or improve anything on it. Take only the product from its photos, not their background, hanger, mannequin or hands.",
    input.type === "clothing"
      ? "It fits the way this item would really fit this body, with natural folds. Any other clothes are plain, neutral and do not compete with it."
      : "Show it at its real size next to other things.",
    `Shot: ${shotList(input.type, Boolean(input.back))[shot].shot}`,
    `Setting: ${style.scene}.`,
    "It looks like an ordinary good camera photo: true colours, natural light, real skin and fabric texture, slight imperfections. No smooth plastic skin, glow, heavy blur or dramatic colour grading.",
    "One single photo filling the frame: no collage, border, added text, price, logo or watermark.",
    ...(clean ? [`A previous attempt got this wrong, so take special care of it: ${clean}.`] : []),
  ].join("\n");
}

/** The one-time picture of a ready-made model, later sent as the model's reference photo. */
export function modelPrompt(preset: ModelPreset): string {
  const { look } = MODEL_PRESETS.find((m) => m.id === preset)!;
  return [
    `A realistic full-length studio photograph of ${look}: an invented person who does not resemble any celebrity.`,
    "Standing straight and relaxed, facing the camera, arms slightly away from the body, head to feet in frame, calm natural expression.",
    "Wearing a plain fitted white t-shirt, plain blue jeans and white trainers. Plain light-grey backdrop, soft even daylight.",
    "An ordinary, believable face with real skin texture, small asymmetries and no heavy make-up. One person, one photo, no text.",
  ].join("\n");
}

/** AI Influencer's own option keys. It has no "average build", so those presets leave body_type to the description. */
const INFLUENCER_LOOKS: Record<ModelPreset, Record<string, string[]>> = {
  w20: { gender: ["female"], age: ["adult"], body_type: ["body_slim"], hair: ["hair_long"], hair_colour: ["hc_black"] },
  w30: { gender: ["female"], age: ["adult"], hair_colour: ["hc_black"] },
  "w-plus": { gender: ["female"], age: ["adult"], body_type: ["body_heavy"], hair: ["hair_long"], hair_colour: ["hc_black"] },
  w50: { gender: ["female"], age: ["mature"], hair: ["hair_short"], hair_colour: ["hc_darkbrown"] },
  m20: { gender: ["male"], age: ["adult"], body_type: ["body_athletic"], hair: ["hair_short"], hair_colour: ["hc_black"] },
  m30: { gender: ["male"], age: ["adult"], hair: ["hair_short"], hair_colour: ["hc_black"], facial_hair: ["fh_stubble"] },
  "m-plus": { gender: ["male"], age: ["adult"], body_type: ["body_heavy"], hair: ["hair_short"], hair_colour: ["hc_black"] },
  m50: { gender: ["male"], age: ["mature"], hair: ["hair_short"], hair_colour: ["hc_grey"] },
};

/** The same ready-made model as an AI Influencer request. Its closest ethnicity is East Asian; the brief says Mongolian. */
export function influencerModel(preset: ModelPreset): { selection: Record<string, string[]>; brief: string } {
  const { look } = MODEL_PRESETS.find((m) => m.id === preset)!;
  return {
    selection: { ethnicity_origin_base: ["east_asian"], ...INFLUENCER_LOOKS[preset], aesthetic: ["casual"], accessory: ["acc_none"] },
    brief: [
      `${look[0].toUpperCase()}${look.slice(1)}. An invented person who does not resemble any celebrity.`,
      "An ordinary, believable shop model: natural face with real skin texture and small asymmetries, no heavy make-up, calm expression.",
      "Wearing a plain fitted white t-shirt, plain blue jeans and white trainers. Plain light-grey backdrop, soft even daylight. No text.",
    ].join(" "),
  };
}

function oneLine(s: string) {
  return s.replace(/["\r\n\t<>{}]+/g, " ").replace(/\s+/g, " ").trim();
}
