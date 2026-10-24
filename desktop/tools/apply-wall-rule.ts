import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { LibraryStore, hash, pngHeader } from "../src/main/library";
import { catalogRules } from "../src/main/rules";
import { APPROVED_WALL_GUIDE_RULE, mergeLearnedRules } from "../src/shared/learned-rules.ts";
import type { Guide } from "../src/shared/types";

export const WALL_RULE_TEXT = APPROVED_WALL_GUIDE_RULE;

const MATERIAL_RULE = "Stone walls: simple, consistent blocks, a narrow continuous capstone plane, darker faces, interlocking corners and selective wear.";
const LATERAL_FACE_RULE = "Show restrained left and right lateral faces on north–south wall runs.";
const FOOTPRINT_RULE = "Keep caps and faces within wall footprints so they do not cover neighboring gameplay cells.";
const OUTPUT_CHECK_PREFIX = "Before finishing the single requested PNG, check the camera";
const OBSERVED_WALL_RULE_VARIANT = "In top-down scenes, keep masonry walls low-profile and avoid exaggerated vertical faces that overpower their caps and surrounding ground.";
const EXPECTED_LEARNED_WALL_RULES = [
  "Keep masonry walls low-profile and avoid exaggerated vertical faces that overpower their caps and surrounding ground.",
  "For walls, retain a narrow cap and show two readable masonry faces, including at gameplay size.",
  "Keep wall tops thin and show clear side faces from top to ground on vertical wall runs.",
];
const APPROVED_WALL_RULE_SCOPE = "Masonry walls";
const count = (text: string, fragment: string) => text.split(fragment).length - 1;

function rewriteMaterials(text: string) {
  const lines = text.split(/\r?\n/);
  let section = false, foundSideRule = 0;
  const result: string[] = [];
  for (const line of lines) {
    if (/^#{1,3}\s+Materials\b/i.test(line)) { section = true; result.push(line); continue; }
    if (section && /^#{1,3}\s+/.test(line)) section = false;
    if (!section) { result.push(line); continue; }
    const match = line.match(/^(\s*[-*]\s+)?(.*)$/)!;
    const sentences = match[2].split(/(?<=[.!?])\s+(?=[A-Z])/).map((part) => part.trim()).filter(Boolean);
    if (!sentences.includes(LATERAL_FACE_RULE)) { result.push(line); continue; }
    foundSideRule += sentences.filter((sentence) => sentence === LATERAL_FACE_RULE).length;
    for (const sentence of sentences) {
      if (sentence === LATERAL_FACE_RULE) continue;
      result.push(`${match[1] || ""}${sentence}`);
    }
  }
  if (foundSideRule !== 1) throw Error(`Expected the exact Materials rule “${LATERAL_FACE_RULE}” once; found ${foundSideRule}.`);
  return result.join("\n");
}

function removeWallSelfCheck(text: string) {
  const lines = text.split(/\r?\n/);
  let section = false, found = 0;
  const result = lines.map((line) => {
    if (/^#{1,3}\s+Output check\b/i.test(line)) { section = true; return line; }
    if (section && /^#{1,3}\s+/.test(line)) section = false;
    if (!section || !line.includes("wall faces, ")) return line;
    if (!line.includes(OUTPUT_CHECK_PREFIX)) throw Error("The Output check wall-face wording is not on the expected line.");
    found += count(line, "wall faces, ");
    return line.replace("wall faces, ", "");
  });
  if (found !== 1) throw Error(`Expected “wall faces, ” once in the Output check section; found ${found}.`);
  return result.join("\n");
}

function matchedOldWallRule(text: string, canonical: string) {
  if (count(text, canonical) === 1) return canonical;
  if (canonical === EXPECTED_LEARNED_WALL_RULES[0] && count(text, OBSERVED_WALL_RULE_VARIANT) === 1)
    return OBSERVED_WALL_RULE_VARIANT;
  throw Error(`Expected the exact learned wall rule “${canonical}” once; the guide is missing it or contains a changed version.`);
}

export function planWallRuleChange(guide: Pick<Guide, "id" | "text" | "rules">) {
  if (!guide.id) throw Error("The current guide has no ID.");
  if (count(guide.text, MATERIAL_RULE) !== 1) throw Error(`Expected the exact Materials rule “${MATERIAL_RULE}” once.`);
  if (count(guide.text, FOOTPRINT_RULE) !== 1) throw Error(`Expected the exact footprint rule “${FOOTPRINT_RULE}” once.`);
  if (guide.text.includes(WALL_RULE_TEXT)) throw Error("The approved wall rule is already in the guide; review the current guide instead of applying it again.");

  const oldWallRules = EXPECTED_LEARNED_WALL_RULES.map((rule) => matchedOldWallRule(guide.text, rule));
  const previousRules = guide.rules || catalogRules(guide.text);
  for (const old of oldWallRules) {
    if (!previousRules.some((rule) => rule.text === old && rule.status === "active" && rule.source.kind === "highlight"))
      throw Error(`The expected active highlight rule “${old}” is missing from the current rule catalog.`);
  }

  if (!/^#{1,3}\s+Output check\b/im.test(guide.text) || !guide.text.includes(OUTPUT_CHECK_PREFIX))
    throw Error("The expected Output check section is missing or changed.");
  let updated = rewriteMaterials(guide.text);
  updated = removeWallSelfCheck(updated);
  const superseded = Object.fromEntries(oldWallRules.map((old) => [old, WALL_RULE_TEXT]));
  const ruleScopes = { [WALL_RULE_TEXT]: APPROVED_WALL_RULE_SCOPE };
  updated = mergeLearnedRules(updated, [WALL_RULE_TEXT], {
    source: { kind: "manual", id: "" },
    scopes: ruleScopes,
    superseded,
    previousRules,
  });
  const nextRules = catalogRules(updated, previousRules, { kind: "manual", id: "" }, superseded, ruleScopes);
  if (count(updated, WALL_RULE_TEXT) !== 1) throw Error("The planned guide does not state the approved wall rule exactly once.");
  if (!updated.includes(MATERIAL_RULE) || !updated.includes(FOOTPRINT_RULE) || updated.includes(LATERAL_FACE_RULE))
    throw Error("The planned Materials rules do not preserve the material and footprint lines separately.");
  if (updated.includes("wall faces, ")) throw Error("The planned Output check still asks the image model to check wall faces.");
  for (const old of oldWallRules) {
    const rule = nextRules.find((candidate) => candidate.text === old);
    if (rule?.status !== "superseded" || rule.superseded_by !== WALL_RULE_TEXT)
      throw Error(`The planned guide did not mark “${old}” superseded by the approved wall rule.`);
  }
  if (!nextRules.some((rule) => rule.text === WALL_RULE_TEXT && rule.status === "active"))
    throw Error("The approved wall rule is not active in the planned guide.");
  return {
    previous_guide_id: guide.id,
    previous_guide_sha256: hash(guide.text),
    found_wall_rules: [MATERIAL_RULE, LATERAL_FACE_RULE, FOOTPRINT_RULE, ...oldWallRules, "Output check: wall faces, "],
    superseded_rules: superseded,
    rule_scopes: ruleScopes,
    text: updated,
  };
}

function run() {
  const args = process.argv.slice(2);
  const value = (name: string) => {
    const index = args.indexOf(name);
    if (index < 0 || !args[index + 1] || args[index + 1].startsWith("--")) return "";
    return args[index + 1];
  };
  if (args.some((arg) => !["--library", "--expected-guide", "--apply"].includes(arg) && !args[args.indexOf(arg) - 1]?.startsWith("--")) ||
      !value("--library") || !value("--expected-guide"))
    throw Error("Usage: npx tsx tools/apply-wall-rule.ts --library <existing library> --expected-guide <reviewed guide ID> [--apply]");
  const root = path.resolve(value("--library"));
  if (!fs.existsSync(path.join(root, "library.json"))) throw Error("The existing library manifest was not found.");
  const expectedId = value("--expected-guide");
  const store = new LibraryStore(root, path.resolve("resources"), {
    inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }),
  });
  try {
    const current = store.guide("global");
    if (!current || current.id !== expectedId)
      throw Error("The current global guide changed since this review. Review the new guide before applying.");
    const plan = planWallRuleChange(current);
    const before = structuredClone(store.data);
    const summary: Record<string, unknown> = {
      previous_guide_id: current.id,
      previous_guide_sha256: plan.previous_guide_sha256,
      before_characters: current.text.length,
      after_characters: plan.text.length,
      found_wall_rules: plan.found_wall_rules,
      superseded_rules: plan.superseded_rules,
    };
    if (args.includes("--apply")) {
      const record = store.saveGuide(plan.text, "global", "", {
        summary: "Replaced conflicting wall preferences with one consistent two-face wall rule; retained the separate footprint constraint and removed wall self-check wording.",
        superseded_rules: plan.superseded_rules,
        rule_scopes: plan.rule_scopes,
      });
      for (const [key, value] of Object.entries(before))
        if (key !== "guides" && Array.isArray(value)) assert.deepEqual(store.data[key], value, `Unexpected change to ${key}`);
      assert.deepEqual(store.data.guides.slice(0, -1), before.guides);
      assert.equal(store.data.guides.length, before.guides.length + 1);
      assert.equal(record.id, store.guide("global")?.id);
      summary["applied_guide_id"] = record.id;
      summary["other_collections_unchanged"] = true;
    }
    process.stdout.write(`${JSON.stringify({ ...summary, planned_guide_text: plan.text }, null, 2)}\n`);
  } finally {
    store.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { run(); }
  catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
