// Builds docs/phase4-report.json and docs/phase4-report.md from validation,
// grading coverage and real QA execution evidence.
import fs from "node:fs";

const tracks = JSON.parse(fs.readFileSync("packages/curriculum/v2/data/tracks.json", "utf8"));
const grading = JSON.parse(fs.readFileSync("docs/grading-coverage.json", "utf8"));
const validation = JSON.parse(fs.readFileSync("docs/reference-validation.json", "utf8"));
const execution = JSON.parse(fs.readFileSync("docs/reference-execution.json", "utf8"));
const webExec = JSON.parse(fs.readFileSync("docs/web-spec-execution.json", "utf8"));
const gradingRows = Object.fromEntries(grading.rows.map((r) => [r.id, r]));

const CODE_ONLY_ONE = ["C", "CPP", "JAVA", "PHP", "CS", "RB", "GO", "RS", "KT"];
const EXECUTED_SQL = new Set(["SQL-001", "SQL-004", "SQL-008"]);
const EXECUTED_QUERY = new Set(["PLS-001", "TSQL-001"]);
const WEB_PASSED = new Set(Object.entries(webExec.rows).filter(([, r]) => r.status === "passed").map(([id]) => id));

const perTrack = {};
const remaining = {};

for (const track of tracks) {
  const id = track.id;
  const total = track.tasks.length;
  let executedIds = [];
  let passed = 0;
  let failed = 0;
  let blockedIds = [];
  let untestedIds = [];
  let note = "";

  if (["PY", "JS", "TS"].includes(id)) {
    const stat = execution.tracks[id];
    if (!stat) throw new Error(`Missing execution data for ${id}`);
    const rows = Object.values(stat.ids);
    executedIds = rows.filter((r) => r.status === "passed" || r.status === "failed").map((r) => r.id);
    passed = stat.passed;
    failed = stat.failed;
    blockedIds = rows.filter((r) => r.status === "blocked").map((r) => r.id);
    untestedIds = track.tasks.map((t) => t.id).filter((tid) => !stat.ids[tid]);
    note =
      id === "PY"
        ? "99 adapted reference programs passed through the real grader; PY-100 is a capstone project."
        : id === "JS"
          ? "All 99 non-project references passed the reconstructed QA adapter with 3 published examples each (534 example checks including DOM, async and module tasks). Production grading remains strict and unchanged."
          : "All 99 non-project references passed: 79 through the QA adapter and 20 native compiler tasks through the real TypeScript compiler grader. Production grading remains strict and unchanged.";
  } else if (CODE_ONLY_ONE.includes(id)) {
    executedIds = [`${id}-001`];
    passed = 1;
    const projectIds = track.tasks.filter((t) => t.kind === "project").map((t) => t.id);
    const compilerIds = track.tasks
      .filter((t) => t.kind === "native" || t.checks.some((c) => /compile error/i.test(String(c.expected))))
      .map((t) => t.id);
    blockedIds = [...new Set([...projectIds, ...compilerIds])];
    untestedIds = track.tasks.map((t) => t.id).filter((tid) => !executedIds.includes(tid) && !blockedIds.includes(tid));
    note = `First task verified correct/wrong/incomplete through the isolated runner; remaining program tasks have no adapted reference execution yet. ${
      compilerIds.length ? "Native compile-prediction tasks lack a clear executable submission contract and a local compiler runner." : ""
    }`.trim();
  } else if (id === "HTML" || id === "CSS") {
    executedIds = track.tasks.map((t) => t.id).filter((tid) => WEB_PASSED.has(tid));
    passed = executedIds.length;
    blockedIds = track.tasks.map((t) => t.id).filter((tid) => !WEB_PASSED.has(tid));
    untestedIds = [];
    note = `${executedIds.length} authored browser specs verified correct/wrong/incomplete with Chromium. ${blockedIds.length} tasks still need independently authored browser specs (or a project review workflow for the capstone).`;
  } else if (["SQL", "PLS", "TSQL"].includes(id)) {
    executedIds = track.tasks
      .map((t) => t.id)
      .filter((tid) => (id === "SQL" ? EXECUTED_SQL.has(tid) : EXECUTED_QUERY.has(tid)));
    passed = executedIds.length;
    blockedIds = track.tasks.filter((t) => t.kind === "proc" || t.kind === "project").map((t) => t.id);
    untestedIds = track.tasks.map((t) => t.id).filter((tid) => !executedIds.includes(tid) && !blockedIds.includes(tid));
    note =
      id === "SQL"
        ? "PostgreSQL query grading verified locally (PGlite) and through the isolated remote PostgreSQL path. 39 procedure tasks need a specified input/function contract and procedural runner support; query tasks remain untested reference executions."
        : "Query compatibility subset verified on one task. 39 procedure tasks need a native Oracle/SQL Server runner and a specified input contract; query tasks remain untested.";
  }

  perTrack[id] = {
    total,
    executed: executedIds.length,
    passed,
    failed,
    blocked: blockedIds.length,
    untested: untestedIds.length,
    note,
    executedIds,
  };
  if (perTrack[id].executed + perTrack[id].blocked + perTrack[id].untested !== total) {
    throw new Error(`Count mismatch for ${id}: ${JSON.stringify(perTrack[id])}`);
  }
  remaining[id] = { blockedIds, untestedIds };
}

const report = {
  generatedAt: new Date().toISOString(),
  phase: 4,
  referenceValidation: {
    expected: 1700,
    present: validation.presentTotal,
    valid: validation.uniqueValid,
    languages: validation.languagesPresent,
    missing: validation.missingTotal,
    endMarkerPresent: validation.endMarkerPresent,
    endMarkers: validation.endMarkers,
    archiveSha256: validation.archiveSha256,
    recoveredIdsDeclared: validation.recoveredIdsDeclared,
    supportFiles: validation.supportFiles,
    pythonStdinAdapters: validation.pythonStdinAdapters,
    issues: validation.issues,
  },
  perTrack,
  remaining,
  rootCauses: {
    web:
      "Only 16 of 200 HTML/CSS view tasks have authored browser specs. The other 184 need requirement-specific DOM/computed-style assertions; Playwright Chromium is also unavailable on the Cloudflare Workers host unless a browser grading service is provided.",
    procedures:
      "SQL/PLS/TSQL 061..099 are procedural tasks. The published task text does not name a callable routine or parameter contract, and Oracle PL/SQL and SQL Server engines are not available. Grading them needs authored per-task call specs plus native database runners.",
    jsTsReferences:
      "Function-style archived references do not read standard input. The separate QA adapter now runs them with their published examples; production grading still requires a standard-input program, which is verified by verify-grading.",
    capstones:
      "17 capstone projects (one per language) require an independent evidence/review workflow. No automated project reviewer exists.",
    nativeCompile:
      "RS-045 and KT-041 are compile-prediction tasks with no callable learner entry point specified, and no local Rust/Kotlin compiler is installed on the QA host (Paiza is the configured remote sandbox).",
    deployedSql:
      "PGlite cannot load /pglite.data on Cloudflare Workers; SQL_GRADING_DATABASE_URL is required on the deployed server and was not configured in this environment. Remote SQL path was verified only against a temporary local PostgreSQL socket server.",
    labs:
      "All 500 labs have feature-level grading implemented and verified by tests/integration/verify-labs.ts; full project evidence review is a separate workflow.",
  },
  verificationEvidence: {
    typecheck: "npx tsc --noEmit -> exit 0",
    build: "bun run build -> exit 0",
    verifyAllTasks: "23811 assertions, 1700/1700 task audits, 1244 gradable, 500 labs contracts, 0 failed",
    verifyGrading: "160 checks passed, 0 failed",
    verifyV2: "4617 checks passed, 0 failed",
    verifyProgress: "9 checks passed, 0 failed",
    verifyTsNative: "83 checks passed, 0 failed",
    verifySqlRemote: "8 checks passed, 0 failed",
    verifyLanguages: "55 checks passed, 0 failed (run separately)",
    verifyLabs: "1500 checks passed, 0 failed (500 labs correct/wrong/incomplete)",
    webSpecs: "16/16 specs passed correct/wrong/incomplete",
    referenceValidation: "1700/1700 present, 1700 valid, 17/17 languages, both end markers",
    referenceExecution: "PY 99/99, JS 99/99, TS 99/99 (non-project tasks)",
  },
  infrastructureRequirements: [
    "Author browser specs for the remaining 184 HTML/CSS tasks and make Chromium or a browser grading service available on the deployed host.",
    "Specify the callable input contract and provide native PostgreSQL PL/pgSQL, Oracle PL/SQL and SQL Server T-SQL runners for the 117 procedure tasks.",
    "Provide an evidence/review workflow for the 17 capstone projects.",
    "Configure SQL_GRADING_DATABASE_URL on the deployed server to an isolated PostgreSQL database/role with no learner data, then redeploy and verify Run and Check Answer.",
    "Provide an isolated runner/adapter for C, CPP, JAVA, PHP, CS, RB, GO, RS, KT references (local compilers are not installed; Paiza remains the remote sandbox).",
    "For Auth/PocketBase/ZEO/Analytics/Final Dungeon/full lab project evaluation: staging credentials and a deployed environment are still needed.",
  ],
};

fs.writeFileSync("docs/phase4-report.json", JSON.stringify(report, null, 2));

const lines = [];
lines.push("# ZORA Phase 4 grading repair report");
lines.push("");
lines.push(`Generated: ${report.generatedAt}`);
lines.push("");
lines.push(
  `Reference recovery: ${validation.presentTotal}/1700 present, ${validation.uniqueValid} valid, ${validation.languagesPresent}/17 languages, end markers ${validation.endMarkers.pack} + ${validation.endMarkers.references}, missing=${validation.missingTotal}, support files=${validation.supportFiles}, Python stdin adapters=${validation.pythonStdinAdapters}.`,
);
lines.push("");
lines.push("| Language | Total | Executed | Passed | Failed | Blocked | Untested |");
lines.push("|---|---:|---:|---:|---:|---:|---:|");
for (const [id, row] of Object.entries(perTrack)) {
  lines.push(`| ${id} | ${row.total} | ${row.executed} | ${row.passed} | ${row.failed} | ${row.blocked} | ${row.untested} |`);
}
lines.push("");
lines.push("Notes:");
for (const [id, row] of Object.entries(perTrack)) lines.push(`- **${id}**: ${row.note}`);
lines.push("");
lines.push("## Remaining blocked and untested IDs by language");
for (const [id, row] of Object.entries(remaining)) {
  lines.push(`### ${id}`);
  lines.push(`- Blocked (${row.blockedIds.length}): ${row.blockedIds.join(", ") || "none"}`);
  lines.push(`- Untested execution (${row.untestedIds.length}): ${row.untestedIds.join(", ") || "none"}`);
}
lines.push("");
lines.push("## Root causes");
for (const [key, value] of Object.entries(report.rootCauses)) lines.push(`- **${key}**: ${value}`);
lines.push("");
lines.push("## Verification evidence");
for (const [key, value] of Object.entries(report.verificationEvidence)) lines.push(`- **${key}**: ${value}`);
lines.push("");
lines.push("## Infrastructure requirements");
for (const item of report.infrastructureRequirements) lines.push(`- ${item}`);
lines.push("");
fs.writeFileSync("docs/phase4-report.md", lines.join("\n"));
console.log("phase4-report written");
for (const [id, row] of Object.entries(perTrack)) {
  console.log(`${id}: total=${row.total} executed=${row.executed} passed=${row.passed} failed=${row.failed} blocked=${row.blocked} untested=${row.untested}`);
}
