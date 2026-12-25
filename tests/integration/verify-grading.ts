/**
 * Focused verification for server-side grading, hidden cases, progression and
 * ZEO context. Run: bun tests/integration/verify-grading.ts
 *
 * Reference solutions live only in this script and on the server. They are
 * never sent to the browser and never stored with task data.
 */
import { readFileSync } from "node:fs";
import { gradeCodeTask, outputsMatch } from "@/services/execution/exec-graders";
import {
  ALL_TRACKS,
  REQUIRED_TRACKS,
  applyCheckOutcome,
  currentTaskNumber,
  defaultV2,
  finalDungeonUnlocked,
  isLabUnlocked,
  isTrackTaskUnlocked,
  labIdFor,
  levelInfo,
  nextStep,
  practiceUnlocked,
  taskIdFor,
  xpAvailable,
} from "@/packages/curriculum/v2/engine";
import { labExpected } from "@/services/execution/lab-rules";
import { buildUserMessage } from "@/services/ai/mentorPrompt";

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown) {
  if (condition) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : " -> " + JSON.stringify(detail)}`);
}

const AT = "2026-01-01T00:00:00.000Z";

const LABS = JSON.parse(readFileSync("packages/curriculum/v2/data/labs.json", "utf8")) as {
  id: string;
  featureId: string;
  featureCases: { input: string; expected: string | number }[];
}[];

async function main() {
  /* ---------- output comparison ---------- */
  check("same text passes", outputsMatch("17\n", "17"));
  check("list spacing passes", outputsMatch("[5, 2]\n", "[5,2]"));
  check("bool case passes", outputsMatch("True", "true"));
  check("different text fails", !outputsMatch("18", "17"));
  check("missing output fails", !outputsMatch("", "17"));
  check("extra output fails", !outputsMatch("17\n18", "17"));
  check("quoted python list is not [a,b]", !outputsMatch("['app', 'ant']", "[app,ant]"));

  /* ---------- PY-001 -> PY-002 -> PY-003 with hidden cases ---------- */
  const pySolutions: Record<string, string> = {
    "PY-001": `import sys\nname = sys.stdin.read().strip()\nprint("Hi", name)\n`,
    "PY-002": `import sys\nparts = sys.stdin.read().strip().split("/")\nprint(int(parts[0]) + int(parts[1]))\n`,
    "PY-003": `import sys\na, b = (int(x) for x in sys.stdin.read().strip().split("/"))\nprint([a // b, a % b])\n`,
  };
  const pyWrong: Record<string, string> = {
    "PY-001": `print("Hello")\n`,
    "PY-002": `import sys\nprint(sys.stdin.read().strip())\n`,
    "PY-003": `print("[0,0]")\n`,
  };

  for (const [taskId, code] of Object.entries(pySolutions)) {
    const result = await gradeCodeTask(taskId, code);
    check(`${taskId} correct passes`, result.status === "passed", result);
    check(`${taskId} returns 3 public + 2 hidden rows`, result.results.length === 5, result.results.length);
    check(`${taskId} all rows pass`, result.results.every((row) => row.pass), result.results);
  }

  for (const [taskId, code] of Object.entries(pyWrong)) {
    const result = await gradeCodeTask(taskId, code);
    check(`${taskId} wrong fails`, result.status === "failed", result.status);
    check(
      `${taskId} wrong shows public expected and actual`,
      result.results.some((row) => !row.label.startsWith("Hidden") && row.expected !== undefined && row.actual !== undefined),
      result.results,
    );
    check(
      `${taskId} hidden rows never reveal expected values`,
      result.results.filter((row) => row.label.startsWith("Hidden")).every((row) => row.expected === "hidden case" || row.pass),
      result.results,
    );
  }

  const syntax = await gradeCodeTask("PY-001", "def broken(:\n  pass\n");
  check("python syntax error fails", syntax.status === "failed" && syntax.results.every((r) => !r.pass), syntax);
  const runtime = await gradeCodeTask("PY-001", "raise ValueError('boom')\n");
  check("python runtime error fails", runtime.status === "failed" && /Runtime or compile error/.test(runtime.results[0]?.actual ?? ""), runtime.results);

  const blank = await gradeCodeTask("PY-001", "   \n");
  check("blank code fails", blank.status === "failed");

  const started = Date.now();
  const loop = await gradeCodeTask("PY-001", "while True:\n    pass\n");
  const elapsed = Date.now() - started;
  check(
    "timeout fails",
    loop.status === "failed" && loop.results.filter((r) => !r.label.startsWith("Hidden")).every((r) => /No result in/.test(r.actual ?? "")) && loop.results.every((r) => !r.pass),
    loop,
  );
  check("timeout returns in bounded time", elapsed < 40000, elapsed);

  /* ---------- JS-001..003 and TS-001..003 ---------- */
  const jsSolutions: Record<string, string> = {
    "JS-001": `const data = require("node:fs").readFileSync(0, "utf8").trim();\nconsole.log("Study desk - " + data);\n`,
    "JS-002": `const data = require("node:fs").readFileSync(0, "utf8").trim();\nconsole.log("lesson-" + data);\n`,
    "JS-003": `const data = require("node:fs").readFileSync(0, "utf8").trim();\nconsole.log(Math.max(0, 10 - Number(data)));\n`,
  };
  for (const [taskId, code] of Object.entries(jsSolutions)) {
    const result = await gradeCodeTask(taskId, code);
    check(`${taskId} correct passes`, result.status === "passed", result);
    check(`${taskId} has 5 rows`, result.results.length === 5, result.results.length);
  }
  const jsWrong = await gradeCodeTask("JS-001", `console.log("Study desk - nobody");\n`);
  check("JS-001 wrong fails", jsWrong.status === "failed");

  const tsSolutions: Record<string, string> = {
    "TS-001": `export function formatTicket(name: string): string {\n  return "Ticket - " + name;\n}`,
    "TS-002": `export function areaRectangle(width: number, height: number): number {\n  return width * height;\n}`,
    "TS-003": `export function remainingDays(total: number, used: number): number {\n  return total - used;\n}`,
  };
  for (const [taskId, code] of Object.entries(tsSolutions)) {
    const result = await gradeCodeTask(taskId, code);
    check(`${taskId} correct passes`, result.status === "passed", result);
  }
  const tsWrong = await gradeCodeTask("TS-003", `console.log(0);\n`);
  check("TS-003 wrong fails", tsWrong.status === "failed");

  /* ---------- HTML browser grader ---------- */
  const htmlGood = await gradeCodeTask(
    "HTML-001",
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Study log</title></head><body><p>Seven notes from this week.</p></body></html>`,
  );
  check("HTML-001 correct passes", htmlGood.status === "passed", htmlGood);
  check("HTML-001 has hidden row", htmlGood.results.some((row) => row.label.startsWith("Hidden")), htmlGood.results);
  const htmlBad = await gradeCodeTask("HTML-001", `<!doctype html><title>Other</title><body>My desk</body>`);
  check("HTML-001 wrong fails", htmlBad.status === "failed", htmlBad);
  const html3 = await gradeCodeTask("HTML-003", `<main><h1>Day plan</h1><p>Morning</p><p>Afternoon</p><p>Evening</p></main>`);
  check("HTML-003 correct passes", html3.status === "passed", html3);
  const htmlSpecPending = await gradeCodeTask("PLS-001", "SELECT 1;");
  check("archived PLS task reports unavailable", htmlSpecPending.status === "unavailable", htmlSpecPending);

  /* ---------- CSS browser grader ---------- */
  const cssGood = await gradeCodeTask("CSS-001", `p { color: blue; }`);
  check("CSS-001 correct passes", cssGood.status === "passed", cssGood);
  const cssBad = await gradeCodeTask("CSS-001", `h1 { color: blue; }`);
  check("CSS-001 wrong fails", cssBad.status === "failed", cssBad);
  const css2 = await gradeCodeTask("CSS-002", `.note { color: navy; }`);
  check("CSS-002 correct passes", css2.status === "passed", css2);
  const cssPending = await gradeCodeTask("CSS-008", `[required] { outline: 2px solid red; }`);
  check("CSS-008 required outline passes", cssPending.status === "passed", cssPending);

  /* ---------- SQL / PL-SQL / T-SQL query grader ---------- */
  const sqlGood = await gradeCodeTask("SQL-001", "SELECT id FROM products ORDER BY id;");
  check("SQL-001 correct passes", sqlGood.status === "passed", sqlGood);
  check("SQL-001 has 5 dataset rows", sqlGood.results.length === 5, sqlGood.results.length);
  const sqlBad = await gradeCodeTask("SQL-001", "SELECT name FROM products ORDER BY id;");
  check("SQL-001 wrong fails", sqlBad.status === "failed", sqlBad);
  const sqlAlias = await gradeCodeTask("SQL-004", "SELECT name AS product, price AS cost FROM products ORDER BY id;");
  check("SQL-004 alias heading passes", sqlAlias.status === "passed", sqlAlias);
  const sqlAliasBad = await gradeCodeTask("SQL-004", "SELECT id, price FROM products ORDER BY id;");
  check("SQL-004 wrong columns fail", sqlAliasBad.status === "failed", sqlAliasBad);
  const sqlNull = await gradeCodeTask("SQL-008", "SELECT name FROM products ORDER BY price DESC, id ASC LIMIT 3;");
  check("SQL-008 top price passes", sqlNull.status === "passed", sqlNull);
  const plsGood = await gradeCodeTask("PLS-001", "SELECT id FROM worklog ORDER BY id;");
  check("PLS-001 archived task reports unavailable", plsGood.status === "unavailable", plsGood);
  const tsqlGood = await gradeCodeTask("TSQL-001", "SELECT id FROM worklog ORDER BY id;");
  check("TSQL-001 archived task reports unavailable", tsqlGood.status === "unavailable", tsqlGood);
  const sqlProc = await gradeCodeTask("PLS-001", "SELECT 1;");
  check("archived PLS task reports unavailable", sqlProc.status === "unavailable", sqlProc);

  /* ---------- practical labs: all 500 feature rules ---------- */
  let publicRuleChecks = 0;
  let ruleMismatches = 0;
  for (const lab of LABS) {
    if (lab.featureCases.length !== 3) ruleMismatches += 1;
    for (const item of lab.featureCases) {
      publicRuleChecks += 1;
      if (labExpected(lab.featureId, String(item.input)) !== String(item.expected)) ruleMismatches += 1;
    }
  }
  check("all 500 labs expose 3 feature cases", publicRuleChecks === 1500, publicRuleChecks);
  check("reference rules match all 1,500 public feature cases", ruleMismatches === 0, ruleMismatches);

  const lab1 = await gradeCodeTask(
    "LAB-001",
    `const fs=require("node:fs");const [a,b]=fs.readFileSync(0,"utf8").trim().split(",").map(Number);console.log(a*b);`,
  );
  check("LAB-001 correct passes", lab1.status === "passed", lab1);
  check("LAB-001 returns 3 public + 2 hidden rows", lab1.results.length === 5, lab1.results.length);
  const lab1Bad = await gradeCodeTask("LAB-001", `console.log(0);`);
  check("LAB-001 wrong fails", lab1Bad.status === "failed", lab1Bad);
  const lab500 = await gradeCodeTask(
    "LAB-500",
    `const fs=require("node:fs");const [a,b]=fs.readFileSync(0,"utf8").trim().split(",").map(Number);console.log(a===500&&b===500?1:0);`,
  );
  check("LAB-500 correct passes", lab500.status === "passed", lab500);

  /* ---------- honest unavailable cases ---------- */
  const tsCompile = await gradeCodeTask(
    "TS-041",
    `export class Ticket {\n  constructor(public id: number, public title: string) {}\n  label(): string {\n    return this.id + ": " + this.title;\n  }\n}\n\nexport function ticketLabel(id: number, title: string): string {\n  return new Ticket(id, title).label();\n}`,
  );
  check("TS-041 rebuilt task passes", tsCompile.status === "passed", tsCompile);
  const tsCompileBad = await gradeCodeTask("TS-041", `export const ticketLabel = (id: any, title: any) => String(id) + title;\n`);
  check("TS-041 weak solution fails", tsCompileBad.status === "failed", tsCompileBad);
  const cTask = await gradeCodeTask("C-001", "#include <stdio.h>\nint main(){return 0;}\n");
  check("C-001 wrong code fails through isolated runner", cTask.status === "failed", cTask);
  const cGood = await gradeCodeTask(
    "C-001",
    `#include <stdio.h>\nint main(void){char s[100]; if(scanf("%99s",s)==1) printf("Hi %s",s); return 0;}\n`,
  );
  check("C-001 correct code passes through isolated runner", cGood.status === "passed", cGood);

  /* ---------- progression gate with real grading results ---------- */
  let state = defaultV2();
  const first = await gradeCodeTask("PY-001", pySolutions["PY-001"]);
  state = applyCheckOutcome(state, "PY-001", first.status, AT).state;
  check("PY-001 pass pays 10 XP", xpAvailable(state) === 10, xpAvailable(state));
  check("PY-001 pass opens PY-002", isTrackTaskUnlocked(state, "PY", 2) && currentTaskNumber(state, "PY") === 2);
  check("PY-001 pass is level 0 with 1 required win", levelInfo(state).level === 0 && levelInfo(state).wins === 1);

  const fail2 = await gradeCodeTask("PY-002", pyWrong["PY-002"]);
  const failedOutcome = applyCheckOutcome(state, "PY-002", fail2.status, AT);
  state = failedOutcome.state;
  check("PY-002 fail stays on task 002", currentTaskNumber(state, "PY") === 2 && !state.completions["PY-002"]);
  check("PY-002 fail keeps PY-003 locked", !isTrackTaskUnlocked(state, "PY", 3));
  check("PY-002 fail pays no XP", xpAvailable(state) === 10 && failedOutcome.advanced === false);

  const pass2 = await gradeCodeTask("PY-002", pySolutions["PY-002"]);
  const pass2Outcome = applyCheckOutcome(state, "PY-002", pass2.status, AT);
  state = pass2Outcome.state;
  check("PY-002 pass advances to PY-003", pass2Outcome.advanced && currentTaskNumber(state, "PY") === 3);
  check("PY-002 pass pays 10 XP once", xpAvailable(state) === 20);
  check("PY-003 opens after PY-002 passes", isTrackTaskUnlocked(state, "PY", 3));

  const pass3 = await gradeCodeTask("PY-003", pySolutions["PY-003"]);
  const pass3Outcome = applyCheckOutcome(state, "PY-003", pass3.status, AT);
  state = pass3Outcome.state;
  check("PY-003 pass completes the sequence", pass3.status === "passed" && pass3Outcome.advanced);
  check("PY-003 pass pays 10 XP once", xpAvailable(state) === 30);
  check("PY-003 pass opens PY-004", isTrackTaskUnlocked(state, "PY", 4) && currentTaskNumber(state, "PY") === 4);

  const repeat = await gradeCodeTask("PY-003", pySolutions["PY-003"]);
  const repeatOutcome = applyCheckOutcome(state, "PY-003", repeat.status, AT);
  check("repeat pass pays no extra XP", repeatOutcome.advanced === false && xpAvailable(repeatOutcome.state) === 30);
  const failAfter = applyCheckOutcome(state, "PY-002", "failed", AT);
  check("failure on a completed task does not re-lock progress", isTrackTaskUnlocked(failAfter.state, "PY", 3));

  /* ---------- automatic next step for all 17 tracks ---------- */
  for (const track of ALL_TRACKS) {
    let s = defaultV2();
    const firstOutcome = applyCheckOutcome(s, taskIdFor(track, 1), "passed", AT);
    s = firstOutcome.state;
    check(`${track} 001 pass opens ${track} 002`, isTrackTaskUnlocked(s, track, 2) && currentTaskNumber(s, track) === 2 && xpAvailable(s) === 10);
    for (let n = 2; n <= 100; n += 1) {
      s = applyCheckOutcome(s, taskIdFor(track, n), "passed", AT).state;
    }
    const step = nextStep(s, track);
    check(`${track} 100 never opens a task 101`, !(step.kind === "task" && step.track === track && (step.n ?? 0) > 100), step);
    check(`${track} mastery badge after 100 passes`, s.badges.includes(`mastery:${track}`), s.badges);
    check(`${track} completion pays 1000 XP`, xpAvailable(s) === 1000, xpAvailable(s));
  }

  /* ---------- 500 core + 500 labs unlock practice and Final Dungeon ---------- */
  let full = defaultV2();
  for (const track of REQUIRED_TRACKS) {
    for (let n = 1; n <= 100; n += 1) full = applyCheckOutcome(full, taskIdFor(track, n), "passed", AT).state;
  }
  check("practice opens after all 1700 Learn tasks", practiceUnlocked(full) && isLabUnlocked(full, 1), practiceUnlocked(full));
  for (let n = 1; n <= 500; n += 1) full = applyCheckOutcome(full, labIdFor(n), "passed", AT).state;
  check("500 labs pay 7500 XP", xpAvailable(full) === 22500, xpAvailable(full));
  check("Final Dungeon unlocks at 1700 Learn tasks + 500 labs", finalDungeonUnlocked(full), levelInfo(full));
  const finalStep = nextStep(full);
  check("next step after 1700 Learn + 500 labs is Final Dungeon", finalStep.kind === "final-dungeon", finalStep);
  const lab101 = nextStep(full);
  check("lab 500 never goes to LAB-501", !(lab101.kind === "lab" && (lab101.n ?? 0) > 500), lab101);

  /* ---------- ZEO active task context ---------- */
  const prompt = buildUserMessage(
    "Explain this failure",
    {
      page: "/learn/PY/1",
      questCode: "PY-001",
      questTitle: "PY-001 · Your first greeting",
      goal: "Print Hi, a space, then the name.",
      concept: "A string stores text.",
      hint: "Use print with two arguments.",
      code: 'print("Hello")',
      lastCheck: "failed: expected Hi Kavi, got Hi",
      lang: "en",
    },
    [],
  );
  check("ZEO prompt includes active task id", prompt.includes("Quest PY-001"), prompt.slice(0, 200));
  check("ZEO prompt includes goal and concept", prompt.includes("Print Hi, a space, then the name.") && prompt.includes("A string stores text."));
  check("ZEO prompt includes learner code", prompt.includes('print("Hello")'));
  check("ZEO prompt includes latest check error", prompt.includes("expected Hi Kavi, got Hi"));

  /* ---------- report ---------- */
  console.log(`verify-grading: ${passed} checks passed, ${failures.length} failed`);
  for (const item of failures) console.error("FAIL " + item);
  if (failures.length > 0) process.exit(1);
  console.log("OK verify-grading");
}

main().catch((error) => {
  console.error("verify-grading crashed:", error);
  process.exit(1);
});
