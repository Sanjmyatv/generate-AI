import assert from "node:assert/strict";
import { test } from "node:test";
import { promptForSlots, validSlots } from "./partial-photos";

const GENJUTSU =
  "The video shows three men. Replace the first man (dancing) with the person in the first reference image. Replace the second man (glasses) with the person in the second reference image. Replace the third man (sunset) with the person in the third reference image. Keep the moves exactly the same.";
const LABELS = ["First guy", "Second guy", "Third guy"];

test("every photo given: prompt unchanged", () => {
  assert.equal(promptForSlots(GENJUTSU, 3, [0, 1, 2], LABELS), GENJUTSU);
});

test("only the second person: their sentence is renumbered, others dropped and kept unchanged", () => {
  const out = promptForSlots(GENJUTSU, 3, [1], LABELS);
  assert.match(out, /Replace the second man \(glasses\) with the person in the first reference image\./);
  assert.doesNotMatch(out, /second reference image|third reference image/);
  assert.doesNotMatch(out, /dancing|sunset/);
  assert.match(out, /Keep the moves exactly the same\./);
  assert.match(out, /Replace person 2 \("Second guy"\) with the person in the first reference image\./);
  assert.match(out, /Do not change person 1 \("First guy"\)/);
  assert.match(out, /Do not change person 3 \("Third guy"\)/);
});

test("first and third: the third becomes the second reference image", () => {
  const out = promptForSlots(GENJUTSU, 3, [0, 2], LABELS);
  assert.match(out, /sunset\) with the person in the second reference image/);
  assert.match(out, /dancing\) with the person in the first reference image/);
  assert.doesNotMatch(out, /glasses/);
});

test("Seedance style numbering", () => {
  const out = promptForSlots("Image 1 replaces the left dancer in Video 1. Image 2 replaces the right dancer.", 2, [1], []);
  assert.match(out, /^Image 1 replaces the right dancer\./);
  assert.match(out, /Replace person 2 with the person in Image 1\. Do not change person 1/);

});

test("slot validation", () => {
  assert.deepEqual(validSlots(undefined, 3, 3), [0, 1, 2]);
  assert.equal(validSlots(undefined, 1, 3), null); // an old client must send every photo
  assert.deepEqual(validSlots([2], 1, 3), [2]);
  assert.equal(validSlots([1, 1], 2, 3), null);
  assert.equal(validSlots([2, 0], 2, 3), null);
  assert.equal(validSlots([3], 1, 3), null);
  assert.equal(validSlots([0], 2, 3), null);
});

test("swap mode: instruction added, unknown values fall back to the default", async () => {
  const { chooseSwapMode, withSwapMode } = await import("./swap-mode");
  assert.equal(chooseSwapMode("full-body", "face"), "full-body");
  assert.equal(chooseSwapMode("anything", "face"), "face");
  assert.match(withSwapMode("Keep the moves.", "face"), /^Keep the moves\.\n\nFace swap only:/);
  assert.match(withSwapMode(undefined, "full-body"), /^Full-body change:/);
});

test("object swap upscale size: just over the minimum, same shape, even", async () => {
  const { upscaledSize, OBJECT_SWAP_MIN_PIXELS } = await import("./genjutsu-source");
  assert.equal(upscaledSize(720, 1280), null);
  for (const [w, h] of [[360, 640], [480, 480], [640, 360], [406, 720]]) {
    const s = upscaledSize(w, h)!;
    assert.ok(s.width * s.height >= OBJECT_SWAP_MIN_PIXELS, `${w}x${h}`);
    assert.equal(s.width % 2, 0);
    assert.equal(s.height % 2, 0);
    assert.ok(Math.abs(s.width / s.height - w / h) < 0.01);
  }
});

test("Genjutsu source videos: cut to the length limit, re-encode phone originals, leave good ones alone", async () => {
  const { sourcePlan } = await import("./genjutsu-source");
  const light = { light: true, faceOnly: false };
  const MB = 1024 * 1024;
  // The working street-dance clip: exactly 15 s, H.264.
  const street = { codec: "h264", pixelFormat: "yuv420p", width: 720, height: 1280, duration: 15 };
  assert.equal(sourcePlan(street, 2 * MB, light), null);
  assert.equal(sourcePlan(street, 2 * MB, { light: true, faceOnly: true }), null); // 720x1280 is big enough for Object Swap
  // The burger clip: H.264 but 15.02 s, which Light refused.
  const burger = sourcePlan({ ...street, duration: 15.02 }, 4.5 * MB, light);
  assert.ok(burger && burger.trimTo !== null && burger.trimTo < 15 && burger.size === null);
  // The soccer clip: an iPhone original, HEVC 10-bit, 58 MB, 15.02 s.
  const soccer = sourcePlan({ codec: "hevc", pixelFormat: "yuv420p10le", width: 1080, height: 1920, duration: 15.02 }, 58 * MB, light);
  assert.ok(soccer && soccer.trimTo !== null && soccer.trimTo < 15);
  // Regular Genjutsu allows 30 s, so an 18 s H.264 clip goes as it is.
  assert.equal(sourcePlan({ ...street, duration: 18 }, 3 * MB, { light: false, faceOnly: false }), null);
  // A 4K clip is brought down to 1080p-sized.
  const big = sourcePlan({ ...street, width: 2160, height: 3840 }, 10 * MB, light);
  assert.deepEqual(big?.size, { width: 1080, height: 1920 });
});
