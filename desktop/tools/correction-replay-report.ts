import { writeCorrectionReplayReport } from "../src/main/correction-replay-report";

function usage() {
  console.error("Usage: npm run corrections:replay -- --source <library.json> --out <folder-outside-library>");
  process.exitCode = 2;
}

const args = process.argv.slice(2);
let source = "", output = "";
for (let index = 0; index < args.length; index++) {
  if (args[index] === "--source") source = args[++index] || "";
  else if (args[index] === "--out") output = args[++index] || "";
  else { usage(); break; }
}
if (!process.exitCode) {
  try {
    if (!source || !output) usage();
    else {
      const result = writeCorrectionReplayReport(source, output);
      console.log(`Unique reviews: ${result.report.reviewAttempts.unique}; complete pairs: ${result.report.reviewAttempts.completePairs}.`);
      console.log(`Detail calls the conditional rule would skip: ${result.report.replay.detailCallsThatWouldBeSkipped}.`);
      console.log(`JSON: ${result.jsonPath}`);
      console.log(`Markdown: ${result.markdownPath}`);
      console.log(`Source read-only verified: ${result.report.sourceManifestReadOnlyVerified}`);
      if (!result.report.sourceManifestReadOnlyVerified) process.exitCode = 1;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
