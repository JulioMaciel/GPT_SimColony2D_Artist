import { writeRuleRenderReport } from "../src/main/rule-report";

function usage() {
  console.error("Usage: npm run rules:report -- --source <library.json> --out <folder-outside-library>");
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
      const result = writeRuleRenderReport(source, output);
      console.log(`Reported ${result.report.guides.length} active guide(s).`);
      for (const candidate of result.candidatePaths) console.log(`Candidate: ${candidate}`);
      console.log(`Coverage: ${result.reportPath}`);
      console.log(`Source read-only verified: ${result.report.sourceManifestReadOnlyVerified}`);
      if (!result.report.sourceManifestReadOnlyVerified) process.exitCode = 1;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
