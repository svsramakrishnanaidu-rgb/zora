/**
 * QA check for the authored HTML/CSS browser specs.
 * For each spec, the archived reference must pass; a wrong page/stylesheet
 * and an empty submission must fail through the real grader.
 * Writes docs/web-spec-execution.json (no solution source).
 */
import fs from "node:fs";
import { gradePrivateReference } from "@/services/execution/exec-graders";
import { WEB_SPECS } from "@/services/execution/web-specs";

const refs = JSON.parse(fs.readFileSync("qa/references/references-workspace.json", "utf8")) as {
  tasks: Record<string, { code: string }>;
};

async function main() {
  const rows: Record<string, { status: "passed" | "failed"; detail?: string }> = {};
  let passed = 0;
  for (const id of Object.keys(WEB_SPECS)) {
    const ref = refs.tasks[id]?.code;
    if (!ref) {
      rows[id] = { status: "failed", detail: "reference missing" };
      continue;
    }
    const correct = await gradePrivateReference(id, ref);
    const wrongCode = id.startsWith("HTML")
      ? '<!doctype html><html lang="en"><head><title>Wrong</title></head><body><p>Wrong</p></body></html>'
      : "body { color: red; }";
    const wrong = await gradePrivateReference(id, wrongCode);
    const incomplete = await gradePrivateReference(id, "   \n");
    const ok = correct.status === "passed" && wrong.status === "failed" && incomplete.status === "failed";
    if (ok) passed += 1;
    rows[id] = {
      status: ok ? "passed" : "failed",
      detail: ok
        ? undefined
        : `correct=${correct.status} wrong=${wrong.status} incomplete=${incomplete.status}`,
    };
  }
  fs.writeFileSync(
    "docs/web-spec-execution.json",
    JSON.stringify({ generatedAt: new Date().toISOString(), totalSpecs: Object.keys(WEB_SPECS).length, passed, rows }, null, 2),
  );
  console.log(`web-spec-execution: ${passed}/${Object.keys(WEB_SPECS).length} specs passed correct/wrong/incomplete`);
  for (const [id, row] of Object.entries(rows)) if (row.status !== "passed") console.log(`  ${id} ${row.status}: ${row.detail ?? ""}`);
  if (passed !== Object.keys(WEB_SPECS).length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
