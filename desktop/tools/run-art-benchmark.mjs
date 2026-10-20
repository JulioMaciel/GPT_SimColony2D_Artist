import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url);
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(require("electron"), [path.resolve("tools/art-benchmark.cjs"), ...process.argv.slice(2)], { env, stdio: "inherit", windowsHide: true });
child.on("exit", (code) => process.exit(code ?? 1));
