import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRepaintPlan, repaintBitmap, clearRepaintPixels, measureMaskedPixelDrift } from "../src/main/repaint";
import { OpenAIProvider } from "../src/main/provider";

test("repaint plans cover every correction and cannot select unknown IDs, out-of-bounds regions or most of the scene", () => {
  const region = { annotation_ids: ["wall-a", "wall-b"], rect: { x: 100, y: 50, width: 24, height: 200 } };
  const parse = (regions: unknown[]) => parseRepaintPlan(JSON.stringify({ regions }), ["wall-a", "wall-b"], 1000, 600);
  assert.equal(parse([region]).length, 1);
  assert.throws(() => parse([{ ...region, annotation_ids: ["wall-a"] }]), /omitted/);
  assert.throws(() => parse([{ ...region, annotation_ids: ["another-scene"] }]), /unknown/);
  assert.throws(() => parse([{ ...region, rect: { x: 990, y: 50, width: 24, height: 200 } }]), /outside/);
  assert.throws(() => parse([{ ...region, rect: { x: 0, y: 0, width: 1000, height: 600 } }]), /too much/);
  const bitmap = repaintBitmap(6, 4, [{ x: 2, y: 1, width: 2, height: 2 }]);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++)
    assert.equal(bitmap[(y * 6 + x) * 4 + 3], x >= 2 && x < 4 && y >= 1 && y < 3 ? 0 : 255);
  const original = Buffer.alloc(6 * 4 * 4, 127);
  original[3] = 0; original[(1 * 6 + 1) * 4 + 3] = 0; // Existing transparent edges outside the edit region.
  const saved = Buffer.from(original);
  const cleared = clearRepaintPixels(original, 6, [{ x: 2, y: 1, width: 2, height: 2 }]);
  assert.deepEqual(original, saved);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) {
    const start = (y * 6 + x) * 4, end = start + 4;
    if (x >= 2 && x < 4 && y >= 1 && y < 3) assert.deepEqual(cleared.subarray(start, end), Buffer.alloc(4));
    else assert.deepEqual(cleared.subarray(start, end), saved.subarray(start, end));
  }
});

test("masked creature measurement separates exterior drift from target and edge changes", () => {
  const width = 5, height = 3, source = Buffer.alloc(width * height * 4, 0), result = Buffer.from(source);
  const mask = repaintBitmap(width, height, [{ x: 2, y: 1, width: 1, height: 1 }]);
  result[(0 * width + 0) * 4] = 32; // Outside the mask and away from its edge.
  result[(1 * width + 1) * 4] = 32; // Exterior pixel at the mask boundary.
  result[(1 * width + 2) * 4] = 32; // Inside the allowed target.
  const measured = measureMaskedPixelDrift(source, result, mask, width, height);
  assert.equal(measured.target_pixels, 1);
  assert.equal(measured.exterior_pixels, 14);
  assert.equal(measured.exterior_changed_pixels, 2);
  assert.equal(measured.boundary_changed_pixels, 2);
  assert.throws(() => measureMaskedPixelDrift(source, result.subarray(4), mask, width, height), /matching RGBA dimensions/);
});

test("the provider attaches the alpha mask to an edit request without adding it as another source image", async () => {
  const original = globalThis.fetch;
  let payload: any;
  globalThis.fetch = async (_url, options) => {
    payload = JSON.parse(String(options?.body));
    return new Response(JSON.stringify({ id: "masked-test", output: [{ type: "image_generation_call", result: "cG5n" }] }));
  };
  try {
    const input = [{ role: "user", content: [{ type: "input_image", image_url: "parent" }, { type: "input_image", image_url: "positive-target" }] }];
    await new OpenAIProvider(() => "test-key").request(input, { image: true, edit: true, mask: Buffer.from("mask"), signal: new AbortController().signal });
    assert.equal(payload.tools[0].action, "edit");
    assert.equal(payload.tools[0].input_image_mask.image_url, "data:image/png;base64,bWFzaw==");
    assert.deepEqual(payload.input, input);
  } finally { globalThis.fetch = original; }
});
