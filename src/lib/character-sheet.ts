/**
 * Character sheets: one image showing the user's face from several angles, their expressions and their full body.
 * Genjutsu keeps a person far more consistent when it gets a sheet instead of a single selfie.
 *
 * A "character sheet maker" template (generationConfig.characterSheet) takes up to four photos in fixed roles and
 * an outfit choice; its prompt gets the photo roles, the expression rule and the outfit added here. The result can be
 * saved (CharacterSheet table) and is then offered in Genjutsu templates instead of a selfie.
 */

/** The template that makes a character sheet; the "how to get the best results" popup links to it. */
export const CHARACTER_SHEET_TEMPLATE_ID = "create-your-character-sheet-c821";

/** The photo slots of a character-sheet template, in order. Only the first is required. */
export const SHEET_SLOTS = ["face", "body", "smile", "expression"] as const;
export type SheetSlot = (typeof SHEET_SLOTS)[number];

export const OUTFITS = ["keep", "casual", "deel", "goofy", "custom"] as const;
export type Outfit = (typeof OUTFITS)[number];
export const MAX_OUTFIT_TEXT = 100;

const OUTFIT_PROMPTS: Record<Exclude<Outfit, "custom">, string> = {
  keep: "Keep the exact clothes the person wears in the photos.",
  casual: "Dress the person in a simple modern casual outfit: a plain t-shirt or hoodie, jeans and sneakers.",
  deel:
    "Dress the person in a traditional Mongolian deel: a long silk robe with a high collar, knot buttons on the right side, a wide sash at the waist and black boots.",
  goofy:
    "Dress the person in a fun, goofy outfit: loud colourful patterns, mismatched pieces and playful accessories, but still real clothes a person could wear.",
};

export function isCharacterSheetConfig(config: unknown): boolean {
  return (config as { characterSheet?: unknown } | null)?.characterSheet === true;
}

/** The outfit the user picked, checked; null when the request is invalid. */
export function parseOutfit(outfit: unknown, text: unknown): { outfit: Outfit; text: string } | null {
  const o = outfit === undefined ? "keep" : outfit;
  if (typeof o !== "string" || !(OUTFITS as readonly string[]).includes(o)) return null;
  if (o !== "custom") return { outfit: o as Outfit, text: "" };
  if (typeof text !== "string") return null;
  // One line of plain description: it only fills the outfit sentence, it can't rewrite the rest of the prompt.
  const clean = text.replace(/[\r\n\t]+/g, " ").replace(/[<>{}]/g, "").replace(/\s+/g, " ").trim();
  if (!clean || clean.length > MAX_OUTFIT_TEXT) return null;
  return { outfit: "custom", text: clean };
}

const ORDINALS = ["first", "second", "third", "fourth"];

/**
 * The template's prompt plus what this request needs: which reference image is which, which expressions may be
 * drawn (only the ones the user showed: invented expressions turn into a different person), the body rule and the
 * outfit. `slots` are the slot indexes that got a photo, in the order the photos are sent.
 */
export function characterSheetPrompt(base: string, slots: number[], outfit: { outfit: Outfit; text: string }): string {
  const role = (slot: number) => SHEET_SLOTS[slot];
  const ref = (slot: number) => `the ${ORDINALS[slots.indexOf(slot)]} reference image`;
  const has = (r: SheetSlot) => slots.some((s) => role(s) === r);
  const slotOf = (r: SheetSlot) => slots.find((s) => role(s) === r)!;

  const lines: string[] = [];
  lines.push(
    `Photos: ${ref(slotOf("face"))} is the person's face (neutral expression); it is the source of truth for their identity.`,
  );
  if (has("body")) lines.push(`${cap(ref(slotOf("body")))} shows their full body.`);
  if (has("smile")) lines.push(`${cap(ref(slotOf("smile")))} shows how they really smile.`);
  if (has("expression")) lines.push(`${cap(ref(slotOf("expression")))} shows one more of their real expressions.`);

  lines.push(
    "Every panel must be the same real person: same face shape, eyes, nose, mouth, teeth, skin, hair, facial hair, age and ethnicity. Never beautify, slim or idealise them.",
  );

  const shown = ["a neutral face", has("smile") && "the smile from its photo", has("expression") && "the expression from its photo"]
    .filter(Boolean)
    .join(", ");
  lines.push(
    `Expressions: draw only ${shown}, each copied exactly from its photo (mouth shape, teeth, eye creases, cheeks).` +
      (has("smile")
        ? " Do not invent any other expression."
        : " Do not draw big smiles, laughing, open-mouth, angry or surprised faces: keep the other expression panels calm, with a closed mouth at most a slight smile."),
  );

  lines.push(
    has("body")
      ? `Body: copy their exact body shape, weight, height, build and proportions from ${ref(slotOf("body"))}. Do not make them thinner, taller or more muscular.`
      : "Body: give them a natural, ordinary build that matches their face and neck; do not make them slim, tall or muscular.",
  );

  lines.push(
    outfit.outfit === "custom"
      ? `Outfit: dress the person in: ${outfit.text}. Show the same outfit in every full-body and upper-body panel.`
      : `Outfit: ${OUTFIT_PROMPTS[outfit.outfit]} Show the same outfit in every full-body and upper-body panel.`,
  );

  return `${base.trim()}\n\n${lines.join("\n")}`;
}

function cap(s: string) {
  return s[0].toUpperCase() + s.slice(1);
}

/** Detects the real image type from magic bytes; never trust a declared MIME type. */
export function sniffImageType(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const riff = String.fromCharCode(...b.slice(0, 4));
  const webp = String.fromCharCode(...b.slice(8, 12));
  if (riff === "RIFF" && webp === "WEBP") return "image/webp";
  return null;
}
