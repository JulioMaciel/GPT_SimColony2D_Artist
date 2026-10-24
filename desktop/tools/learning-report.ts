import { writeWallLearningReport } from "../src/main/learning-report";

function usage() {
  console.error("Usage: npm run learning:report -- --source <library.json> --out <folder-outside-library>");
  process.exitCode = 2;
}

const args = process.argv.slice(2);
let source = "";
let output = "";
for (let index = 0; index < args.length; index++) {
  if (args[index] === "--source") source = args[++index] || "";
  else if (args[index] === "--out") output = args[++index] || "";
  else { usage(); break; }
}
if (!process.exitCode) {
  try {
    if (!source || !output) usage();
    else {
      const result = writeWallLearningReport(source, output);
      console.log(`Baseline: ${result.report.totals.wall_notes} wall notes across ${result.report.totals.scenes_with_wall_notes} scenes; ${result.report.totals.completed_no_change} completed with no change.`);
      console.log(`Weekly trend: ${result.report.byWeek.length} scene-creation week(s), all scenes included in the denominator.`);
      console.log(`Markdown: ${result.markdownPath}`);
      console.log(`JSON: ${result.jsonPath}`);
      console.log(`Source read-only verified: ${result.report.sourceManifestReadOnlyVerified}`);
      if (!result.report.sourceManifestReadOnlyVerified) process.exitCode = 1;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
