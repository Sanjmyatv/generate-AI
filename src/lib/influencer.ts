/**
 * AI influencer maker: the options a user taps, and how they become a Higgsfield AI Influencer request.
 *
 * Pure (no server imports). Option ids are Higgsfield's own keys, except "mongolian", which Higgsfield doesn't have: it
 * is sent as East Asian and said in words. Only realistic adult looks are offered. Pictures come from Higgsfield's live
 * catalogue (see influencer-server.ts); an option without one shows as text or a colour.
 */

export interface LookOption {
  id: string;
  mn: string;
  en: string;
  color?: string;
  /** Options in the same slot exclude each other (freckles or a beauty mark). */
  slot?: string;
}

export interface LookCategory {
  id: string;
  mn: string;
  en: string;
  max: number;
  options: LookOption[];
}

const o = (id: string, mn: string, en: string, extra: Partial<LookOption> = {}): LookOption => ({ id, mn, en, ...extra });

const CATEGORIES = {
  gender: { mn: "Хүйс", en: "Gender", max: 1, options: [o("female", "Эмэгтэй", "Woman"), o("male", "Эрэгтэй", "Man")] },
  ethnicity_origin_base: {
    mn: "Гарал",
    en: "Origin",
    max: 1,
    options: [
      o("mongolian", "Монгол", "Mongolian"),
      o("european", "Европ", "European"),
      o("indian", "Энэтхэг", "Indian"),
      o("middle_eastern", "Ойрх Дорнод", "Middle Eastern"),
      o("latin_american", "Латин Америк", "Latin American"),
      o("african", "Африк", "African"),
    ],
  },
  age: { mn: "Нас", en: "Age", max: 1, options: [o("adult", "Залуу", "Young adult"), o("mature", "Дунд нас", "Middle-aged"), o("senior", "Ахмад", "Senior")] },
  skin_tone: {
    mn: "Арьсны өнгө",
    en: "Skin tone",
    max: 1,
    options: [
      o("st_porcelain", "Маш цайвар", "Porcelain", { color: "#f1e2d5" }),
      o("st_fair", "Цагаан", "Fair", { color: "#e8c9b5" }),
      o("st_light", "Цайвар", "Light", { color: "#dab49a" }),
      o("st_olive", "Шаргал", "Olive", { color: "#b6976e" }),
      o("st_tan", "Бор шаргал", "Tan", { color: "#bc8e67" }),
      o("st_brown", "Бор", "Brown", { color: "#805135" }),
      o("st_deep", "Хүрэн", "Deep brown", { color: "#543621" }),
      o("st_ebony", "Хар", "Ebony", { color: "#2d211b" }),
    ],
  },
  freak_head: {
    mn: "Нүүрний хэлбэр",
    en: "Face shape",
    max: 1,
    options: [
      o("head_oval", "Зууван", "Oval"),
      o("head_round", "Дугуй", "Round"),
      o("head_square", "Дөрвөлжин", "Square"),
      o("head_heart", "Зүрхэн", "Heart"),
      o("head_long", "Урт", "Long"),
    ],
  },
  freak_face: {
    mn: "Онцлог",
    en: "Features",
    max: 3,
    options: [
      o("fn_dimples", "Хонхорхой", "Dimples", { slot: "cheeks" }),
      o("fn_cheekbones", "Өндөр шанаа", "High cheekbones", { slot: "cheeks" }),
      o("fn_freckles", "Сэвх", "Freckles", { slot: "marks" }),
      o("fn_mole", "Мэнгэ", "Beauty mark", { slot: "marks" }),
      o("fn_fulllips", "Зузаан уруул", "Full lips", { slot: "lips" }),
      o("fn_thickbrows", "Өтгөн хөмсөг", "Thick brows", { slot: "brows" }),
    ],
  },
  facial_hair: {
    mn: "Сахал",
    en: "Facial hair",
    max: 1,
    options: [
      o("fh_none", "Сахалгүй", "Clean-shaven"),
      o("fh_stubble", "Өргөс сахал", "Stubble"),
      o("fh_beard", "Бүтэн сахал", "Full beard"),
      o("fh_goatee", "Эрүүний сахал", "Goatee"),
      o("fh_moustache", "Уруулын сахал", "Moustache"),
    ],
  },
  hair: {
    mn: "Үсний засалт",
    en: "Hairstyle",
    max: 1,
    options: [
      o("hair_long", "Урт", "Long"),
      o("hair_short", "Богино", "Short"),
      o("hair_braids", "Гэзэг", "Braids"),
      o("hair_pigtails", "Хос гэзэг", "Pigtails"),
      o("hair_bowl", "Тогоон", "Bowl cut"),
      o("hair_buzz", "Машиндсан", "Buzz cut"),
      o("hair_mullet", "Маллет", "Mullet"),
      o("hair_afro", "Афро", "Afro"),
      o("hair_punk", "Панк", "Punk"),
      o("hair_bald", "Халзан", "Bald"),
    ],
  },
  hair_colour: {
    mn: "Үсний өнгө",
    en: "Hair colour",
    max: 1,
    options: [
      o("hc_black", "Хар", "Black", { color: "#151515" }),
      o("hc_darkbrown", "Хар хүрэн", "Dark brown", { color: "#39281f" }),
      o("hc_chestnut", "Хүрэн", "Chestnut", { color: "#794a33" }),
      o("hc_ginger", "Улбар", "Ginger", { color: "#b56131" }),
      o("hc_blonde", "Шар", "Blonde", { color: "#d9b774" }),
      o("hc_platinum", "Платинум", "Platinum", { color: "#e4d9bc" }),
      o("hc_grey", "Буурал", "Grey", { color: "#8c8c8c" }),
      o("hc_white", "Цагаан", "White", { color: "#eee9dd" }),
      o("hc_pink", "Ягаан", "Pink", { color: "#dd9ab7" }),
      o("hc_lilac", "Нил ягаан", "Lilac", { color: "#b0a0ce" }),
      o("hc_red", "Улаан", "Red", { color: "#b43636" }),
      o("hc_blue", "Цэнхэр", "Blue", { color: "#4080bb" }),
      o("hc_green", "Ногоон", "Green", { color: "#548060" }),
    ],
  },
  body_type: {
    mn: "Биеийн галбир",
    en: "Body type",
    max: 1,
    options: [
      o("body_slim", "Туранхай", "Slim"),
      o("body_athletic", "Спортлог", "Athletic"),
      o("body_muscular", "Булчинлаг", "Muscular"),
      o("body_curvy", "Гоолиг дүүрэн", "Curvy"),
      o("body_heavy", "Том биетэй", "Heavy"),
    ],
  },
  height: { mn: "Өндөр", en: "Height", max: 1, options: [o("h_average", "Дундаж", "Average"), o("h_tall", "Өндөр", "Tall"), o("h_very_tall", "Маш өндөр", "Very tall")] },
  aesthetic: {
    mn: "Хувцасны загвар",
    en: "Clothing style",
    max: 1,
    options: [
      o("casual", "Энгийн", "Casual"),
      o("streetstyle", "Гудамжны", "Streetstyle"),
      o("suits", "Костюм", "Suits"),
      o("sporty", "Спорт", "Sporty"),
      o("y2k", "Y2K", "Y2K"),
      o("retro", "Ретро", "Retro"),
      o("goth", "Готик", "Goth"),
      o("theatrical", "Театрын", "Theatrical"),
    ],
  },
  accessory: {
    mn: "Нэмэлт",
    en: "Accessories",
    max: 2,
    options: [
      o("acc_glasses", "Нүдний шил", "Glasses"),
      o("acc_jewelry", "Гоёл", "Jewellery"),
      o("acc_hat", "Малгай", "Hat"),
      o("acc_headphones", "Чихэвч", "Headphones"),
      o("acc_bag", "Цүнх", "Bag"),
    ],
  },
} as const satisfies Record<string, Omit<LookCategory, "id">>;

export type LookCategoryId = keyof typeof CATEGORIES;
export type Look = Partial<Record<LookCategoryId, string[]>>;

export const category = (id: LookCategoryId): LookCategory => ({ id, ...CATEGORIES[id], options: [...CATEGORIES[id].options] });
const CATEGORY_IDS = Object.keys(CATEGORIES) as LookCategoryId[];

/** The maker's tabs: few enough to take in at a glance, two to four choices in each. */
export const LOOK_TABS: { id: string; mn: string; en: string; categories: LookCategoryId[] }[] = [
  { id: "basic", mn: "Үндсэн", en: "Basics", categories: ["gender", "age", "ethnicity_origin_base", "skin_tone"] },
  { id: "face", mn: "Нүүр", en: "Face", categories: ["freak_head", "freak_face", "facial_hair"] },
  { id: "hair", mn: "Үс", en: "Hair", categories: ["hair", "hair_colour"] },
  { id: "body", mn: "Бие", en: "Body", categories: ["body_type", "height"] },
  { id: "style", mn: "Загвар", en: "Style", categories: ["aesthetic", "accessory"] },
];

export const DEFAULT_LOOK: Look = { gender: ["female"], ethnicity_origin_base: ["mongolian"], age: ["adult"], aesthetic: ["casual"] };

/** One-tap starting points; every choice can still be changed. */
export const QUICK_LOOKS: { id: string; mn: string; en: string; look: Look }[] = [
  { id: "w20", mn: "Залуу бүсгүй", en: "Young woman", look: { gender: ["female"], age: ["adult"], body_type: ["body_slim"], hair: ["hair_long"], hair_colour: ["hc_black"] } },
  { id: "w-plus", mn: "Том размер бүсгүй", en: "Plus-size woman", look: { gender: ["female"], age: ["adult"], body_type: ["body_heavy"], hair: ["hair_long"], hair_colour: ["hc_black"] } },
  { id: "w50", mn: "Дунд насны эмэгтэй", en: "Middle-aged woman", look: { gender: ["female"], age: ["mature"], hair: ["hair_short"], hair_colour: ["hc_darkbrown"] } },
  { id: "m20", mn: "Залуу эрэгтэй", en: "Young man", look: { gender: ["male"], age: ["adult"], body_type: ["body_athletic"], hair: ["hair_short"], hair_colour: ["hc_black"], facial_hair: ["fh_none"] } },
  { id: "m-plus", mn: "Том биетэй эрэгтэй", en: "Big man", look: { gender: ["male"], age: ["adult"], body_type: ["body_heavy"], hair: ["hair_short"], hair_colour: ["hc_black"] } },
  { id: "m50", mn: "Дунд насны эрэгтэй", en: "Middle-aged man", look: { gender: ["male"], age: ["mature"], hair: ["hair_short"], hair_colour: ["hc_grey"] } },
];

export const MAX_INFLUENCER_NAME = 40;
export const MAX_DETAILS = 200;

/** Taps an option: picks it, or takes it away if it was picked. Gender, origin and age always keep a choice. */
export function toggleLook(look: Look, id: LookCategoryId, optionId: string): Look {
  const c = category(id);
  const now = look[id] ?? [];
  const required = id === "gender" || id === "ethnicity_origin_base" || id === "age";
  let next: string[];
  if (now.includes(optionId)) next = required ? now : now.filter((x) => x !== optionId);
  else {
    const slot = c.options.find((x) => x.id === optionId)?.slot;
    const keep = slot ? now.filter((x) => c.options.find((y) => y.id === x)?.slot !== slot) : now;
    // Over the limit the oldest choice makes room, so a tap always does something.
    next = [...keep, optionId].slice(-c.max);
  }
  const result: Look = { ...look, [id]: next };
  if (next.length === 0) delete result[id];
  if (result.gender?.[0] === "female") delete result.facial_hair;
  return result;
}

/** A believable random person with natural hair colours. Gender, age and origin stay as the user chose them. */
export function randomLook(current: Look, random: () => number = Math.random): Look {
  const pick = (list: string[]) => [list[Math.floor(random() * list.length)]];
  const { gender, age, ethnicity_origin_base } = { ...DEFAULT_LOOK, ...current };
  const male = gender?.[0] === "male";
  return {
    gender,
    ethnicity_origin_base,
    age,
    freak_head: pick(["head_oval", "head_round", "head_square", "head_heart", "head_long"]),
    freak_face: pick(["fn_dimples", "fn_cheekbones", "fn_freckles", "fn_mole", "fn_fulllips", "fn_thickbrows"]),
    hair: pick(male ? ["hair_short", "hair_buzz", "hair_mullet", "hair_long"] : ["hair_long", "hair_short", "hair_braids"]),
    hair_colour: pick(["hc_black", "hc_black", "hc_darkbrown", "hc_chestnut"]),
    body_type: pick(["body_slim", "body_athletic", "body_curvy", "body_heavy"]),
    aesthetic: pick(["casual", "streetstyle", "sporty", "suits", "retro"]),
    ...(male ? { facial_hair: pick(["fh_none", "fh_stubble", "fh_goatee"]) } : {}),
  };
}

/** The look with only known options within their limits, or null when something in it is wrong. */
export function parseLook(value: unknown): Look | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const look: Look = {};
  for (const [key, picked] of Object.entries(value)) {
    if (!(CATEGORY_IDS as string[]).includes(key) || !Array.isArray(picked)) return null;
    const c = category(key as LookCategoryId);
    const options = picked.map((id) => c.options.find((x) => x.id === id));
    if (picked.length > c.max || new Set(picked).size !== picked.length || options.some((x) => !x)) return null;
    const slots = options.flatMap((x) => (x!.slot ? [x!.slot] : []));
    if (new Set(slots).size !== slots.length) return null;
    if (picked.length) look[key as LookCategoryId] = picked as string[];
  }
  if (!look.gender || !look.ethnicity_origin_base || !look.age) return null;
  if (look.gender[0] === "female" && look.facial_hair) return null;
  return look;
}

/**
 * What "Mongolian" adds. Higgsfield only has "East Asian", which alone gives sharp-featured fashion models, and it picks
 * whatever is left open itself. So the open choices get natural values and the face is described; what the user tapped
 * always wins.
 */
function mongolianTraits(look: Look): { selection: Record<string, string[]>; words: string } {
  const male = look.gender?.[0] === "male";
  const senior = look.age?.[0] === "senior";
  return {
    selection: {
      eye_color: ["eye_brown"],
      eye_shape: ["es_almond"],
      freak_head: [male ? "head_oval" : "head_round"],
      skin_tone: ["st_light"],
      hair: [male ? "hair_short" : "hair_long"],
      hair_colour: [senior ? "hc_grey" : "hc_black"],
      ...(male ? { facial_hair: ["fh_none"] } : {}),
    },
    words: [
      "The face is clearly Khalkha Mongolian, like someone you would meet in Ulaanbaatar today, not Chinese, Korean or Japanese:",
      "wide, high cheekbones with full soft cheeks,",
      ...(look.freak_head ? [] : ["a broad face with a softly rounded jaw,"]),
      "warm dark-brown almond eyes, open and gentle, with soft natural eyelids, not narrow, slanted or sharply upturned,",
      "a straight medium-width nose, natural straight dark eyebrows",
      ...(look.skin_tone ? ["and healthy skin."] : ["and healthy light wheat-coloured skin with a slight natural flush on the cheeks."]),
      ...(look.hair ? [] : ["Thick straight hair in a simple everyday style."]),
    ].join(" "),
  };
}

/** The Higgsfield request for a look. `details` is the user's optional free text. */
export function influencerRequest(look: Look, details = ""): { selection: Record<string, string[]>; brief: string } {
  const { ethnicity_origin_base, ...rest } = look;
  const origin = category("ethnicity_origin_base").options.find((x) => x.id === ethnicity_origin_base?.[0])!;
  const who = `${look.age?.[0] === "adult" ? "an adult in their twenties" : look.age?.[0] === "mature" ? "a person in their fifties" : "a person in their seventies"}`;
  const clean = plainLine(details).slice(0, MAX_DETAILS);
  const mongolian = origin.id === "mongolian" ? mongolianTraits(look) : null;
  return {
    selection: {
      ...mongolian?.selection,
      ...rest,
      ethnicity_origin_base: [mongolian ? "east_asian" : origin.id],
      accessory: look.accessory ?? ["acc_none"],
    },
    brief: [
      `A ${origin.en} ${look.gender?.[0] === "male" ? "man" : "woman"}, ${who}: an invented person who does not resemble any celebrity.`,
      ...(mongolian ? [mongolian.words] : []),
      "Attractive in a warm, approachable way, like a popular lifestyle creator, not a high-fashion model: balanced harmonious features, real skin texture, light natural make-up at most, relaxed friendly expression.",
      ...(look.aesthetic?.[0] === "casual" ? ["Plain modern everyday clothes without logos."] : []),
      "Plain light-grey backdrop, soft even daylight. No text.",
      ...(clean ? [`Also: ${clean}.`] : []),
    ].join(" "),
  };
}

/** One line of plain text: it can describe, not restructure the prompt around it. */
export function plainLine(s: string) {
  return s.replace(/["\r\n\t<>{}]+/g, " ").replace(/\s+/g, " ").trim();
}

/** What the browser knows about an influencer. */
export interface InfluencerSummary {
  id: string;
  name: string;
  status: "pending" | "ready" | "failed";
  error?: string;
  look: Look;
}
