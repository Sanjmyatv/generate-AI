import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_LOOK, influencerRequest, parseLook, QUICK_LOOKS, randomLook, toggleLook, type Look } from "./influencer";

test("every starting point and random look is valid", () => {
  for (const q of QUICK_LOOKS) assert.ok(parseLook({ ...DEFAULT_LOOK, ...q.look }), q.id);
  for (let i = 0; i < 300; i++) assert.ok(parseLook(randomLook(DEFAULT_LOOK)));
});

test("surprise me keeps the gender, age and origin the user chose", () => {
  for (const gender of ["female", "male"]) {
    for (let i = 0; i < 100; i++) {
      const look = randomLook({ gender: [gender], age: ["mature"], ethnicity_origin_base: ["european"], hair: ["hair_bald"] });
      assert.deepEqual([look.gender, look.age, look.ethnicity_origin_base], [[gender], ["mature"], ["european"]]);
      assert.equal(Boolean(look.facial_hair), gender === "male");
    }
  }
});

test("Mongolian is sent as East Asian and said in words", () => {
  const { selection, brief } = influencerRequest(DEFAULT_LOOK, 'smiles\n"often"');
  assert.deepEqual(selection.ethnicity_origin_base, ["east_asian"]);
  assert.match(brief, /^A Mongolian woman, an adult/);
  assert.match(brief, /Also: smiles often\.$/);
});

test("tapping picks, swaps, makes room and takes away", () => {
  let look: Look = toggleLook(DEFAULT_LOOK, "hair", "hair_long");
  look = toggleLook(look, "hair", "hair_short");
  assert.deepEqual(look.hair, ["hair_short"]);
  assert.equal(toggleLook(look, "hair", "hair_short").hair, undefined);
  look = toggleLook(toggleLook(look, "freak_face", "fn_freckles"), "freak_face", "fn_mole");
  assert.deepEqual(look.freak_face, ["fn_mole"]); // same slot
  assert.deepEqual(toggleLook(look, "gender", "female").gender, ["female"]); // always one
});

test("a beard goes away when switching to a woman", () => {
  const man = toggleLook(toggleLook(DEFAULT_LOOK, "gender", "male"), "facial_hair", "fh_beard");
  assert.deepEqual(man.facial_hair, ["fh_beard"]);
  assert.equal(toggleLook(man, "gender", "female").facial_hair, undefined);
});

test("unknown or impossible looks are refused", () => {
  assert.equal(parseLook(null), null);
  assert.equal(parseLook({ gender: ["female"] }), null);
  assert.equal(parseLook({ ...DEFAULT_LOOK, body_type: ["pr_centaur"] }), null);
  assert.equal(parseLook({ ...DEFAULT_LOOK, tier: ["freak"] }), null);
  assert.equal(parseLook({ ...DEFAULT_LOOK, hair: ["hair_long", "hair_short"] }), null);
  assert.equal(parseLook({ ...DEFAULT_LOOK, freak_face: ["fn_mole", "fn_freckles"] }), null);
});
