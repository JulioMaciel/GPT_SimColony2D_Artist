import { EvaluationProvider } from "../../tools/evaluation-provider.ts";

const folder = process.argv[2];
const provider = {
  async request() {
    process.stdout.write("PAID_ATTEMPT_STARTED\n");
    await new Promise(() => {});
  },
};

await new EvaluationProvider(provider, folder, { images: 0, text: 1 })
  .scoped("interrupted-run")
  .request([], { signal: new AbortController().signal });
