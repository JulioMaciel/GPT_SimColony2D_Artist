import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_APPEARANCE, normalizeAppearance } from "../src/shared/appearance";

test("older profiles receive the minimalist defaults without a migration", () => {
  for (const value of [undefined, null, false, "compact", [], {}]) {
    assert.deepEqual(normalizeAppearance(value), DEFAULT_APPEARANCE);
  }
});

test("appearance keeps valid personal choices and repairs only invalid fields", () => {
  const personal = { density: "comfortable", guidance: "expanded", sidebar: "icons", gallerySize: "large", textSize: "large" };
  assert.deepEqual(normalizeAppearance(personal), personal);
  assert.deepEqual(normalizeAppearance({ ...personal, gallerySize: "giant", density: null, extra: "ignored" }), {
    ...personal, density: "compact", gallerySize: "medium",
  });
  const normalized = normalizeAppearance(undefined);
  normalized.guidance = "expanded";
  assert.equal(DEFAULT_APPEARANCE.guidance, "minimal");
});
