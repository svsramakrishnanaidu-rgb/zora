import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createSource } from "@/services/execution/private-file";

const dir = await mkdtemp(join(tmpdir(), "zora-source-test-"));
try {
  const file = join(dir, "learner.rb");
  await createSource(dir, "learner.rb", "puts 'hello'");
  if (process.platform !== "win32") assert.equal((await stat(file)).mode & 0o777, 0o600);
  await assert.rejects(createSource(dir, "learner.rb", "replacement"), { code: "EEXIST" });
  assert.equal(await readFile(file, "utf8"), "puts 'hello'");
  await assert.rejects(createSource(dir, "unknown.txt", "data"), /Invalid runner/);
  await assert.rejects(createSource(dir, "main.py", "a\0b"), /Invalid runner/);
  await assert.rejects(createSource(dir, "main.js", "x".repeat(2097153)), /exceeds/);
  await assert.rejects(createSource(dir, "main.js", "\ud800"), /UTF-8/);
  console.log("Private source checks passed");
} finally {
  await rm(dir, { recursive: true, force: true });
}
