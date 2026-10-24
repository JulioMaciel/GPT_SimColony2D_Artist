import { test } from "node:test";
import assert from "node:assert/strict";
import type { Annotation } from "../src/shared/types";
import { ruleRepeatReport } from "../src/shared/rule-repeats";

const rule = "Keep masonry walls low-profile and show two readable faces.";
function annotation(id: string, sceneId: string, revisionId: string, date: string, decision = "covered") {
  return {
    id,
    created_at: date,
    scene_id: sceneId,
    revision_id: revisionId,
    comment: `Repeat ${id}`,
    global_rule: "A proposed wall preference.",
    global_guide_learning_status: "completed_no_change",
    guide_rule_reviews: [{
      id: `review-${id}`,
      status: "completed",
      decision,
      existing_rule: rule,
      proposal: "A proposed wall preference.",
      created_at: date,
    }],
  } as unknown as Annotation;
}

test("rule repeat counts deduplicate notes by scene and scene revision, then flag at three scenes", () => {
  const firstTwoScenes = [
    annotation("a-1", "scene-a", "revision-a", "2026-10-01T10:00:00Z"),
    annotation("a-2", "scene-a", "revision-a", "2026-10-01T11:00:00Z"),
    annotation("b-1", "scene-b", "revision-b", "2026-10-02T10:00:00Z"),
  ];
  const beforeThirdScene = ruleRepeatReport(firstTwoScenes).rules[0];
  assert.equal(beforeThirdScene.distinct_scene_count, 2);
  assert.equal(beforeThirdScene.distinct_scene_revision_count, 2);
  assert.equal(beforeThirdScene.notes.length, 3);
  assert.equal(beforeThirdScene.flagged, false);

  const afterThirdScene = ruleRepeatReport([
    ...firstTwoScenes,
    annotation("c-1", "scene-c", "revision-c", "2026-10-03T10:00:00Z"),
  ]).rules[0];
  assert.equal(afterThirdScene.distinct_scene_count, 3);
  assert.equal(afterThirdScene.distinct_scene_revision_count, 3);
  assert.equal(afterThirdScene.flagged, true);
  assert.deepEqual(afterThirdScene.distinct_scene_ids, ["scene-a", "scene-b", "scene-c"]);
});

test("conflicts remain separate from covered repeats and unchanged notes have no-rule records", () => {
  const covered = annotation("covered", "scene-a", "revision-a", "2026-10-01T10:00:00Z");
  const conflict = annotation("conflict", "scene-b", "revision-b", "2026-10-02T10:00:00Z", "conflict");
  const unchanged = {
    id: "unchanged",
    created_at: "2026-10-03T10:00:00Z",
    scene_id: "scene-c",
    revision_id: "revision-c",
    comment: "A wall note without a reusable proposal.",
    global_rule_review_decision: "unchanged",
    global_guide_learning_status: "completed_no_change",
  } as unknown as Annotation;
  const report = ruleRepeatReport([covered, conflict, unchanged]);
  assert.deepEqual(report.rules.map((group) => group.decision).sort(), ["conflict", "covered"]);
  assert.equal(report.no_rule_proposed.length, 1);
  assert.equal(report.no_rule_proposed[0].annotation_id, "unchanged");
});
