import { previewPrivateTs, previewPrivateSql } from "./private-preview";
/**
 * Full grading-accuracy regression for the 400 rebuilt HTML/CSS/TS/SQL tasks.
 *
 * Uses the private reference file in qa/references/ (ignored by git, never
 * shipped to learners). For every task it checks:
 *   - the reference submission passes all 3 public and 2 hidden cases,
 *   - two independent incorrect submissions are rejected as "failed",
 *   - TypeScript tasks also reject a syntax error and a type error,
 *   - Run Code preview works for TypeScript and SQL.
 *
 * Usage:
 *   bun tests/integration/verify-grading-400.ts [--track=HTML] [--limit=N] [--out=docs/x.json]
 */
import fs from "node:fs";
import { performance } from "node:perf_hooks";
import { gradePrivateReference } from "@/services/execution/exec-graders";
import { closeGradingBrowser } from "@/services/execution/rebuilt/browser";

type TaskRef = { code: string; starter: string };
type RefsFile = { tasks: Record<string, TaskRef> };
type SpecFile = Record<string, { kind: string; exportName?: string }>;

const refs = (JSON.parse(fs.readFileSync("qa/references/rebuilt-curriculum.json", "utf8")) as RefsFile).tasks;
const specs = JSON.parse(fs.readFileSync("services/execution/rebuilt/specs.json", "utf8")) as SpecFile;

const args = process.argv.slice(2);
const argValue = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const trackArg = argValue("track")?.toUpperCase();
const limit = Number(argValue("limit") ?? "0");
const fromArg = Number(argValue("from") ?? "0");
const toArg = Number(argValue("to") ?? "0");
const outPath = argValue("out") ?? "docs/grading-accuracy-report.json";
const concurrency = Math.max(1, Number(argValue("concurrency") ?? "4"));

const ids = Object.keys(refs)
  .filter((id) => !trackArg || id.startsWith(`${trackArg}-`))
  .filter((id) => {
    if (!fromArg && !toArg) return true;
    const n = Number(id.split("-")[1]);
    return (!fromArg || n >= fromArg) && (!toArg || n <= toArg);
  })
  .sort()
  .filter((_, index) => !limit || index < limit);

const WRONG_GENERIC: Record<string, string> = {
  HTML: '<!doctype html><html lang="en"><head><title>Wrong</title></head><body><p>Wrong page</p></body></html>',
  CSS: "body { color: red; }",
  SQL: "SELECT * FROM missing_table_xyz;",
};

type IncorrectProbe = { name: string; code: string; expect: "failed" };

function incorrectProbes(id: string, track: string, ref: TaskRef): IncorrectProbe[] {
  const probes: IncorrectProbe[] = [];
  if (ref.starter && ref.starter.trim()) {
    probes.push({ name: "starter", code: ref.starter, expect: "failed" });
  }
  if (track === "TS") {
    probes.push({
      name: "type-error",
      code: `${ref.code}\nexport const __zoraWrongType: number = "not a number";\n`,
      expect: "failed",
    });
    probes.push({ name: "syntax-error", code: "export function ( {\n", expect: "failed" });
  } else {
    probes.push({ name: "generic-wrong", code: WRONG_GENERIC[track] ?? "SELECT 1;", expect: "failed" });
  }
  return probes;
}

type RowResult = { label: string; pass: boolean; expected?: string; actual?: string };
type GradeLike = { status: string; results: RowResult[]; message?: string };

type TaskOutcome = {
  id: string;
  track: string;
  correctPassed: boolean;
  incorrectRejected: boolean;
  probes: { name: string; status: string; rejected: boolean; detail?: string }[];
  publicPassed: number;
  publicExpected: number;
  hiddenPassed: number;
  hiddenExpected: number;
  preview?: { checked: boolean; ok: boolean; detail?: string };
  latencyMs: number;
  errors: string[];
};

function summarize(grade: GradeLike): { publicPassed: number; hiddenPassed: number; publicCount: number; hiddenCount: number } {
  const rows = grade.results ?? [];
  const publicRows = rows.filter((r) => !r.label.startsWith("Hidden test "));
  const hiddenRows = rows.filter((r) => r.label.startsWith("Hidden test "));
  return {
    publicPassed: publicRows.filter((r) => r.pass).length,
    hiddenPassed: hiddenRows.filter((r) => r.pass).length,
    publicCount: publicRows.length,
    hiddenCount: hiddenRows.length,
  };
}

async function runOne(id: string): Promise<TaskOutcome> {
  const track = id.split("-")[0];
  const ref = refs[id];
  const errors: string[] = [];
  const outcome: TaskOutcome = {
    id,
    track,
    correctPassed: false,
    incorrectRejected: true,
    probes: [],
    publicPassed: 0,
    publicExpected: 3,
    hiddenPassed: 0,
    hiddenExpected: 2,
    latencyMs: 0,
    errors,
  };
  if (!ref?.code) {
    errors.push("missing private reference");
    outcome.incorrectRejected = false;
    return outcome;
  }

  // Correct reference submission.
  try {
    const started = performance.now();
    const grade = (await gradePrivateReference(id, ref.code)) as GradeLike;
    outcome.latencyMs = Number((performance.now() - started).toFixed(1));
    const summary = summarize(grade);
    outcome.publicPassed = summary.publicPassed;
    outcome.hiddenPassed = summary.hiddenPassed;
    outcome.correctPassed = grade.status === "passed";
    if (grade.status !== "passed") {
      const failed = (grade.results ?? []).filter((r) => !r.pass).slice(0, 2);
      const detail = failed.map((r) => `${r.label}: expected ${r.expected ?? "?"}, got ${r.actual ?? "?"}`).join(" | ");
      errors.push(`reference ${grade.status}: ${grade.message ?? ""}${detail ? ` :: ${detail}` : ""}`);
    }
    if (grade.status !== "unavailable") {
      if (summary.publicCount !== 3) errors.push(`ran ${summary.publicCount} public cases instead of 3`);
      if (summary.hiddenCount !== 2) errors.push(`ran ${summary.hiddenCount} hidden cases instead of 2`);
    }
  } catch (error) {
    errors.push(`reference threw: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Incorrect submissions must be rejected as failed (not passed, not unavailable).
  for (const probe of incorrectProbes(id, track, ref)) {
    try {
      const grade = (await gradePrivateReference(id, probe.code)) as GradeLike;
      const rejected = grade.status === "failed";
      outcome.probes.push({ name: probe.name, status: grade.status, rejected });
      if (!rejected) {
        outcome.incorrectRejected = false;
        errors.push(`${probe.name} submission got status ${grade.status} instead of failed`);
      }
    } catch (error) {
      outcome.incorrectRejected = false;
      outcome.probes.push({ name: probe.name, status: "threw", rejected: false });
      errors.push(`${probe.name} submission threw: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  // Run Code preview for TypeScript and SQL (HTML/CSS use the client preview).
  if (track === "TS") {
    try {
      const preview = await previewPrivateTs(id, ref.code);
      const ok = preview.ok === true && !preview.timedOut;
      outcome.preview = { checked: true, ok, detail: ok ? undefined : preview.stderr || preview.message };
      if (!ok) errors.push(`preview failed: ${preview.stderr || preview.message || "unknown"}`);
    } catch (error) {
      outcome.preview = { checked: true, ok: false, detail: String(error) };
      errors.push(`preview threw: ${error instanceof Error ? error.message : String(error)}`);
    }
  } else if (track === "SQL") {
    try {
      const preview = await previewPrivateSql(id, ref.code);
      const ok = preview.ok === true;
      outcome.preview = { checked: true, ok, detail: ok ? undefined : preview.error };
      if (!ok) errors.push(`preview failed: ${preview.error || "unknown"}`);
    } catch (error) {
      outcome.preview = { checked: true, ok: false, detail: String(error) };
      errors.push(`preview threw: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  return outcome;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[index].toFixed(1));
}

async function main() {
  const outcomes: TaskOutcome[] = [];
  let next = 0;
  async function worker() {
    for (;;) {
      const index = next++;
      if (index >= ids.length) return;
      const id = ids[index];
      const outcome = await runOne(id);
      outcomes.push(outcome);
      if (!outcome.correctPassed || !outcome.incorrectRejected || outcome.errors.length > 0) {
        console.error(`FAIL ${id}: ${outcome.errors.join(" ; ").slice(0, 500)}`);
      } else if (outcomes.length % 20 === 0) {
        console.error(`progress ${outcomes.length}/${ids.length}`);
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  await closeGradingBrowser();

  outcomes.sort((a, b) => a.id.localeCompare(b.id));
  const trackNames = ["HTML", "CSS", "TS", "SQL"].filter((t) => !trackArg || t === trackArg);
  const tracks: Record<string, unknown> = {};
  let correctPassed = 0;
  let correctTotal = 0;
  let incorrectRejected = 0;
  let incorrectTotal = 0;
  let publicPassed = 0;
  let hiddenPassed = 0;
  let previewsChecked = 0;
  let previewsOk = 0;
  const failures: { id: string; kind: string; detail: string }[] = [];

  for (const track of trackNames) {
    const list = outcomes.filter((o) => o.track === track);
    if (list.length === 0) continue;
    const correct = list.filter((o) => o.correctPassed).length;
    const probeList = list.flatMap((o) => o.probes);
    const rejected = probeList.filter((p) => p.rejected).length;
    const pub = list.reduce((n, o) => n + o.publicPassed, 0);
    const hid = list.reduce((n, o) => n + o.hiddenPassed, 0);
    const latencies = list.map((o) => o.latencyMs);
    const previewList = list.filter((o) => o.preview?.checked);
    const previewOk = previewList.filter((o) => o.preview?.ok).length;
    tracks[track] = {
      tasks: list.length,
      correctPassed: correct,
      correctTotal: list.length,
      incorrectProbes: probeList.length,
      incorrectRejected: rejected,
      falsePositives: probeList.length - rejected,
      falseNegatives: list.length - correct,
      publicCasesPassed: pub,
      publicCasesTotal: list.length * 3,
      hiddenCasesPassed: hid,
      hiddenCasesTotal: list.length * 2,
      previewsChecked: previewList.length,
      previewsPassed: previewOk,
      latencyMs: {
        avg: Number((latencies.reduce((a, b) => a + b, 0) / Math.max(1, latencies.length)).toFixed(1)),
        p50: percentile(latencies, 50),
        p95: percentile(latencies, 95),
        max: percentile(latencies, 100),
      },
    };
    correctPassed += correct;
    correctTotal += list.length;
    incorrectRejected += rejected;
    incorrectTotal += probeList.length;
    publicPassed += pub;
    hiddenPassed += hid;
    previewsChecked += previewList.length;
    previewsOk += previewOk;
    for (const o of list) {
      for (const err of o.errors) failures.push({ id: o.id, kind: err.split(":")[0], detail: err });
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    baselineCommit: "bb25072",
    node: process.version,
    curriculumVersion: 2,
    scope: { tracks: trackNames, tasks: outcomes.length },
    totals: {
      tasks: outcomes.length,
      correctPassed,
      correctTotal,
      incorrectRejected,
      incorrectTotal,
      incorrectSubmissions: incorrectTotal,
      falsePositives: incorrectTotal - incorrectRejected,
      falseNegatives: correctTotal - correctPassed,
      publicCasesPassed: publicPassed,
      publicCasesTotal: outcomes.length * 3,
      hiddenCasesPassed: hiddenPassed,
      hiddenCasesTotal: outcomes.length * 2,
      previewsChecked,
      previewsPassed: previewsOk,
      totalSubmissionsGraded: correctTotal + incorrectTotal,
    },
    tracks,
    failures,
    referenceSource: "qa/references/rebuilt-curriculum.json (private, gitignored, never shipped)",
    tasks: outcomes.map((o) => ({
      id: o.id,
      correctPassed: o.correctPassed,
      incorrectRejected: o.incorrectRejected,
      probes: o.probes.map((p) => ({ name: p.name, status: p.status })),
      publicPassed: o.publicPassed,
      hiddenPassed: o.hiddenPassed,
      preview: o.preview?.checked ? o.preview.ok : undefined,
      latencyMs: o.latencyMs,
      errors: o.errors,
    })),
  };
  fs.mkdirSync("docs", { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report.totals));
  console.log(JSON.stringify(tracks));
  console.log(`Wrote ${outPath} with ${failures.length} failures`);
  if (failures.length > 0) process.exit(1);
}

main().catch((error) => {
  console.error("verify-grading-400 crashed:", error);
  process.exit(1);
});
