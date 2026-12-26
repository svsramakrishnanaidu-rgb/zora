import assert from "node:assert/strict";
import { gradePrivateReference } from "@/services/execution/exec-graders";

// A machine configured with remote providers must still keep QA sources local.
const previous = { ...process.env };
try {
  process.env.EXECUTION_PROVIDER = "paiza";
  process.env.EXECUTION_API_URL = "https://runner.invalid";
  process.env.SQL_GRADING_DATABASE_URL = "postgres://database.invalid/test";
  const js = await gradePrivateReference("JS-001", "console.log('incorrect')");
  assert.equal(js.status, "failed");
  assert.equal((await gradePrivateReference("C-001", "int main(void){return 0;}")).status, "unavailable");
  assert.equal((await gradePrivateReference("SQL-001", "SELECT 1")).status, "unavailable");
  assert.equal((await gradePrivateReference("TS-001", " ")).status, "failed");
  console.log("Private grading checks passed");
} finally {
  for (const name of ["EXECUTION_PROVIDER", "EXECUTION_API_URL", "SQL_GRADING_DATABASE_URL"]) {
    if (previous[name] === undefined) delete process.env[name];
    else process.env[name] = previous[name];
  }
}
