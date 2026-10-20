import { writeUsageBaselineReport } from "../src/main/usage-report";

function usage() {
  console.error("Usage: npm run usage:report -- --source <library.json> --out <folder-outside-library>");
  process.exitCode = 2;
}

const args = process.argv.slice(2);
let source = "";
let output = "";
for (let index = 0; index < args.length; index++) {
  if (args[index] === "--source") source = args[++index] || "";
  else if (args[index] === "--out") output = args[++index] || "";
  else {
    usage();
    break;
  }
}
if (!process.exitCode) {
  try {
    if (!source || !output) usage();
    else {
      const result = writeUsageBaselineReport(source, output);
      console.log("Wrote " + result.report.requests.total + " request records.");
      console.log("JSON: " + result.jsonPath);
      console.log("Markdown: " + result.markdownPath);
      if (!result.report.sourceManifestReadOnlyVerified) process.exitCode = 1;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
