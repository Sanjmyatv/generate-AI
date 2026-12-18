import { test } from "node:test";
import assert from "node:assert/strict";
import { characterSheetPrompt, parseOutfit } from "./character-sheet";

test("outfit: fixed choices, a clean custom line, and nothing else", () => {
  assert.deepEqual(parseOutfit(undefined, undefined), { outfit: "keep", text: "" });
  assert.deepEqual(parseOutfit("deel", "ignored"), { outfit: "deel", text: "" });
  assert.deepEqual(parseOutfit("custom", "  red hoodie\n<b>and jeans</b> "), { outfit: "custom", text: "red hoodie band jeans/b" });
  assert.equal(parseOutfit("custom", ""), null);
  assert.equal(parseOutfit("custom", "x".repeat(101)), null);
  assert.equal(parseOutfit("tuxedo", undefined), null);
});

test("only the face: calm expressions only, body guessed plainly", () => {
  const p = characterSheetPrompt("Make a sheet.", [0], { outfit: "keep", text: "" });
  assert.match(p, /^Make a sheet\./);
  assert.match(p, /the first reference image is the person's face/);
  assert.match(p, /Do not draw big smiles/);
  assert.match(p, /natural, ordinary build/);
  assert.doesNotMatch(p, /second reference image/);
});

test("face + smile, no body: the smile is the second image and nothing is invented", () => {
  const p = characterSheetPrompt("Base.", [0, 2], { outfit: "custom", text: "green deel" });
  assert.match(p, /The second reference image shows how they really smile/);
  assert.match(p, /Do not invent any other expression/);
  assert.match(p, /dress the person in: green deel/);
  assert.doesNotMatch(p, /full body\./);
});

test("all four photos: each role gets its own image and the body is copied", () => {
  const p = characterSheetPrompt("Base.", [0, 1, 2, 3], { outfit: "casual", text: "" });
  assert.match(p, /The second reference image shows their full body/);
  assert.match(p, /The third reference image shows how they really smile/);
  assert.match(p, /The fourth reference image shows one more/);
  assert.match(p, /body shape, weight, height, build and proportions from the second reference image/);
});
