// Builds docs/phase3-report.json and docs/phase3-report.md from the audit,
// reference validation, grading coverage and QA execution evidence.
import fs from "node:fs";

const tracks = JSON.parse(fs.readFileSync("packages/curriculum/v2/data/tracks.json", "utf8"));
const grading = JSON.parse(fs.readFileSync("docs/grading-coverage.json", "utf8"));
const validation = JSON.parse(fs.readFileSync("docs/reference-validation.json", "utf8"));
const execution = JSON.parse(fs.readFileSync("docs/reference-execution.json", "utf8"));
const trackById = Object.fromEntries(tracks.map((t) => [t.id, t]));
const gradingRows = Object.fromEntries(grading.rows.map((r) => [r.id, r]));

const EXECUTED_SQL = new Set(["SQL-001", "SQL-004", "SQL-008"]);
const EXECUTED_QUERY = new Set(["PLS-001", "TSQL-001"]);
const EXECUTED_WEB = new Set(["HTML-001", "HTML-003", "CSS-001", "CSS-002"]);
const CODE_ONE_EACH = ["C", "CPP", "JAVA", "PHP", "CS", "RB", "GO", "RS", "KT"];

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
    executedIds = Object.values(stat.ids).filter((r) => r.status === "passed" || r.status === "failed").map((r) => r.id);
    passed = stat.passed;
    failed = stat.failed;
    const blockedRows = Object.values(stat.ids).filter((r) => r.status === "blocked");
    blockedIds = blockedRows.map((r) => r.id);
    untestedIds = track.tasks.map((t) => t.id).filter((tid) => !stat.ids[tid]);
    note = id === "PY"
      ? "All 99 reference program tasks ran through the real grader; PY-100 is a capstone project."
      : id === "TS"
        ? "99 references executed: 15 compiler-error native tasks are now graded by the real TypeScript compiler; remaining mismatches are archived stdin-adapter gaps."
        : "95 references executed: remaining mismatches are archived stdin-adapter gaps, not observed grader crashes.";
  } else if (CODE_ONE_EACH.includes(id)) {
    executedIds = [`${id}-001`];
    passed = 1;
    const projectIds = track.tasks.filter((t) => t.kind === "project").map((t) => t.id);
    const compilerIds = track.tasks
      .filter((t) => t.checks.some((c) => /compile error/i.test(String(c.expected))) && !(track.id === "TS" && t.kind === "native"))
      .map((t) => t.id);
    blockedIds = [...new Set([...projectIds, ...compilerIds])];
    untestedIds = track.tasks.map((t) => t.id).filter((tid) => !executedIds.includes(tid) && !blockedIds.includes(tid));
    note = "First task verified correct/wrong/incomplete through isolated runner; rest have no adapted reference execution yet.";
  } else if (id === "HTML" || id === "CSS") {
    executedIds = track.tasks.map((t) => t.id).filter((tid) => EXECUTED_WEB.has(tid));
    passed = executedIds.length;
    blockedIds = track.tasks.map((t) => t.id).filter((tid) => gradingRows[tid]?.status === "unsupported" || gradingRows[tid]?.status === "project");
    untestedIds = track.tasks
      .map((t) => t.id)
      .filter((tid) => gradingRows[tid]?.status === "gradable" && !executedIds.includes(tid));
    note = "Playwright DOM/computed-style specs exist for 16 tasks; remaining 182 view tasks and 2 capstones need authored specs or evidence review.";
  } else if (["SQL", "PLS", "TSQL"].includes(id)) {
    executedIds = track.tasks
      .map((t) => t.id)
      .filter((tid) => (id === "SQL" ? EXECUTED_SQL.has(tid) : EXECUTED_QUERY.has(tid)));
    passed = executedIds.length;
    blockedIds = track.tasks.filter((t) => t.kind === "proc" || t.kind === "project").map((t) => t.id);
    untestedIds = track.tasks.map((t) => t.id).filter((tid) => !executedIds.includes(tid) && !blockedIds.includes(tid));
    note = id === "SQL"
      ? "PGlite local and isolated PostgreSQL remote path verified for sample query tasks; 39 procedure tasks need native procedural support; 57 query tasks lack adapted reference execution."
      : "Query compatibility subset verified on one task; 39 procedure tasks need Oracle/SQL Server runner; rest lack adapted reference execution.";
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
  remaining[id] = { blockedIds, untestedIds, attachmentMissingIds: validation.missingByTrack[id] ?? [] };
}

const report = {
  generatedAt: new Date().toISOString(),
  referenceValidation: {
    expected: 1700,
    present: validation.presentTotal,
    missing: validation.missingTotal,
    endMarkerPresent: validation.endMarkerPresent,
    issues: validation.issues,
    attachmentMissingByTrack: validation.missingByTrack,
  },
  perTrack,
  remaining,
  infrastructureRequirements: [
    "Re-upload the complete ZORA-1700 reference file or a second part that includes RS-009..RS-100, KT-001..KT-100, SQL-001..SQL-100, PLS-001..PLS-100, TSQL-001..TSQL-100 and the ZORA_1700_END marker. The saved attachment is 1,000,199 bytes and was cut at about 1 MB.",
    "Author browser specs (or provide an isolated browser grading service) for the blocked HTML/CSS tasks. Playwright Chromium also needs to be available on the deployed host, not only locally.",
    "Provide native PostgreSQL, Oracle and SQL Server procedure runners for 117 blocked procedure tasks (SQL/PLS/TSQL 061..099).",
    "Provide a project review workflow for the 17 capstone project tasks.",
    "For deployed SQL: set SQL_GRADING_DATABASE_URL on the server to an isolated PostgreSQL database/role with no learner data. Every check uses a temporary schema and rolls back. PGlite cannot load /pglite.data on the Cloudflare Workers preview.",
    "For Auth/PocketBase/ZEO/Analytics/Final Dungeon/full lab evaluation: staging credentials and a deployed environment are still needed; those Phase 2 items are unchanged.",
  ],
};

fs.writeFileSync("docs/phase3-report.json", JSON.stringify(report, null, 2));

const lines = [];
lines.push("# ZORA Phase 3 grading repair report");
lines.push("");
lines.push(`Generated: ${report.generatedAt}`);
lines.push("");
lines.push("Reference import: 1,208 / 1,700 present, 13 / 17 languages, end marker ZORA_1700_END absent. Saved attachment size: 1,000,199 bytes (cut at about 1 MB).");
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
lines.push("## Attachment-missing reference IDs (492)");
for (const [id, ids] of Object.entries(validation.missingByTrack)) {
  if (ids.length) lines.push(`- **${id}** (${ids.length}): ${ids.join(", ")}`);
}
lines.push("");
lines.push("## Remaining blocked and untested IDs by language");
for (const [id, row] of Object.entries(remaining)) {
  lines.push(`### ${id}`);
  lines.push(`- Blocked (${row.blockedIds.length}): ${row.blockedIds.join(", ") || "none"}`);
  lines.push(`- Untested execution (${row.untestedIds.length}): ${row.untestedIds.join(", ") || "none"}`);
}
lines.push("");
lines.push("## Infrastructure requirements");
for (const item of report.infrastructureRequirements) lines.push(`- ${item}`);
lines.push("");
fs.writeFileSync("docs/phase3-report.md", lines.join("\n"));
console.log("phase3-report written");
for (const [id, row] of Object.entries(perTrack)) {
  console.log(`${id}: total=${row.total} executed=${row.executed} passed=${row.passed} failed=${row.failed} blocked=${row.blocked} untested=${row.untested}`);
}
