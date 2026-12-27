/**
 * Resumable production grading verifier.
 *
 * Runs a list of { taskId, code } solutions against the production Check Answer
 * endpoint in controlled, rate-limited batches and saves a checkpoint so an
 * interrupted run can resume. Usage:
 *   bun tests/integration/verify-production-batch.ts --input=solutions.json --checkpoint=docs/prod-verify-checkpoint.json --batch=5 --delay=1000
 *
 * Input file: JSON array of { taskId: string, code: string }.
 * Output: docs/prod-verify-results.json with per-task status and a failure list.
 *
 * Notes:
 *  - The grader endpoint needs no auth for grading (XP is only awarded to a
 *    signed-in account, which this script does not use).
 *  - Keep --batch small (3-5) to stay inside Paiza guest-key limits.
 *  - Resume by re-running with the same --checkpoint; completed tasks are skipped.
 */
import fs from "node:fs";

type Solution = { taskId: string; code: string };
type Result = { taskId: string; status: string; error?: string; at: string };

const arg = (name: string, fallback: string) => {
  const hit = process.argv.find((item) => item.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};

const inputPath = arg("input", "");
const checkpointPath = arg("checkpoint", "docs/prod-verify-checkpoint.json");
const resultsPath = arg("results", "docs/prod-verify-results.json");
const batchSize = Math.max(1, Number(arg("batch", "3")));
const delayMs = Math.max(0, Number(arg("delay", "1000")));
const baseUrl = arg("url", "https://zora-snowy.vercel.app/api/curriculum/check");

if (!inputPath) {
  console.error("Missing --input=<solutions.json>");
  process.exit(2);
}

const solutions = JSON.parse(fs.readFileSync(inputPath, "utf8")) as Solution[];
let completed: Set<string> = new Set();
const results: Result[] = [];
if (fs.existsSync(checkpointPath)) {
  try {
    const cp = JSON.parse(fs.readFileSync(checkpointPath, "utf8"));
    completed = new Set(cp.completed ?? []);
    if (Array.isArray(cp.results)) results.push(...cp.results);
    console.log(`Resuming: ${completed.size}/${solutions.length} already done.`);
  } catch {
    completed = new Set();
  }
}
const byId = new Map(results.map((r) => [r.taskId, r]));

async function post(taskId: string, code: string): Promise<string> {
  const body = JSON.stringify({ taskId, code });
  const res = await fetch(baseUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
  const text = await res.text();
  try {
    return JSON.parse(text).status ?? `http_${res.status}`;
  } catch {
    return `parse_error:${text.slice(0, 80)}`;
  }
}

function save() {
  fs.writeFileSync(checkpointPath, JSON.stringify({ completed: [...completed], results }, null, 2));
  fs.writeFileSync(resultsPath, JSON.stringify({ generatedAt: new Date().toISOString(), total: solutions.length, completed: completed.size, results }, null, 2));
}

let i = 0;
while (i < solutions.length) {
  const batch = solutions.slice(i, i + batchSize).filter((s) => !completed.has(s.taskId));
  if (batch.length === 0) { i += batchSize; continue; }
  const batchResults = await Promise.all(
    batch.map(async (s) => {
      try {
        const status = await post(s.taskId, s.code);
        return { taskId: s.taskId, status, at: new Date().toISOString() } as Result;
      } catch (error) {
        return { taskId: s.taskId, status: "error", error: String(error), at: new Date().toISOString() } as Result;
      }
    }),
  );
  for (const r of batchResults) {
    completed.add(r.taskId);
    byId.set(r.taskId, r);
    const idx = results.findIndex((x) => x.taskId === r.taskId);
    if (idx >= 0) results[idx] = r; else results.push(r);
    if (r.status !== "passed") console.log(`FAIL ${r.taskId}: ${r.status}`);
  }
  save();
  i += batchSize;
  if (i < solutions.length) await new Promise((resolve) => setTimeout(resolve, delayMs));
  if (completed.size % 25 === 0) console.log(`progress: ${completed.size}/${solutions.length}`);
}

const failed = results.filter((r) => r.status !== "passed");
console.log(`done: ${completed.size}/${solutions.length}, failures: ${failed.length}`);
if (failed.length) {
  console.log("failed ids:", failed.map((f) => f.taskId).join(", "));
  process.exit(1);
}
