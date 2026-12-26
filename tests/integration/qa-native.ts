/**
 * Runtime regression for native language-feature tasks.
 * Runs every reference solution and a wrong submission through the real grader.
 * Usage: bun tests/integration/qa-native.ts [--track=JS] [--limit=20]
 * Writes docs/native-grading-qa.json (no solution source).
 */
import fs from "node:fs";
import { gradePrivateReference } from "@/services/execution/exec-graders";
import { allNativeSpecs } from "@/services/execution/native/grader";

const args = process.argv.slice(2);
const trackArg = args.find((a) => a.startsWith("--track="))?.slice(8)?.toUpperCase();
const limit = Number(args.find((a) => a.startsWith("--limit="))?.slice(8) ?? "0");
const refs = JSON.parse(fs.readFileSync("qa/references/full-references.json", "utf8")).tasks as Record<string, { code: string }>;
const specs = allNativeSpecs();
const ids = Object.keys(specs)
  .filter((id) => !trackArg || id.startsWith(trackArg + "-"))
  .sort()
  .slice(0, limit > 0 ? limit : undefined);

const wrong: Record<string, string> = {
  js: "export const solve = () => null;",
  php: "<?php function solve(){ return null; }",
  cs: "public static class Wrong { public static string Solve() => \"x\"; }",
  rb: "def solve(*); nil; end",
  go: "package main\nfunc main(){}",
};

type Result = { id: string; lang: string; passed: boolean; wrongRejected: boolean; publicPassed: number; hiddenPassed: number; failures: string[] };
const results: Result[] = [];

async function main() {
  for (const id of ids) {
    const spec = specs[id];
    const ref = refs[id]?.code;
    const failures: string[] = [];
    let passed = false;
    let publicPassed = 0;
    let hiddenPassed = 0;
    if (!ref) failures.push("missing reference");
    else {
      const good = await gradePrivateReference(id, ref);
      passed = good.status === "passed";
      if (!passed) {
        failures.push(`reference: ${good.status} ${good.message}`);
        for (const row of good.results.filter((r) => !r.pass).slice(0, 3)) failures.push(`${row.label}: expected ${row.expected ?? ""} actual ${row.actual ?? ""}`);
      } else {
        publicPassed = spec.cases.length;
        hiddenPassed = spec.hidden.length;
      }
      const bad = await gradePrivateReference(id, wrong[spec.lang] ?? "wrong");
      const wrongRejected = bad.status === "failed";
      if (!wrongRejected) failures.push(`wrong submission not rejected: ${bad.status}`);
      const row: Result = { id, lang: spec.lang, passed, wrongRejected, publicPassed, hiddenPassed, failures };
      results.push(row);
      console.log(`${passed && wrongRejected ? "PASS" : "FAIL"} ${id} ref=${good.status} wrong=${bad.status}${failures.length ? " :: " + failures[0] : ""}`);
      continue;
    }
    results.push({ id, lang: spec.lang, passed, wrongRejected: false, publicPassed, hiddenPassed, failures });
    console.log(`FAIL ${id} :: ${failures[0]}`);
  }
  const passedCount = results.filter((r) => r.passed).length;
  const wrongCount = results.filter((r) => r.wrongRejected).length;
  console.log(`SUMMARY tasks=${results.length} passed=${passedCount} wrongRejected=${wrongCount} cases=${results.reduce((n, r) => n + r.publicPassed + r.hiddenPassed, 0)}`);
  fs.writeFileSync("docs/native-grading-qa.json", JSON.stringify({ generatedAt: new Date().toISOString(), total: results.length, passed: passedCount, wrongRejected: wrongCount, results }, null, 2));
  if (passedCount !== results.length || wrongCount !== results.length) process.exit(1);
}

main();
