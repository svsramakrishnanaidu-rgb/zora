import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { join } from "node:path";

// Only the adapters' fixed filenames are valid, even inside the job directory.
const files = new Set([
  "main.py", "main.js", "learner.mjs", "harness.mjs", "zora.csproj", "Program.cs",
  "learner.go", "harness.go", "go.mod", "learner.rb", "harness.rb", "learner.php", "harness.php",
]);

/** Create bounded UTF-8 text without blocking the server on disk I/O. */
export async function createSource(dir: string, name: string, source: string) {
  if (!files.has(name) || typeof source !== "string" || source.includes("\0")) {
    throw new Error("Invalid runner source");
  }
  if (Buffer.byteLength(source, "utf8") > 2 * 1024 * 1024) throw new Error("Runner source exceeds 2 MiB");
  const bytes = Buffer.from(source, "utf8");
  if (bytes.toString("utf8") !== source) throw new Error("Invalid UTF-8 source");
  const flags = constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW;
  const handle = await open(join(dir, name), flags, 0o600);
  try {
    await handle.writeFile(bytes);
  } finally {
    await handle.close();
  }
}
