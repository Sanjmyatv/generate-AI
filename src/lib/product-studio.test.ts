import assert from "node:assert/strict";
import { test } from "node:test";
import { influencerModel, MODEL_PRESETS, productPrompt, SHOTS, shotList, validateProductInput, type ProductInput } from "./product-studio";

const shirt: ProductInput = {
  type: "clothing", name: "Улаан цамц", style: "studio", ratio: "3:4", resolution: "1k", quality: "high",
  front: "front-id", back: null, detail: null, model: { kind: "asset", id: "model-id" },
};

test("photos are named in the order they are sent", () => {
  const all = productPrompt({ ...shirt, back: "back-id-1", detail: "detail-id" }, 0);
  assert.match(all, /first reference image is the front/);
  assert.match(all, /second reference image is the back/);
  assert.match(all, /third reference image is a close-up/);
  assert.match(all, /fourth reference image is the model/);
  assert.match(productPrompt(shirt, 0), /second reference image is the model/);
});

test("the back is only shown when there is a photo of it", () => {
  assert.equal(shotList("clothing", true).length, SHOTS);
  assert.match(shotList("clothing", true)[3].shot, /back view/);
  assert.ok(shotList("clothing", false).every((s) => !/back view/.test(s.shot)));
});

test("an object needs no model and never mentions one", () => {
  const cup: ProductInput = { ...shirt, type: "object", style: "o-cafe", model: null };
  assert.equal(validateProductInput(cup), null);
  for (let i = 0; i < SHOTS; i++) assert.doesNotMatch(productPrompt(cup, i), /model/);
});

test("invalid input is refused", () => {
  assert.equal(validateProductInput(shirt), null);
  assert.equal(validateProductInput({ ...shirt, model: null }), "Choose a model.");
  assert.equal(validateProductInput({ ...shirt, front: "" }), "Upload the front photo.");
  assert.equal(validateProductInput({ ...shirt, front: "../../etc" }), "Upload the front photo.");
  assert.equal(validateProductInput({ ...shirt, style: "o-cafe" }), "Choose a style.");
});

test("a note stays on one line", () => {
  assert.match(productPrompt(shirt, 1, "buttons are\nblack"), /special care of it: buttons are black\.$/);
});

test("every ready-made model has an AI Influencer version that matches its description", () => {
  for (const m of MODEL_PRESETS) {
    const { selection, brief } = influencerModel(m.id);
    assert.deepEqual(selection.gender, [m.id.startsWith("w") ? "female" : "male"]);
    assert.match(brief, /Mongolian/);
    for (const keys of Object.values(selection)) assert.equal(keys.length, 1);
  }
});
