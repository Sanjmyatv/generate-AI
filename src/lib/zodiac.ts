/**
 * The 2027 Zodiac Vision: the facts that must never come from an AI model. The sign is worked out from fixed
 * (tropical, Western) date ranges, the age from the date, and each sign has its own uplifting theme. Pure on purpose:
 * the browser and the server use the same code, so the sign shown before generating is the one generated.
 */

export const ZODIAC_YEAR = 2027;
/** The hidden template that zodiac generations are recorded under (history, refunds, the image category card). */
export const ZODIAC_TEMPLATE_ID = "zodiac-2027";
export const ZODIAC_PAGE = "/zodiac-2027";

export type SignId =
  | "aries" | "taurus" | "gemini" | "cancer" | "leo" | "virgo"
  | "libra" | "scorpio" | "sagittarius" | "capricorn" | "aquarius" | "pisces";

export interface Sign {
  id: SignId;
  /** First day of the sign, as [month, day]. */
  from: [number, number];
  nameEn: string;
  /** e.g. "Үхрийн орд". */
  nameMn: string;
  symbol: string;
  element: "fire" | "earth" | "air" | "water";
  /** The sign's 2027 theme in Mongolian: three uplifting ideas. */
  themeMn: string;
  /** The same in English, for the text model. */
  themeEn: string;
  /** What the portrait's world looks like, for the image model. */
  visual: string;
}

/** In calendar order, each with the day it starts. Capricorn starts on 22 December and runs over New Year. */
export const SIGNS: Sign[] = [
  { id: "aquarius", from: [1, 20], nameEn: "Aquarius", nameMn: "Хумхын орд", symbol: "♒", element: "air", themeMn: "Шинэлэг санаа, эрх чөлөө, ирээдүйн алсын хараа", themeEn: "fresh ideas, freedom and a vision of the future", visual: "streams of luminous starlight flowing like water through the night sky, the Aquarius constellation shining above" },
  { id: "pisces", from: [2, 19], nameEn: "Pisces", nameMn: "Загасны орд", symbol: "♓", element: "water", themeMn: "Бүтээлч сэтгэлгээ, сэтгэлийн хангалуун байдал, төсөөлөл", themeEn: "creativity, emotional fulfilment and imagination", visual: "a dreamy moonlit ocean with glowing bioluminescent waves, the Pisces constellation reflected in the water" },
  { id: "aries", from: [3, 21], nameEn: "Aries", nameMn: "Хонины орд", symbol: "♈", element: "fire", themeMn: "Шинэ эхлэл, зориг, санаачилга", themeEn: "new beginnings, courage and initiative", visual: "a sunrise of warm fire-gold light breaking over a vast landscape, the Aries constellation blazing in the sky" },
  { id: "taurus", from: [4, 20], nameEn: "Taurus", nameMn: "Үхрийн орд", symbol: "♉", element: "earth", themeMn: "Тогтвортой байдал, элбэг дэлбэг, тууштай өсөлт", themeEn: "stability, abundance and steady growth", visual: "lush golden fields under a starry twilight sky, the Taurus constellation glowing softly" },
  { id: "gemini", from: [5, 21], nameEn: "Gemini", nameMn: "Ихрийн орд", symbol: "♊", element: "air", themeMn: "Шинэ холбоо, сониуч зан, санаа бодлын урсгал", themeEn: "new connections, curiosity and a flow of ideas", visual: "a sky of twin luminous nebulae and drifting light trails, the Gemini constellation bright between them" },
  { id: "cancer", from: [6, 21], nameEn: "Cancer", nameMn: "Мэлхийн орд", symbol: "♋", element: "water", themeMn: "Дулаан харилцаа, гэр бүл, дотоод хүч", themeEn: "warm relationships, family and inner strength", visual: "a huge glowing full moon over a calm silver sea, the Cancer constellation shimmering nearby" },
  { id: "leo", from: [7, 23], nameEn: "Leo", nameMn: "Арслангийн орд", symbol: "♌", element: "fire", themeMn: "Өөртөө итгэл, хүлээн зөвшөөрөлт, бүтээлч байдал", themeEn: "confidence, recognition and creativity", visual: "a radiant golden sun-flare and warm cosmic light, the Leo constellation glowing like a crown" },
  { id: "virgo", from: [8, 23], nameEn: "Virgo", nameMn: "Охины орд", symbol: "♍", element: "earth", themeMn: "Амжилт, хувийн хөгжил, утга учиртай ахиц", themeEn: "achievement, personal growth and meaningful progress", visual: "an elegant garden of starlit wheat and soft golden light, the Virgo constellation shining above" },
  { id: "libra", from: [9, 23], nameEn: "Libra", nameMn: "Жинлүүрийн орд", symbol: "♎", element: "air", themeMn: "Тэнцвэр, гоо сайхан, эв зохицол", themeEn: "balance, beauty and harmony", visual: "a serene symmetrical sky of balanced golden orbs and rose-violet light, the Libra constellation centred above" },
  { id: "scorpio", from: [10, 23], nameEn: "Scorpio", nameMn: "Хилэнцийн орд", symbol: "♏", element: "water", themeMn: "Хувиргалт, шинэчлэл, шинэ боломж", themeEn: "transformation, renewal and new opportunities", visual: "a deep crimson-violet nebula with light emerging from darkness, the Scorpio constellation glowing intensely" },
  { id: "sagittarius", from: [11, 22], nameEn: "Sagittarius", nameMn: "Нумын орд", symbol: "♐", element: "fire", themeMn: "Аялал, тэлэлт, шинэ туршлага", themeEn: "travel, expansion and new experiences", visual: "an endless horizon under the Milky Way with a golden arrow of light, the Sagittarius constellation pointing forward" },
  { id: "capricorn", from: [12, 22], nameEn: "Capricorn", nameMn: "Матрын орд", symbol: "♑", element: "earth", themeMn: "Зорилго, тогтвортой амжилт, удирдах чадвар", themeEn: "ambition, lasting success and leadership", visual: "a majestic mountain summit at night above the clouds, the Capricorn constellation glowing over the peak" },
];

/** The Western sign for a birthday, from fixed date ranges. */
export function signOf(month: number, day: number): Sign {
  let current = SIGNS[SIGNS.length - 1]; // 1–19 January: still Capricorn
  for (const sign of SIGNS) {
    const [m, d] = sign.from;
    if (month > m || (month === m && day >= d)) current = sign;
  }
  return current;
}

export function signById(id: string): Sign | undefined {
  return SIGNS.find((s) => s.id === id);
}

export interface Birthdate {
  year: number;
  month: number;
  day: number;
}

/** "YYYY-MM-DD" from a date picker, checked to be a real date between 1920 and today. */
export function parseBirthdate(value: unknown, today = new Date()): Birthdate | null {
  if (typeof value !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  if (year < 1920 || date.getTime() > today.getTime()) return null;
  return { year, month, day };
}

/** The age the person turns during 2027. */
export function ageIn2027(birth: Birthdate) {
  return ZODIAC_YEAR - birth.year;
}

export const GOALS = [
  { id: "career", mn: "Карьер, амжилт", en: "career and success", visual: "a glittering night city skyline far in the background" },
  { id: "finance", mn: "Санхүү, элбэг дэлбэг байдал", en: "finances and abundance", visual: "floating golden light particles like falling stardust" },
  { id: "love", mn: "Хайр дурлал", en: "love and relationships", visual: "a warm rose-gold glow and soft heart-shaped bokeh" },
  { id: "health", mn: "Эрүүл мэнд", en: "health and well-being", visual: "fresh serene nature and clean morning light" },
  { id: "happiness", mn: "Аз жаргал, тайван амьдрал", en: "happiness and a peaceful life", visual: "a calm reflective lake with gentle warm light" },
  { id: "travel", mn: "Аялал, шинэ боломж", en: "travel and new opportunities", visual: "a distant open horizon and a winding road of light" },
  { id: "growth", mn: "Хувийн хөгжил", en: "personal growth", visual: "a rising path of glowing steps leading upward" },
] as const;
export type GoalId = (typeof GOALS)[number]["id"];
export const MAX_GOALS = 2;

export function parseGoals(value: unknown): GoalId[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_GOALS) return null;
  const ids = GOALS.map((g) => g.id as string);
  if (!value.every((v) => typeof v === "string" && ids.includes(v)) || new Set(value).size !== value.length) return null;
  return value as GoalId[];
}

export const STYLES = [
  { id: "cosmic", label: "Cosmic Zodiac", visual: "a cosmic zodiac scene: deep purple and midnight blue nebulae, glowing constellation lines and gold celestial accents" },
  { id: "luxury", label: "Cinematic Luxury", visual: "a cinematic luxury campaign: rich dark tones, dramatic golden rim light, shallow depth of field, film grain" },
  { id: "futuristic", label: "Futuristic", visual: "a futuristic sci-fi look: holographic light, sleek reflective surfaces, violet and cyan glow among the stars" },
  { id: "editorial", label: "Elegant Editorial", visual: "an elegant fashion-editorial look: soft studio light, refined composition, muted midnight palette with gold highlights" },
] as const;
export type StyleId = (typeof STYLES)[number]["id"];
export const DEFAULT_STYLE: StyleId = "cosmic";

export function parseStyle(value: unknown): StyleId {
  return STYLES.some((s) => s.id === value) ? (value as StyleId) : DEFAULT_STYLE;
}

/** The instruction for the image model: the person from the photo in their sign's world, and never any text. */
export function portraitPrompt(sign: Sign, goals: GoalId[], style: StyleId) {
  const styleVisual = STYLES.find((s) => s.id === style)!.visual;
  const goalVisuals = goals.map((g) => GOALS.find((x) => x.id === g)!.visual).join(" and ");
  return [
    "Create a cinematic, premium-quality vertical portrait poster image of the same person shown in the reference photo.",
    "Keep their face exactly as in the photo: the same facial features, face shape, skin tone, age and ethnicity, so they are clearly recognisable. Do not beautify, slim or change their face.",
    "Pose: confident, attractive and natural, looking slightly toward the camera, framed from the chest or waist up.",
    `Setting: ${sign.visual}, with ${goalVisuals}. Overall look: ${styleVisual}.`,
    "Use cinematic lighting with a warm gold rim light on the person, deep purple, midnight blue and black tones, and tasteful glowing stars and constellation lines.",
    "Composition: the person in the lower two thirds of the frame; keep the top quarter as darker, calm sky so a title can be placed there, and keep the bottom edge darker.",
    "Absolutely no text, letters, numbers, symbols, signatures, logos or watermarks anywhere in the image.",
  ].join(" ");
}
