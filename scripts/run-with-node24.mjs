// Runs a command with the pinned Node.js 24 LTS runtime.
// Order: .tools/node24/node.exe (project-local), then the current node when it
// is version 24, then the system node. Node 27 alpha breaks Next.js 16 server
// rendering, so the app must start on a stable LTS release.
// Usage: node scripts/run-with-node24.mjs <script> [...args]
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const local = join(root, ".tools", "node24", process.platform === "win32" ? "node.exe" : "bin/node");
const [command, ...args] = process.argv.slice(2);

if (!command) {
  console.error("Usage: node scripts/run-with-node24.mjs <script> [...args]");
  process.exit(2);
}

let runtime = process.execPath;
if (existsSync(local)) runtime = local;
else if (!/^v24\./.test(process.version)) {
  console.warn(`[run-with-node24] Node 24 not found. Current runtime is ${process.version}. Run: npx playwright --version / see docs/deployment-requirements.md`);
}

const child = spawn(runtime, [command, ...args], { cwd: root, stdio: "inherit", env: process.env });
child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 1);
});
