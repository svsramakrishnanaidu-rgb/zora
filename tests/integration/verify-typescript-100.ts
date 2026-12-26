import { previewPrivateTs } from "./private-preview";
/**
 * TypeScript 100-task verification.
 *
 * Usage: bun tests/integration/verify-typescript-100.ts
 * Writes docs/typescript-100-report.json. Uses only the private QA references
 * and local graders; no production data is touched.
 */
import fs from "node:fs";
import { gradePrivateReference } from "@/services/execution/exec-graders";
import { applyCheckOutcome, defaultV2, levelInfo } from "@/packages/curriculum/v2/engine";
import type { GradeResult } from "@/packages/curriculum/v2/grading";

type TrackTask = { id: string; starterCode: string; checks: { input: string; expected: string }[] };
const tracks = JSON.parse(fs.readFileSync("packages/curriculum/v2/data/tracks.json", "utf8")) as Array<{ id: string; tasks: TrackTask[] }>;
const tsTrack = tracks.find((track) => track.id === "TS")!;
const refs = (JSON.parse(fs.readFileSync("qa/references/rebuilt-curriculum.json", "utf8")) as { tasks: Record<string, { code: string }> }).tasks;
const specs = JSON.parse(fs.readFileSync("services/execution/rebuilt/specs.json", "utf8")) as Record<string, { env?: string }>;

function normalizeExpected(value: string): string {
  try {
    const parsed = JSON.parse(value) as unknown;
    if (typeof parsed === "string") return parsed;
    if (parsed === null) return "null";
    if (typeof parsed === "object") return JSON.stringify(parsed);
    return String(parsed);
  } catch {
    return value;
  }
}

const report = {
  totalTasks: tsTrack.tasks.length,
  referencesPresent: 0,
  correctPassed: 0,
  incorrectRejected: 0,
  customTasksVerified: 0,
  customChecksPassed: 0,
  customChecksTotal: 0,
  publicCases: 0,
  hiddenCases: 0,
  infrastructureFailures: 0,
  domTasks: [] as { taskId: string; status: string; rows: number; chromium: boolean }[],
  failures: [] as string[],
};

const correctFailures: string[] = [];
for (const task of tsTrack.tasks) {
  const ref = refs[task.id]?.code;
  if (!ref) {
    report.failures.push(`${task.id}: missing reference`);
    continue;
  }
  report.referencesPresent += 1;
  const result: GradeResult = await gradePrivateReference(task.id, ref);
  if (result.status === "unavailable") report.infrastructureFailures += 1;
  if (result.status !== "passed") {
    correctFailures.push(`${task.id}: ${result.status} ${result.message} ${result.results[0]?.actual ?? ""}`);
    continue;
  }
  const publicRows = result.results.filter((row) => !row.label.startsWith("Hidden test"));
  const hiddenRows = result.results.filter((row) => row.label.startsWith("Hidden test"));
  report.publicCases += publicRows.length;
  report.hiddenCases += hiddenRows.length;
  if (result.results.length === 5 && result.results.every((row) => row.pass)) report.correctPassed += 1;
  else correctFailures.push(`${task.id}: expected 5 passed rows, got ${JSON.stringify(result.results.map((row) => row.pass))}`);
  if (specs[task.id]?.env === "dom") {
    report.domTasks.push({ taskId: task.id, status: result.status, rows: result.results.length, chromium: result.results.length === 5 && result.results.every((row) => row.pass) });
  }
}
report.failures.push(...correctFailures);

for (const task of tsTrack.tasks) {
  const result = await gradePrivateReference(task.id, task.starterCode);
  if (result.status === "unavailable") report.infrastructureFailures += 1;
  if (result.status === "failed") report.incorrectRejected += 1;
  else report.failures.push(`${task.id}: starter code was not rejected (${result.status})`);
}

for (const task of tsTrack.tasks) {
  const ref = refs[task.id]?.code;
  if (!ref) continue;
  let taskVerified = false;
  for (const check of task.checks) {
    report.customChecksTotal += 1;
    const run = await previewPrivateTs(task.id, ref, check.input);
    if (!run.validationError && run.inputSource === "custom" && run.ok && run.actual !== undefined) {
      const expected = normalizeExpected(check.expected);
      if (run.actual === expected) {
        report.customChecksPassed += 1;
        taskVerified = true;
      } else {
        report.failures.push(`${task.id} custom ${check.input}: actual ${JSON.stringify(run.actual)} != expected ${JSON.stringify(expected)}`);
      }
    } else {
      report.failures.push(`${task.id} custom ${check.input}: ok=${run.ok} message=${run.message ?? ""} validation=${run.validationError ?? ""}`);
    }
  }
  if (taskVerified) report.customTasksVerified += 1;
}

const acceptance = [
  { task: "TS-001", input: "formatTicket(Dev)", expected: "Ticket - Dev" },
  { task: "TS-002", input: "areaRectangle(5.5, 2)", expected: "11" },
  { task: "TS-002", input: "areaRectangle(8, 7)", expected: "56" },
  { task: "TS-002", input: "areaRectangle(0, 9)", expected: "0" },
];
const acceptanceResults = [];
for (const item of acceptance) {
  const run = await previewPrivateTs(item.task, refs[item.task].code, item.input);
  const pass = run.ok && run.actual === item.expected && run.inputSource === "custom";
  acceptanceResults.push({ ...item, pass, actual: run.actual, executedInput: run.executedInput, inputSource: run.inputSource });
  if (!pass) report.failures.push(`acceptance ${item.task} ${item.input}: ${JSON.stringify(run)}`);
}

const invalid = await previewPrivateTs("TS-002", refs["TS-002"].code, "areaRectangle(5.5, )");
const invalidPass = !invalid.ok && Boolean(invalid.validationError) && invalid.validationError?.includes("cannot be empty");
if (!invalidPass) report.failures.push(`invalid input validation failed: ${JSON.stringify(invalid)}`);
const missing = await previewPrivateTs("TS-002", refs["TS-002"].code, "areaRectangle(1)");
if (missing.ok || !missing.validationError) report.failures.push(`missing argument validation failed: ${JSON.stringify(missing)}`);
const sample = await previewPrivateTs("TS-001", refs["TS-001"].code, "");
if (!sample.ok || sample.inputSource !== "first-sample") report.failures.push(`first-sample default failed: ${JSON.stringify(sample)}`);

const compile = await gradePrivateReference("TS-001", 'export function formatTicket(name: number): string { return name; }');
if (compile.status !== "failed" || !JSON.stringify(compile).includes("TypeScript compile error")) {
  report.failures.push(`compiler diagnostic check failed: ${JSON.stringify(compile)}`);
}
const runtime = await gradePrivateReference("TS-001", 'export function formatTicket(name: string): string { throw new Error("boom"); }');
if (runtime.status !== "failed" || !JSON.stringify(runtime).includes("Runtime error: boom")) {
  report.failures.push(`runtime diagnostic check failed: ${JSON.stringify(runtime)}`);
}

// Duplicate XP prevention and progression.
let state = defaultV2();
const first = applyCheckOutcome(state, "TS-001", "passed");
state = first.state;
const beforeLevel = levelInfo(state);
const second = applyCheckOutcome(state, "TS-001", "passed");
state = second.state;
const uniqueLedger = Object.keys(state.ledger).filter((key) => key === "win:TS-001").length;
const duplicatePrevented = uniqueLedger === 1 && Object.keys(state.completions).length === 1 && !second.advanced;
const firstXp = beforeLevel.xpEarned;
if (!duplicatePrevented || firstXp !== 10) {
  report.failures.push(`xp duplicate prevention failed: uniqueLedger=${uniqueLedger} xp=${firstXp} advancedAgain=${second.advanced}`);
}

const out = {
  ...report,
  acceptance: acceptanceResults,
  validationChecks: {
    invalidArgumentRejected: invalidPass,
    missingArgumentRejected: !missing.ok && Boolean(missing.validationError),
    firstSampleWhenEmpty: sample.ok && sample.inputSource === "first-sample",
  },
  diagnostics: {
    compilerRejected: compile.status === "failed" && JSON.stringify(compile).includes("TypeScript compile error"),
    runtimeReported: runtime.status === "failed" && JSON.stringify(runtime).includes("Runtime error: boom"),
  },
  xp: { duplicatePrevented, firstAward: firstXp },
  summary: {
    correct: `${report.correctPassed}/100`,
    incorrect: `${report.incorrectRejected}/100`,
    custom: `${report.customTasksVerified}/100`,
    public: report.publicCases,
    hidden: report.hiddenCases,
    infrastructureFailures: report.infrastructureFailures,
    dom: `${report.domTasks.filter((item) => item.chromium).length}/10`,
  },
};
fs.mkdirSync("docs", { recursive: true });
fs.writeFileSync("docs/typescript-100-report.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out.summary));
console.log(`failures=${report.failures.length}`);
for (const failure of report.failures.slice(0, 30)) console.log("FAIL", failure);
process.exit(report.failures.length === 0 ? 0 : 1);
