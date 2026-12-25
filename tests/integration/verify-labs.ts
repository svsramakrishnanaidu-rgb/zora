/**
 * Verifies all 500 practical labs with correct, incorrect and incomplete
 * submissions through the real server grader. Run:
 *   bun tests/integration/verify-labs.ts
 */
import { readFileSync } from "node:fs";
import { gradeCodeTask } from "@/services/execution/exec-graders";
import { LAB_RULES } from "@/services/execution/lab-rules";

type Lab = { id: string; featureId: string };
const labs = JSON.parse(readFileSync("packages/curriculum/v2/data/labs.json", "utf8")) as Lab[];

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail?: unknown) {
  if (condition) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : " -> " + JSON.stringify(detail).slice(0, 400)}`);
}

function correctCode(featureId: string): string {
  const rule = LAB_RULES[featureId];
  if (!rule) throw new Error(`Missing rule ${featureId}`);
  return `const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const rule = ${rule.evaluate.toString()};
const fs = require("node:fs");
const [a, b] = fs.readFileSync(0, "utf8").trim().split(",").map(Number);
console.log(String(rule(a, b)));
`;
}

async function main() {
  const batchSize = 10;
  for (let start = 0; start < labs.length; start += batchSize) {
    const batch = labs.slice(start, start + batchSize);
    await Promise.all(
      batch.map(async (lab) => {
        const correct = await gradeCodeTask(lab.id, correctCode(lab.featureId));
        check(`${lab.id} correct passes`, correct.status === "passed" && correct.results.length === 5 && correct.results.every((row) => row.pass), correct);
        const wrong = await gradeCodeTask(lab.id, `console.log("wrong");`);
        check(`${lab.id} wrong fails`, wrong.status === "failed" && wrong.results.some((row) => !row.pass), wrong);
        const incomplete = await gradeCodeTask(lab.id, "   \n");
        check(`${lab.id} incomplete fails`, incomplete.status === "failed", incomplete);
      }),
    );
    if ((start + batchSize) % 100 === 0) console.log(`labs checked: ${Math.min(start + batchSize, labs.length)}/${labs.length}`);
  }
  console.log(`verify-labs: ${passed} checks passed, ${failures.length} failed`);
  for (const item of failures.slice(0, 30)) console.error("FAIL " + item);
  if (failures.length > 0) process.exit(1);
  console.log("OK verify-labs");
}

main().catch((error) => {
  console.error("verify-labs crashed:", error);
  process.exit(1);
});
