import { cleanEnv, openRouterApiKey } from "@/lib/gemini";
import { GOALS, ZODIAC_YEAR, type GoalId, type Sign } from "@/lib/zodiac";

/**
 * The personal 2027 reading, in Mongolian, written by Gemini through OpenRouter (the key the admin panel already
 * uses). The sign and goals are decided in code and handed in; the model only writes. Every reading is uplifting and
 * framed as entertainment: no fixed outcomes, no illness, loss or break-ups, no money figures. Without a key, or when
 * the model fails, a reading is put together from the sign's theme so the feature still works.
 */

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODEL = "google/gemini-3.6-flash";
const TIMEOUT_MS = 45_000;

export const SECTION_KEYS = ["career", "finance", "love", "health", "travel", "strengths", "attention"] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

export interface ZodiacReading {
  /** The year's headline, a few words. */
  title: string;
  /** The overall theme of the year, one sentence. */
  theme: string;
  /** Two short sentences for the shareable poster. */
  summary: string;
  sections: Record<SectionKey, string>;
  /** Three single words or short phrases. */
  keywords: string[];
  /** A short personal motto. */
  motto: string;
  /** A very short phrase for the poster, such as "Миний шинэ үе". */
  phrase: string;
}

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "theme", "summary", "sections", "keywords", "motto", "phrase"],
  properties: {
    title: { type: "string" },
    theme: { type: "string" },
    summary: { type: "string" },
    sections: {
      type: "object",
      additionalProperties: false,
      required: [...SECTION_KEYS],
      properties: Object.fromEntries(SECTION_KEYS.map((k) => [k, { type: "string" }])),
    },
    keywords: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 3 },
    motto: { type: "string" },
    phrase: { type: "string" },
  },
};

function instruction(sign: Sign, goals: GoalId[], age: number) {
  const goalNames = goals.map((g) => GOALS.find((x) => x.id === g)!.en).join(" and ");
  return [
    `Write a personal, astrology-inspired reading for the year ${ZODIAC_YEAR}, in natural, warm, modern Mongolian (Cyrillic).`,
    `The person's Western zodiac sign is ${sign.nameEn} (${sign.nameMn}). The sign's theme for ${ZODIAC_YEAR}: ${sign.themeEn}. They turn ${age} in ${ZODIAC_YEAR}.`,
    `They want to focus on: ${goalNames}. Give those areas the most detail and the most personal, specific encouragement; the other areas stay shorter.`,
    "Rules: every part is positive, hopeful and encouraging, whatever the sign. Talk about opportunities, tendencies and energy, never certainties.",
    "Never predict illness, death, accidents, money loss, debt, break-ups or anything frightening. Never promise wealth or success as certain. Never mention money amounts, numbers of anything or exact dates.",
    "In 'attention', give gentle, constructive advice (such as rest, patience, balance), never a warning of something bad.",
    "Make it specific to this sign and these goals, not generic. Do not mention astrology being real or scientific; it is a reflective, fun reading.",
    "Fields:",
    "- title: the year's headline, 2 to 5 words.",
    "- theme: one sentence on the overall theme of the year.",
    "- summary: exactly two short sentences for a social media poster, about the person's year and their goals.",
    "- sections.career, sections.finance, sections.love, sections.health, sections.travel: 2 to 4 sentences each (4 to 6 for the chosen goals).",
    "- sections.strengths: their personal strengths for the year, 2 to 3 sentences.",
    "- sections.attention: what to pay attention to, 2 sentences, gentle.",
    "- keywords: three single words or very short phrases that capture the year.",
    "- motto: a short personal motto for the year, at most 8 words, without quotation marks.",
    "- phrase: a very short poster phrase of 2 to 4 words, like 'Миний шинэ үе'.",
  ].join("\n");
}

const clip = (s: unknown, max: number) =>
  typeof s === "string" ? s.replace(/\s+/g, " ").replace(/^["«“]+|["»”]+$/g, "").trim().slice(0, max) : "";

/** Keeps only well-formed, reasonably sized text; null when something essential is missing. */
export function cleanReading(raw: unknown): ZodiacReading | null {
  const r = raw as Partial<ZodiacReading> | null;
  if (!r || typeof r !== "object") return null;
  const sections = {} as Record<SectionKey, string>;
  for (const k of SECTION_KEYS) {
    sections[k] = clip(r.sections?.[k], 900);
    if (!sections[k]) return null;
  }
  const keywords = Array.isArray(r.keywords) ? r.keywords.map((k) => clip(k, 30)).filter(Boolean).slice(0, 3) : [];
  const reading = {
    title: clip(r.title, 60),
    theme: clip(r.theme, 220),
    summary: clip(r.summary, 260),
    sections,
    keywords,
    motto: clip(r.motto, 80),
    phrase: clip(r.phrase, 40),
  };
  if (!reading.title || !reading.summary || !reading.motto || keywords.length < 3) return null;
  return reading;
}

/** A complete, positive reading built from the sign's theme, for when the text model cannot be reached. */
export function fallbackReading(sign: Sign, goals: GoalId[]): ZodiacReading {
  const goal = (id: GoalId) => goals.includes(id);
  const focus = goals.map((g) => GOALS.find((x) => x.id === g)!.mn.toLowerCase()).join(", ");
  const [first] = sign.themeMn.split(",");
  return {
    title: first.trim(),
    theme: `${ZODIAC_YEAR} он таны хувьд "${sign.themeMn.toLowerCase()}" гэсэн утга агуулсан жил байх төлөвтэй.`,
    summary: `${ZODIAC_YEAR} он танд шинэ эрч хүч, итгэл авчирна. ${focus[0].toUpperCase()}${focus.slice(1)} чиглэлд хийх алхмууд тань урам зориг өгнө.`,
    sections: {
      career: goal("career")
        ? "Ажил мэргэжлийн хувьд таны санаачилга, тууштай байдал анзаарагдах үе. Шинэ үүрэг, хамтын ажиллагааг нээлттэй хүлээж аваарай. Жижиг ч гэсэн тогтмол ахиц таныг зорилго руу тань ойртуулна."
        : "Ажил дээр тогтвортой, итгэлтэй хэмнэлээ хадгалснаар шинэ боломжууд аяндаа нээгдэнэ.",
      finance: goal("finance")
        ? "Санхүүгийн хувьд төлөвлөгөөтэй, ухаалаг шийдвэрүүд тань тогтвортой байдлыг бэхжүүлнэ. Шинэ орлогын санаа, ур чадвараа үнэлүүлэх боломжид нээлттэй байгаарай. Тэвчээртэй алхмууд урт хугацаанд үр шимээ өгнө."
        : "Санхүүгээ эмх цэгцтэй төлөвлөх нь танд тайван, итгэлтэй мэдрэмж өгнө.",
      love: goal("love")
        ? "Хайр дурлалд дулаан, чин сэтгэлийн харилцаа цэцэглэх үе. Сэтгэлээ илэн далангүй илэрхийлэх нь ойр дотно байдлыг гүнзгийрүүлнэ. Хайртай хүмүүстэйгээ өнгөрөөх цаг тань хамгийн үнэ цэнтэй бэлэг болно."
        : "Ойр дотны хүмүүстэйгээ илүү их цаг өнгөрөөх нь сэтгэлд тань дулаан мэдрэмж авчирна.",
      health: goal("health")
        ? "Эрүүл мэнд, сайн сайхан байдалдаа анхаарах шинэ дадал танд эрч хүч нэмнэ. Хангалттай амралт, хөдөлгөөн, тэнцвэртэй хэмнэл таныг өдөр бүр шинэчилнэ. Өөртөө зарцуулсан цаг бол хамгийн сайн хөрөнгө оруулалт."
        : "Амралт, хөдөлгөөний тэнцвэрээ хадгалах нь таны эрч хүчийг тогтвортой байлгана.",
      travel: goal("travel")
        ? "Аялал, шинэ туршлага таныг урамшуулж, шинэ хүмүүс, санаануудтай холбоно. Төлөвлөж байсан аяллаа хэрэгжүүлэх таатай үе. Шинэ орчин танд шинэ өнцгөөс харах боломж олгоно."
        : "Ойрхон ч гэсэн шинэ газар очих нь танд сэргэг мэдрэмж төрүүлнэ.",
      strengths: `Таны ордны онцлог болох ${sign.themeMn.toLowerCase()} энэ жил онцгой тод илэрнэ. Өөрийн хүч чадалдаа итгээрэй.`,
      attention: "Өөртөө зав гаргаж, тэвчээртэй байх нь чухал. Алхам бүрээ тэмдэглэн, амжилтаа баяр болгоорой.",
    },
    keywords: sign.themeMn.split(",").map((w) => w.trim()).map((w) => w[0].toUpperCase() + w.slice(1)).slice(0, 3),
    motto: "Алхам бүр минь гэрэлтэй ирээдүй рүү",
    phrase: "Миний шинэ үе",
  };
}

/** Writes the reading; never throws (falls back to the sign's built-in reading). */
export async function writeReading(sign: Sign, goals: GoalId[], age: number): Promise<ZodiacReading> {
  const key = openRouterApiKey();
  if (!key) return fallbackReading(sign, goals);
  try {
    const model = cleanEnv(process.env.ZODIAC_TEXT_MODEL) || DEFAULT_MODEL;
    const res = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Title": "zyro.one" },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: instruction(sign, goals, age) }],
        response_format: { type: "json_schema", json_schema: { name: "zodiac_reading", strict: true, schema: SCHEMA } },
        temperature: 0.9,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => null)) as {
      error?: { message?: string };
      choices?: { message?: { content?: string | { text?: string }[] } }[];
    } | null;
    if (!res.ok || body?.error) {
      console.error("[zodiac] reading failed", res.status, JSON.stringify(body?.error ?? "").slice(0, 300));
      return fallbackReading(sign, goals);
    }
    const content = body?.choices?.[0]?.message?.content;
    const text = typeof content === "string" ? content : Array.isArray(content) ? content.map((p) => p.text ?? "").join("") : "";
    const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
    return cleanReading(JSON.parse(json)) ?? fallbackReading(sign, goals);
  } catch (e) {
    console.error("[zodiac] reading failed", e instanceof Error ? e.message : e);
    return fallbackReading(sign, goals);
  }
}

/** What a zodiac generation keeps (Generation.details), so its result page can be opened again from History. */
export interface ZodiacDetails {
  kind: "zodiac-2027";
  signId: string;
  goals: GoalId[];
  /** "YYYY-MM-DD"; only ever shown to the owner, and on the poster only if they switch it on. */
  birthdate: string;
  name: string;
  reading: ZodiacReading;
}

export function parseZodiacDetails(value: unknown): ZodiacDetails | null {
  const d = value as Partial<ZodiacDetails> | null;
  if (!d || d.kind !== "zodiac-2027" || typeof d.signId !== "string" || typeof d.birthdate !== "string") return null;
  const reading = cleanReading(d.reading);
  if (!reading || !Array.isArray(d.goals)) return null;
  return { kind: "zodiac-2027", signId: d.signId, goals: d.goals, birthdate: d.birthdate, name: typeof d.name === "string" ? d.name : "", reading };
}
