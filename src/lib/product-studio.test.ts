import assert from "node:assert/strict";
import { test } from "node:test";
import { productPrompt, SHOTS, shotList, validateProductInput, type ProductInput } from "./product-studio";

const shirt: ProductInput = {
  type: "clothing", name: "Улаан цамц", style: "studio", ratio: "3:4", resolution: "1k", quality: "high",
  front: "front-id", back: null, detail: null, model: { kind: "influencer", id: "model-id" },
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
  assert.equal(shotList("clothing", true, true).length, SHOTS);
  assert.match(shotList("clothing", true, true)[3].shot, /back view/);
  assert.ok(shotList("clothing", false, true).every((s) => !/back view/.test(s.shot)));
});

test("an object can be shown on its own, without a person", () => {
  const cup: ProductInput = { ...shirt, type: "object", style: "o-cafe", model: null };
  assert.equal(validateProductInput(cup), null);
  for (let i = 0; i < SHOTS; i++) assert.doesNotMatch(productPrompt(cup, i), /model/);
});

test("invalid input is refused", () => {
  assert.equal(validateProductInput(shirt), null);
  assert.equal(validateProductInput({ ...shirt, model: null }), "Choose an influencer.");
  assert.equal(validateProductInput({ ...shirt, front: "" }), "Upload a photo of the product.");
  assert.equal(validateProductInput({ ...shirt, front: "../../etc" }), "Upload a photo of the product.");
  assert.equal(validateProductInput({ ...shirt, style: "o-cafe" }), "Choose a style.");
});

test("a note stays on one line", () => {
  assert.match(productPrompt(shirt, 1, "buttons are\nblack"), /special care of it: buttons are black\.$/);
});

test("an influencer can show an object, and the name is optional", () => {
  const cup: ProductInput = { ...shirt, type: "object", style: "o-cafe", name: " " };
  assert.equal(validateProductInput(cup), null);
  const prompt = productPrompt(cup, 0);
  assert.match(prompt, /is the front of the product\. The second reference image is the model/);
  assert.match(prompt, /holding the product beside their face/);
  assert.doesNotMatch(prompt, /wearing the product/);
});
