// Real compiler-grader regression for the current TypeScript rebuilt tasks.
// Uses the private QA reference workspace; never prints reference code.
import fs from "node:fs";
import { gradePrivateReference } from "@/services/execution/exec-graders";

const refs = JSON.parse(fs.readFileSync("qa/references/rebuilt-curriculum.json", "utf8")) as {
  tasks: Record<string, { code: string; starter: string }>;
};

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail?: unknown) {
  if (condition) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : " -> " + JSON.stringify(detail)}`);
}

async function main() {
  const ids = Object.keys(refs.tasks).filter((id) => id.startsWith("TS-")).sort();

  for (const id of ids) {
    const ref = refs.tasks[id];
    if (!ref?.code) {
      failures.push(`${id} reference missing`);
      continue;
    }
    const good = await gradePrivateReference(id, ref.code);
    check(`${id} reference passes`, good.status === "passed", good);
    check(`${id} returns 5 rows`, good.results.length === 5, good.results.length);

    const starter = await gradePrivateReference(id, ref.starter);
    check(`${id} starter fails`, starter.status === "failed", starter.status);
  }

  // Weakly typed solution must fail the type contract.
  const weak = await gradePrivateReference("TS-041", "export const ticketLabel = (id: any, title: any) => String(id) + title;\n");
  check("TS-041 weak solution fails", weak.status === "failed", weak);

  console.log(`verify-ts-native: ${passed} checks passed, ${failures.length} failed`);
  for (const item of failures) console.error(`FAIL ${item}`);
  if (failures.length) process.exit(1);
  console.log("OK verify-ts-native");
}

main().catch((error) => {
  console.error("verify-ts-native crashed:", error);
  process.exit(1);
});
