import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { validateLearningProofConfig } from "../tools/learning-proof";

const config = () => JSON.parse(fs.readFileSync(path.resolve("tools/learning-proof.config.json"), "utf8"));

test("learning-proof fixture accounts for every gate and fits the 16-text, zero-image cap", () => {
  const value = config();
  assert.equal(validateLearningProofConfig(value), true);
  assert.equal(value.accounting.planned_max_text_calls, 15);
  assert.equal(value.accounting.reference_gate_calls, 2);
  assert.equal(value.accounting.score_learning_calls + value.accounting.score_operation_gate_calls_max, 13);
  assert.equal(value.accounting.planned_max_image_calls, 0);
});

test("learning-proof configuration rejects a reduced cap, image allowance or changed confirmation", () => {
  const tooManyCalls = config();
  tooManyCalls.budget.text_calls = 14;
  assert.throws(() => validateLearningProofConfig(tooManyCalls), /ceiling at 16/);

  const imageCall = config();
  imageCall.budget.image_calls = 1;
  assert.throws(() => validateLearningProofConfig(imageCall), /must not generate images/);

  const unconfirmed = config();
  unconfirmed.confirmed_addition.proposal = "Use ornate roofs.";
  assert.throws(() => validateLearningProofConfig(unconfirmed), /historically confirmed/);

  const escapingPath = config();
  escapingPath.output_directory = "appdata:../outside";
  assert.throws(() => validateLearningProofConfig(escapingPath), /cannot escape/);
});
