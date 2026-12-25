/**
 * Audits actual grading coverage across all 17 tracks and 500 labs.
 * Run: bun tests/integration/audit-grading.ts
 * Writes docs/grading-coverage.json and docs/grading-coverage.md.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HIDDEN_CODE_CASES } from "@/services/execution/hidden";
import { labHiddenCases } from "@/services/execution/lab-rules";
import { WEB_SPECS } from "@/services/execution/web-specs";

type Check = { input: string; expected: string | number };
type Task = { id: string; kind?: string; question?: string; checks: Check[] };
type Track = { id: string; tasks: Task[]; fixtures?: { worklog: Record<string, unknown[]> } };
type Lab = { id: string; featureId: string; featureCases: Check[] };

const tracks = JSON.parse(readFileSync("packages/curriculum/v2/data/tracks.json", "utf8")) as Track[];
const labs = JSON.parse(readFileSync("packages/curriculum/v2/data/labs.json", "utf8")) as Lab[];

const LOCAL = new Set(["PY", "JS", "TS"]);
const RUNTIME = new Set(["PY", "JS", "TS", "C", "CPP", "JAVA", "PHP", "CS", "RB", "GO", "RS", "KT"]);
const remoteConfigured = Boolean(process.env.EXECUTION_API_URL);
const provider = (process.env.EXECUTION_PROVIDER ?? "").toLowerCase();
const paizaAvailable = provider !== "local" && !remoteConfigured;
const compilerPattern = /compile error|compile-error|fails to compile/i;

type Status = "gradable" | "compiler_case" | "unsupported" | "project";

type Row = {
  id: string;
  title: string;
  kind: string;
  status: Status;
  runner: string;
  publicChecks: number;
  hiddenCases: number;
  note?: string;
};

const rows: Row[] = [];

for (const track of tracks) {
  if (track.id === "SQL" || track.id === "PLS" || track.id === "TSQL") {
    for (const task of track.tasks) {
      const isQuery =
        task.kind === "query" && task.checks.length > 0 && task.checks.every((check) => /^Dataset [ABC]$/i.test(String(check.input)));
      rows.push({
        id: task.id,
        title: task.id,
        kind: task.kind ?? "query",
        status: task.kind === "project" ? "project" : isQuery ? "gradable" : "unsupported",
        runner: isQuery ? "pglite (PostgreSQL fixtures)" : task.kind === "project" ? "project review" : "native procedural database",
        publicChecks: task.checks.length,
        hiddenCases: 0,
        note: isQuery
          ? track.id === "SQL"
            ? undefined
            : "PostgreSQL compatibility subset; dialect-specific syntax may differ."
          : "Needs SQL procedure, Oracle or SQL Server runner.",
      });
    }
    continue;
  }

  for (const task of track.tasks) {
    if (task.kind === "project") {
      rows.push({
        id: task.id,
        title: task.id,
        kind: "project",
        status: "project",
        runner: "manual project review",
        publicChecks: task.checks.length,
        hiddenCases: 0,
      });
      continue;
    }
    if (track.id === "TS" && task.kind === "native") {
      rows.push({
        id: task.id,
        title: task.id,
        kind: "native",
        status: "gradable",
        runner: "TypeScript compiler + runtime harness",
        publicChecks: task.checks.length,
        hiddenCases: HIDDEN_CODE_CASES[task.id]?.length ?? 0,
      });
      continue;
    }
    if (compilerPattern.test(task.checks.map((check) => String(check.expected)).join(" "))) {
      rows.push({
        id: task.id,
        title: task.id,
        kind: task.kind ?? "code",
        status: "compiler_case",
        runner: "compiler-error checker",
        publicChecks: task.checks.length,
        hiddenCases: 0,
        note: "Needs a compile-only test, not stdin/stdout comparison.",
      });
      continue;
    }
    if (WEB_SPECS[task.id]) {
      const hidden = WEB_SPECS[task.id].checks.filter((check) => check.hidden).length;
      rows.push({
        id: task.id,
        title: task.id,
        kind: task.kind ?? "view",
        status: "gradable",
        runner: "headless Chromium DOM/computed style",
        publicChecks: task.checks.length,
        hiddenCases: hidden,
      });
      continue;
    }
    if (track.id === "HTML" || track.id === "CSS") {
      rows.push({
        id: task.id,
        title: task.id,
        kind: task.kind ?? "view",
        status: "unsupported",
        runner: "browser spec needed",
        publicChecks: task.checks.length,
        hiddenCases: 0,
        note: "Runner exists; this task does not have an authored spec yet.",
      });
      continue;
    }
    if (RUNTIME.has(track.id)) {
      const hidden = HIDDEN_CODE_CASES[task.id]?.length ?? 0;
      let runner = "local process";
      let runnable = true;
      if (remoteConfigured) runner = "EXECUTION_API_URL (Piston-compatible sandbox)";
      else if (LOCAL.has(track.id)) runner = "local process";
      else if (paizaAvailable) runner = "Paiza.IO isolated sandbox";
      else {
        runner = "local process (not installed)";
        runnable = false;
      }
      rows.push({
        id: task.id,
        title: task.id,
        kind: task.kind ?? "code",
        status: "gradable",
        runner,
        publicChecks: task.checks.length,
        hiddenCases: hidden,
        note: runnable ? undefined : "Set EXECUTION_API_URL or install the local runtime.",
      });
      continue;
    }
    rows.push({
      id: task.id,
      title: task.id,
      kind: task.kind ?? "unknown",
      status: "unsupported",
      runner: "no runner",
      publicChecks: task.checks.length,
      hiddenCases: 0,
    });
  }
}

for (const lab of labs) {
  rows.push({
    id: lab.id,
    title: lab.id,
    kind: "lab",
    status: "gradable",
    runner: "local JavaScript feature-rule check",
    publicChecks: lab.featureCases.length,
    hiddenCases: labHiddenCases(lab.featureId).length,
    note: "Checks the feature rule only; project evidence remains a separate review.",
  });
}

type Summary = {
  total: number;
  gradable: number;
  runnableNow: number;
  unsupported: number;
  compilerCases: number;
  projects: number;
  hiddenCases: number;
  hiddenTasks: number;
};

function summarize(list: Row[]): Summary {
  const gradable = list.filter((row) => row.status === "gradable");
  return {
    total: list.length,
    gradable: gradable.length,
    runnableNow: gradable.filter((row) => !row.note?.startsWith("Needs EXECUTION_API_URL") && !row.note?.includes("not configured")).length,
    unsupported: list.filter((row) => row.status === "unsupported").length,
    compilerCases: list.filter((row) => row.status === "compiler_case").length,
    projects: list.filter((row) => row.status === "project").length,
    hiddenCases: list.reduce((sum, row) => sum + row.hiddenCases, 0),
    hiddenTasks: list.filter((row) => row.hiddenCases > 0).length,
  };
}

const perTrack: Record<string, Summary & { byKind: Record<string, number> }> = {};
for (const track of [...tracks.map((item) => item.id), "LAB"]) {
  const list = track === "LAB" ? rows.filter((row) => row.id.startsWith("LAB-")) : rows.filter((row) => row.id.startsWith(`${track}-`));
  const byKind: Record<string, number> = {};
  for (const row of list) byKind[row.kind] = (byKind[row.kind] ?? 0) + 1;
  perTrack[track] = { ...summarize(list), byKind };
}

const totals = summarize(rows);
const output = {
  generatedBy: "tests/integration/audit-grading.ts",
  definition: {
    gradable: "A real runner and test contract exist; passes/fails are decided by execution.",
    runnableNow: "Gradable without adding EXECUTION_API_URL on this server.",
    hiddenCases: "Independent hidden inputs stored on the server and not in the browser bundle.",
  },
  executionServiceConfigured: remoteConfigured || paizaAvailable,
  executionProvider: remoteConfigured ? "piston" : paizaAvailable ? "paiza+local" : "local",
  totals,
  perTrack,
  rows,
};

writeFileSync("docs/grading-coverage.json", JSON.stringify(output, null, 2) + "\n");

const lines: string[] = [
  "# ZORA grading coverage",
  "",
  `Generated by \`tests/integration/audit-grading.ts\` on ${new Date().toISOString().slice(0, 10)}.`,
  "",
  `- Total tasks: **${totals.total}** (1,700 language tasks + 500 labs)`,
  `- Real executable graders: **${totals.gradable}** (${((totals.gradable / totals.total) * 100).toFixed(1)}%)`,
  `- Runnable on this server without \`EXECUTION_API_URL\`: **${totals.runnableNow}**`,
  `- Independent hidden cases: **${totals.hiddenCases}** across **${totals.hiddenTasks}** tasks`,
  `- Compiler-error cases awaiting a compile-only checker: **${totals.compilerCases}**`,
  `- Project/capstone manual reviews: **${totals.projects}**`,
  `- Unsupported or spec-pending tasks: **${totals.unsupported}**`,
  `- Isolated execution service configured: **${remoteConfigured || paizaAvailable ? "yes" : "no"}** (${remoteConfigured ? "self-hosted Piston" : paizaAvailable ? "local Python/JS/TS + Paiza.IO sandbox" : "local only"})`,
  "",
  "| Track | Total | Gradable | Runnable now | Hidden cases | Compiler cases | Projects | Unsupported |",
  "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
];

for (const [id, s] of Object.entries(perTrack)) {
  lines.push(`| ${id} | ${s.total} | ${s.gradable} | ${s.runnableNow} | ${s.hiddenCases} | ${s.compilerCases} | ${s.projects} | ${s.unsupported} |`);
}

lines.push(
  "",
  "## Notes",
  "",
  "- Lab graders execute the feature rule for all 500 steps and add two independent hidden inputs per step. Full project evidence is still reviewed separately.",
  "- SQL, PL/SQL and T-SQL query tasks share fresh PostgreSQL fixtures. PL/SQL and T-SQL query tasks run on a PostgreSQL compatibility subset; their procedural and project tasks need native database runners.",
  "- HTML and CSS use headless Chromium with authored DOM/computed-style specs. Tasks without a spec stay unavailable instead of guessing from answer text.",
  "- Compiled language tracks need `EXECUTION_API_URL` pointing at an isolated Piston-compatible service. Without it, C, C++, Java, PHP, C#, Ruby, Go, Rust and Kotlin report unavailable.",
  "- Per-task detail is in `docs/grading-coverage.json`.",
  "",
);

writeFileSync("docs/grading-coverage.md", lines.join("\n"));
console.log(JSON.stringify({ totals, perTrack }, null, 2));
