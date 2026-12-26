/**
 * Runtime QA for the rebuilt 400-task HTML/CSS/TS/SQL curriculum.
 *
 * For every task this executes the private reference through the real
 * server-side grader (local graders without external provider fallback):
 *   - reference must pass all 3 public + 2 hidden cases
 *   - a deliberately wrong submission must be rejected as failed
 * It writes counts and failure messages only (never reference source) to
 * docs/rebuilt-curriculum-qa.json (or docs/rebuilt-curriculum-qa-<track>.json
 * when run with --track=HTML).
 *
 * Usage: bun tests/integration/qa-rebuilt-curriculum.ts [--track=HTML|CSS|TS|SQL]
 */
import fs from "node:fs";
import { gradePrivateReference } from "@/services/execution/exec-graders";

type RefMap = Record<string, { code: string; starter: string }>;

const refs = (
  JSON.parse(fs.readFileSync("qa/references/rebuilt-curriculum.json", "utf8")) as {
    tasks: RefMap;
  }
).tasks;

const args = process.argv.slice(2);
const trackArg = args.find((a) => a.startsWith("--track="))?.split("=")[1]?.toUpperCase();
const limitArg = Number(args.find((a) => a.startsWith("--limit="))?.split("=")[1] ?? "0");
const concurrency = Math.max(1, Number(process.env.QA_CONCURRENCY ?? "4"));

const allIds = Object.keys(refs).sort();
const ids = allIds
  .filter((id) => !trackArg || id.startsWith(`${trackArg}-`))
  .filter((_, i) => !limitArg || i < limitArg);

const WRONG: Record<string, string> = {
  HTML: '<!doctype html><html lang="en"><head><title>Wrong</title></head><body><p>Wrong page</p></body></html>',
  CSS: "body { color: red; }",
  SQL: "SELECT 1;",
};

type TaskOutcome = {
  id: string;
  ok: boolean;
  referencePassed: boolean;
  publicPassed: number;
  hiddenPassed: number;
  wrongRejected: boolean;
  errors: string[];
};

const outcomes: TaskOutcome[] = [];
let next = 0;

async function runOne(id: string): Promise<TaskOutcome> {
  const track = id.split("-")[0];
  const ref = refs[id];
  const errors: string[] = [];
  let publicPassed = 0;
  let hiddenPassed = 0;
  let referencePassed = false;
  let wrongRejected = false;

  if (!ref?.code) {
    return {
      id,
      ok: false,
      referencePassed: false,
      publicPassed: 0,
      hiddenPassed: 0,
      wrongRejected: false,
      errors: ["missing private reference"],
    };
  }

  try {
    const result = await gradePrivateReference(id, ref.code);
    referencePassed = result.status === "passed";
    if (!referencePassed) {
      const failed = result.results.filter((row) => !row.pass);
      const detail = failed
        .slice(0, 2)
        .map((row) => `${row.label}: expected ${row.expected ?? "?"}, got ${row.actual ?? "?"}`)
        .join(" | ");
      errors.push(`reference ${result.status}: ${result.message}${detail ? ` :: ${detail}` : ""}`);
    }
    const publicRows = result.results.filter((row) => row.label.startsWith("Test "));
    const hiddenRows = result.results.filter((row) => row.label.startsWith("Hidden test "));
    publicPassed = publicRows.filter((row) => row.pass).length;
    hiddenPassed = hiddenRows.filter((row) => row.pass).length;
    if (result.status !== "unavailable") {
      if (publicRows.length !== 3) errors.push(`reference ran ${publicRows.length} public cases instead of 3`);
      if (hiddenRows.length !== 2) errors.push(`reference ran ${hiddenRows.length} hidden cases instead of 2`);
    }
  } catch (error) {
    errors.push(`reference threw: ${error instanceof Error ? error.message : String(error)}`);
  }

  try {
    const wrongCode = track === "TS" ? ref.starter : (WRONG[track] ?? "SELECT 1;");
    const result = await gradePrivateReference(id, wrongCode);
    wrongRejected = result.status === "failed";
    if (result.status === "passed") errors.push("wrong submission passed");
    if (result.status === "unavailable") errors.push(`wrong submission unavailable: ${result.message}`);
  } catch (error) {
    errors.push(`wrong submission threw: ${error instanceof Error ? error.message : String(error)}`);
  }

  return {
    id,
    ok: referencePassed && wrongRejected && publicPassed === 3 && hiddenPassed === 2 && errors.length === 0,
    referencePassed,
    publicPassed,
    hiddenPassed,
    wrongRejected,
    errors,
  };
}

async function worker() {
  for (;;) {
    const index = next;
    next += 1;
    if (index >= ids.length) return;
    const id = ids[index];
    const outcome = await runOne(id);
    outcomes.push(outcome);
    if (!outcome.ok) {
      console.error(`FAIL ${id}: ${outcome.errors.join(" ; ").slice(0, 500)}`);
    } else if (outcomes.length % 20 === 0) {
      console.error(`progress ${outcomes.length}/${ids.length}`);
    }
  }
}

async function main() {
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  outcomes.sort((a, b) => a.id.localeCompare(b.id));
  const tracks: Record<string, { tasks: number; passed: number; publicCases: number; hiddenCases: number; wrongRejected: number }> = {};
  for (const outcome of outcomes) {
    const track = outcome.id.split("-")[0];
    tracks[track] ??= { tasks: 0, passed: 0, publicCases: 0, hiddenCases: 0, wrongRejected: 0 };
    const stat = tracks[track];
    stat.tasks += 1;
    if (outcome.ok) stat.passed += 1;
    stat.publicCases += outcome.publicPassed;
    stat.hiddenCases += outcome.hiddenPassed;
    if (outcome.wrongRejected) stat.wrongRejected += 1;
  }
  const totals = {
    tasks: outcomes.length,
    passed: outcomes.filter((o) => o.ok).length,
    failed: outcomes.filter((o) => !o.ok).length,
    publicCases: outcomes.reduce((n, o) => n + o.publicPassed, 0),
    hiddenCases: outcomes.reduce((n, o) => n + o.hiddenPassed, 0),
    wrongRejected: outcomes.filter((o) => o.wrongRejected).length,
  };
  const report = {
    generatedAt: new Date().toISOString(),
    curriculumVersion: 2,
    exerciseVersion: "2026.12-rebuild-1",
    tracks,
    totals,
    failures: outcomes.filter((o) => !o.ok).map((o) => ({ id: o.id, errors: o.errors })),
  };
  fs.mkdirSync("docs", { recursive: true });
  const outPath = trackArg && outcomes.length < 400 ? `docs/rebuilt-curriculum-qa-${trackArg}.json` : "docs/rebuilt-curriculum-qa.json";
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ outPath, tracks, totals, failureCount: report.failures.length }));
  if (report.failures.length > 0) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
