import assert from "node:assert/strict";
import { test } from "node:test";
import { ageIn2027, parseBirthdate, parseGoals, parseStyle, portraitPrompt, signOf, SIGNS } from "./zodiac";

test("signs come from fixed date ranges (the spec's examples and every boundary)", () => {
  assert.equal(signOf(5, 19).id, "taurus");
  assert.equal(signOf(8, 26).id, "virgo");
  assert.equal(signOf(12, 25).id, "capricorn");
  const cases: [number, number, string][] = [
    [1, 1, "capricorn"], [1, 19, "capricorn"], [1, 20, "aquarius"], [2, 18, "aquarius"], [2, 19, "pisces"],
    [3, 20, "pisces"], [3, 21, "aries"], [4, 19, "aries"], [4, 20, "taurus"], [5, 20, "taurus"], [5, 21, "gemini"],
    [6, 20, "gemini"], [6, 21, "cancer"], [7, 22, "cancer"], [7, 23, "leo"], [8, 22, "leo"], [8, 23, "virgo"],
    [9, 22, "virgo"], [9, 23, "libra"], [10, 22, "libra"], [10, 23, "scorpio"], [11, 21, "scorpio"],
    [11, 22, "sagittarius"], [12, 21, "sagittarius"], [12, 22, "capricorn"], [12, 31, "capricorn"],
  ];
  for (const [m, d, id] of cases) assert.equal(signOf(m, d).id, id, `${m}/${d}`);
  assert.equal(SIGNS.length, 12);
  assert.equal(new Set(SIGNS.map((s) => s.id)).size, 12);
  assert.equal(signOf(4, 25).nameMn, "Үхрийн орд");
});

test("birthdates are real dates, not in the future; age is the one reached in 2027", () => {
  const today = new Date("2026-12-09T00:00:00Z");
  assert.deepEqual(parseBirthdate("1993-05-19", today), { year: 1993, month: 5, day: 19 });
  assert.equal(parseBirthdate("1993-02-30", today), null);
  assert.equal(parseBirthdate("2027-01-01", today), null);
  assert.equal(parseBirthdate("1900-01-01", today), null);
  assert.equal(parseBirthdate("19930519", today), null);
  assert.equal(ageIn2027({ year: 1993, month: 5, day: 19 }), 34);
});

test("goals: one or two known goals; style defaults to cosmic; the portrait prompt forbids text", () => {
  assert.deepEqual(parseGoals(["career", "love"]), ["career", "love"]);
  assert.equal(parseGoals([]), null);
  assert.equal(parseGoals(["career", "love", "health"]), null);
  assert.equal(parseGoals(["career", "career"]), null);
  assert.equal(parseGoals(["rich"]), null);
  assert.equal(parseStyle("nope"), "cosmic");
  assert.equal(parseStyle("editorial"), "editorial");
  const prompt = portraitPrompt(signOf(5, 19), ["career"], "cosmic");
  assert.match(prompt, /no text/i);
  assert.match(prompt, /Taurus/);
});

test("the fallback reading is complete and passes the same checks as a model's answer", async () => {
  const { cleanReading, fallbackReading } = await import("./zodiac-reading");
  for (const sign of SIGNS) {
    const r = fallbackReading(sign, ["career", "love"]);
    assert.ok(cleanReading(r), sign.id);
    assert.equal(r.keywords.length, 3);
  }
  assert.equal(cleanReading({ title: "x" }), null);
});
