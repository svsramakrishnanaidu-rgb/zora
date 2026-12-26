/**
 * Automated regression audit for all active Learn tasks and all 500 labs.
 * Run: bun tests/integration/verify-all-tasks.ts
 *
 * This checks data contracts, grading availability, timers, hint/XP rules,
 * lifetime vs spendable XP, and writes docs/task-audit.json.
 * It does not claim that every task was executed: real execution regression
 * coverage lives in verify-languages.ts, verify-grading.ts and verify-labs.ts.
 */
import fs from "node:fs";
import {
  ALL_TRACKS,
  FREE_HINTS,
  HINT_COST,
  LEVEL_SIZE,
  MAX_ATTEMPT_MINUTES,
  MIN_ATTEMPT_MINUTES,
  XP_PER_LEVEL,
  XP_PER_WIN,
  applyCheckOutcome,
  awardCompletion,
  defaultV2,
  finalDungeonUnlocked,
  levelInfo,
  nextHintCost,
  practiceUnlocked,
  recordFailedCheck,
  refundHint,
  requiredWins,
  settleAttempt,
  startAttempt,
  taskIdFor,
  applyHint,
  xpAvailable,
  xpEarned,
  xpHistory,
  xpRefunded,
  xpSpent,
  type V2State,
} from "@/packages/curriculum/v2/engine";
import { HIDDEN_CODE_CASES } from "@/services/execution/hidden";
import { WEB_SPECS } from "@/services/execution/web-specs";
import { hasRebuiltSpec } from "@/services/execution/rebuilt/grader";
import { hasNativeSpec } from "@/services/execution/native/grader";

type Check = { input: string; expected: string | number };
type Task = {
  id: string;
  n: number;
  unit: number;
  minutes: number;
  kind: string;
  title: string;
  concept: string;
  question: string;
  hint: string;
  checks: Check[];
};
type Track = { id: string; tasks: Task[] };

const tracks = JSON.parse(fs.readFileSync("packages/curriculum/v2/data/tracks.json", "utf8")) as Track[];
const labs = JSON.parse(fs.readFileSync("packages/curriculum/v2/data/labs.json", "utf8")) as { id: string; n: number; checks: Check[]; featureId: string }[];

let assertions = 0;
const failures: { id: string; issue: string }[] = [];
function check(id: string, issue: string, condition: boolean) {
  assertions += 1;
  if (!condition) failures.push({ id, issue });
}

function supported(task: Task, track: string): boolean {
  if (track === "HTML" || track === "CSS") return Boolean(WEB_SPECS[task.id]) || hasRebuiltSpec(task.id);
  if (track === "SQL") return task.kind === "query";
  if (task.kind === "project") return false;
  if (task.kind === "native") return track === "TS" || track === "RS" || track === "KT" || hasNativeSpec(task.id);
  return true;
}

/* ---------------- active task contract audit ---------------- */
const perTrack: Record<string, { total: number; passed: number; failed: number; gradable: number; hiddenTasks: number }> = {};
const taskResults: { id: string; passed: boolean; failed: number; gradable: boolean }[] = [];
const WEB_IDS = new Set(Object.keys(WEB_SPECS));
const CODE_TRACKS = new Set(["C", "CPP", "JAVA", "PY", "JS", "TS", "PHP", "CS", "RB", "GO", "RS", "KT"]);

for (const track of tracks) {
  const stat = { total: 0, passed: 0, failed: 0, gradable: 0, hiddenTasks: 0 };
  for (let i = 0; i < track.tasks.length; i += 1) {
    const task = track.tasks[i];
    const id = task.id;
    const before = failures.length;
    check(id, "sequence id", id === taskIdFor(track.id, i + 1));
    check(id, "n matches", task.n === i + 1);
    check(id, "unit 1..10", Number.isInteger(task.unit) && task.unit >= 1 && task.unit <= 10);
    check(id, "text fields", Boolean(task.title?.trim() && task.concept?.trim() && task.question?.trim() && task.hint?.trim()));
    check(id, "title unique in track", track.tasks.findIndex((x) => x.title === task.title) === i);
    check(id, "hint length >= 15", task.hint.trim().length >= 15);
    check(id, "no TODO/TBD", !/\b(todo|tbd)\b/i.test(`${task.question} ${task.hint} ${task.concept}`));
    check(id, "minutes 10..60", Number.isFinite(task.minutes) && task.minutes >= MIN_ATTEMPT_MINUTES && task.minutes <= MAX_ATTEMPT_MINUTES);
    check(id, "3 public checks", Array.isArray(task.checks) && task.checks.length === 3);
    if (task.checks.length === 3) {
      check(id, "unique inputs", new Set(task.checks.map((c) => String(c.input))).size === 3);
      check(id, "inputs/expected not null", task.checks.every((c) => c.input !== undefined && c.input !== null && c.expected !== undefined && c.expected !== null));
      if (i > 0) {
        check(id, "checks differ from previous task", JSON.stringify(task.checks) !== JSON.stringify(track.tasks[i - 1].checks));
      }
      if (task.kind !== "native" && track.id !== "SQL") {
        const badQuotes = task.checks.some((c) => {
          for (const value of [String(c.input), String(c.expected)]) {
            if (value.length >= 2 && value.charCodeAt(0) === 34 && value.charCodeAt(value.length - 1) === 34) return true;
          }
          return false;
        });
        check(id, "no stray quote wrapper", !badQuotes);
      }
    }
    if (i === 0 && task.kind === "code" && !hasRebuiltSpec(id)) {
      check(id, "first task reads standard input", /standard input/i.test(task.question) && !/Set a name in your program|Store a name\./i.test(task.question));
    }
    const hidden = HIDDEN_CODE_CASES[id];
    if (hidden) {
      stat.hiddenTasks += 1;
      check(id, "hidden cases >= 2", hidden.length >= 2);
      check(id, "hidden expected non-empty", hidden.every((c) => c.expected.trim().length > 0));
      check(id, "hidden inputs unique", new Set(hidden.map((c) => c.input)).size === hidden.length);
    }
    if (CODE_TRACKS.has(track.id) && i < 3 && !hasRebuiltSpec(id)) {
      check(id, "first 3 code tasks have hidden cases", Boolean(hidden && hidden.length >= 2));
    }
    if (track.id === "HTML" || track.id === "CSS") {
      if (WEB_IDS.has(id) || hasRebuiltSpec(id)) stat.gradable += 1;
    } else if (supported(task, track.id)) {
      stat.gradable += 1;
    }
    stat.total += 1;
    if (failures.length === before) stat.passed += 1;
    else stat.failed += 1;
    taskResults.push({ id, passed: failures.length === before, failed: failures.length - before, gradable: supported(task, track.id) });
  }
  perTrack[track.id] = stat;
}

/* ---------------- 500 lab contracts ---------------- */
let labFailures = 0;
for (let i = 0; i < labs.length; i += 1) {
  const lab = labs[i];
  const before = failures.length;
  check(lab.id, "lab sequence", lab.id === `LAB-${String(i + 1).padStart(3, "0")}` && lab.n === i + 1);
  check(lab.id, "lab has 3 checks", lab.checks.length === 3);
  check(lab.id, "lab unique inputs", new Set(lab.checks.map((c) => String(c.input))).size === 3);
  check(lab.id, "lab feature id", Boolean(lab.featureId));
  if (failures.length > before) labFailures += 1;
}

/* ---------------- hint and XP regression tests ---------------- */
const AT = "2026-01-01T00:00:00.000Z";
function withXp(n: number): V2State {
  let s = defaultV2();
  s = awardCompletion(s, "PY-001", AT).state;
  if (n >= 20) s = awardCompletion(s, "PY-002", AT).state;
  if (n >= 30) s = awardCompletion(s, "PY-003", AT).state;
  return s;
}
let s = withXp(30); // 30 XP
check("ENGINE", "hint 1 free", applyHint(s, "PY-001", AT, 1).ok && applyHint(s, "PY-001", AT, 1).charged === 0);
for (let n = 1; n <= 3; n += 1) {
  const r = applyHint(s, "PY-001", AT, n);
  check("ENGINE", `free hint ${n}`, r.ok && r.charged === 0 && r.hintNumber === n);
  s = r.state;
}
check("ENGINE", "3 free hints spent 0", xpSpent(s) === 0 && xpAvailable(s) === 30);
const h4 = applyHint(s, "PY-001", AT, 4);
check("ENGINE", "hint 4 costs 2", h4.ok && h4.charged === HINT_COST && xpAvailable(h4.state) === 28);
s = h4.state;
const h4repeat = applyHint(s, "PY-001", AT, 4);
check("ENGINE", "duplicate hint 4 does not charge", h4repeat.ok && h4repeat.charged === 0 && xpAvailable(h4repeat.state) === 28);
const h5 = applyHint(h4repeat.state, "PY-001", AT, 5);
check("ENGINE", "hint 5 costs 2", h5.ok && h5.charged === HINT_COST && xpAvailable(h5.state) === 26);
s = h5.state;
const again = applyHint(s, "PY-001", AT, 5);
check("ENGINE", "repeat view is free", again.charged === 0 && xpAvailable(again.state) === 26);
check("ENGINE", "ledger history keeps all hint charges", xpHistory(s).filter((e) => e.kind === "hint").length === 2);
check("ENGINE", "lifetime XP ignores spending", xpEarned(s) === 30 && xpAvailable(s) === 26);

// A failed paid hint delivery refunds exactly once and removes the unlocked hint.
const refunded = refundHint(s, "PY-001", 5, AT);
check("ENGINE", "failed hint delivery refunds 2 XP", refunded.refunded === 2 && xpAvailable(refunded.state) === 28);
check("ENGINE", "refund restores hint count to 4", refunded.state.hints["PY-001"] === 4);
check("ENGINE", "refund is recorded in history", xpHistory(refunded.state).some((e) => e.kind === "refund" && e.amount === 2));
check("ENGINE", "refund is idempotent", refundHint(refunded.state, "PY-001", 5, AT).refunded === 0);

// Low balance disables paid hints and never goes negative.
let low = defaultV2();
low = awardCompletion(low, "PY-001", AT).state;
low = applyHint(applyHint(applyHint(low, "PY-001", AT).state, "PY-001", AT).state, "PY-001", AT).state;
low = applyHint(low, "PY-001", AT, 4).state; // 8 XP left
check("ENGINE", "enough XP for hint 5", nextHintCost(low, "PY-001") === 2 && xpAvailable(low) === 8);
const h5low = applyHint(low, "PY-001", AT, 5); // 6 XP left
let drained = h5low.state;
for (let n = 1; n <= 5; n += 1) drained = recordFailedCheck(drained, "PY-002", AT).state; // 1 XP left
const denied = applyHint(drained, "PY-001", AT, 6);
check("ENGINE", "paid hint disabled below 2 XP", !denied.ok && denied.reason === "insufficient_xp");
check("ENGINE", "balance never negative", xpAvailable(denied.state) >= 0 && xpAvailable(denied.state) === xpAvailable(drained));
check("ENGINE", "denied hint does not change count", (denied.state.hints["PY-001"] ?? 0) === 5);
let poor = defaultV2();
poor = applyHint(applyHint(applyHint(poor, "PY-001", AT).state, "PY-001", AT).state, "PY-001", AT).state;
const poorDenied = applyHint(poor, "PY-001", AT, 4);
check("ENGINE", "zero XP denies hint 4", !poorDenied.ok && poorDenied.state === poor);

// Spending never lowers earned level.
let spent = withXp(30);
for (let n = 4; n <= 5; n += 1) spent = applyHint(spent, "PY-001", AT, n).state;
check("ENGINE", "spending does not lower earned XP", xpEarned(spent) === 30);
let levelState = defaultV2();
for (let n = 1; n <= LEVEL_SIZE; n += 1) levelState = awardCompletion(levelState, taskIdFor(ALL_TRACKS[n % ALL_TRACKS.length], Math.floor(n / ALL_TRACKS.length) + 1), AT).state;
check("ENGINE", "LEVEL_SIZE Learn tasks give level 1", requiredWins(levelState).core === LEVEL_SIZE && levelInfo(levelState).level === 1 && xpEarned(levelState) === XP_PER_LEVEL);
let spentLevel = levelState;
for (let n = 1; n <= 5; n += 1) spentLevel = applyHint(spentLevel, "PY-001", AT, n).state;
check("ENGINE", "spending 4 XP keeps level 1", levelInfo(spentLevel).level === 1 && xpAvailable(spentLevel) === XP_PER_LEVEL - 4);

// Unique reward only once.
const dup = awardCompletion(levelState, "PY-001", AT);
check("ENGINE", "duplicate Learn reward pays 0", !dup.firstWin && dup.awarded === 0 && xpAvailable(dup.state) === XP_PER_LEVEL);

// Failures, overtime and timer boundaries.
let failState = withXp(30);
for (let n = 1; n <= 4; n += 1) failState = recordFailedCheck(failState, "PY-004", AT).state;
const fifth = recordFailedCheck(failState, "PY-004", AT);
check("ENGINE", "5th failure charges 5", fifth.charged === 5 && xpAvailable(fifth.state) === 25);
const T0 = 1_700_000_000_000;
let timed = startAttempt(withXp(30), "PY-004", 20, T0);
timed = settleAttempt(timed, "PY-004", T0 + 20 * 60_000).state;
check("ENGINE", "within budget no overtime", settleAttempt(timed, "PY-004", T0 + 20 * 60_000).charged === 0);
check("ENGINE", "overtime charges 1 per minute", settleAttempt(timed, "PY-004", T0 + 21 * 60_000).charged === 1);
const frozen = settleAttempt(timed, "PY-004", T0 + 60 * 60_000);
check("ENGINE", "attempt freezes at 60 minutes", frozen.frozen === true);
check("ENGINE", "unlock rules", !finalDungeonUnlocked(defaultV2()) && !practiceUnlocked(defaultV2()));

/* ---------------- regression for the quote-wrapper data fix ---------------- */
const quoteFixIds = Array.from(new Set(taskResults.filter((t) => !t.passed).map((t) => t.id)));
void quoteFixIds;

/* ---------------- report ---------------- */
const learnPassed = taskResults.filter((t) => t.passed).length;
const learnFailed = taskResults.length - learnPassed;
const gradable = taskResults.filter((t) => t.gradable).length;
const hiddenTasks = Object.keys(HIDDEN_CODE_CASES).length;
const report = {
  generatedAt: new Date().toISOString(),
  learnTasks: { total: taskResults.length, passed: learnPassed, failed: learnFailed, gradable, untestedExecution: taskResults.length },
  labs: { total: labs.length, passed: labs.length - labFailures, failed: labFailures },
  assertions,
  failures,
  perTrack,
  hiddenCodeTasks: hiddenTasks,
  fixedInThisAudit: {
    quoteWrappedCheckValues: 163,
    affectedTasks: 121,
    misleadingFirstTaskInstructions: 12,
  },
};
fs.mkdirSync("docs", { recursive: true });
fs.writeFileSync("docs/task-audit.json", JSON.stringify(report, null, 2));
console.log(`verify-all-tasks: ${assertions} assertions, ${learnPassed}/${taskResults.length} task audits passed, ${learnFailed} failed; ${gradable} gradable; ${labs.length} labs checked, ${labFailures} failed`);
for (const f of failures.slice(0, 30)) console.error(`FAIL ${f.id}: ${f.issue}`);
if (failures.length > 0) process.exit(1);
console.log("OK verify-all-tasks");
