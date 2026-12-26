/**
 * Focused verification for curriculum import data and the v2 engine rules.
 * Run: bun tests/unit/verify-v2.ts
 */
import fs from "node:fs";
import path from "node:path";
import {
  ARCHIVED_TRACKS,
  FAILURE_COST,
  HINT_COST,
  LEVEL_SIZE,
  MAX_BASE_XP,
  MAX_LEVEL,
  REQUIRED_CORE_TOTAL,
  REQUIRED_LAB_TOTAL,
  REQUIRED_TOTAL,
  REQUIRED_TRACKS,
  TASKS_PER_TRACK,
  TOTAL_LEARN_TASKS,
  XP_PER_LEVEL,
  XP_PER_LAB,
  XP_PER_WIN,
  archivedWins,
  isArchivedTrack,
  applyCheckOutcome,
  awardCompletion,
  coreComplete,
  currentLabNumber,
  currentTaskNumber,
  defaultV2,
  failedChecks,
  finalDungeonUnlocked,
  isElectiveTask,
  isLabUnlocked,
  isRequiredTask,
  isTrackTaskUnlocked,
  labIdFor,
  levelFor,
  levelInfo,
  mergeV2,
  nextHintCost,
  nextStep,
  pauseAttempt,
  practiceUnlocked,
  rankForLevel,
  recordFailedCheck,
  requiredWins,
  resumeAttempt,
  settleAttempt,
  startAttempt,
  taskDeducted,
  taskIdFor,
  applyHint,
  xpAvailable,
  xpEarned,
  xpSpent,
  type V2State,
} from "@/packages/curriculum/v2/engine";

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown) {
  if (condition) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : " -> " + JSON.stringify(detail)}`);
}

const DATA = path.join(process.cwd(), "packages/curriculum/v2/data");
const tracks = JSON.parse(fs.readFileSync(path.join(DATA, "tracks.json"), "utf8"));
const projects = JSON.parse(fs.readFileSync(path.join(DATA, "projects.json"), "utf8"));
const labs = JSON.parse(fs.readFileSync(path.join(DATA, "labs.json"), "utf8"));

/* ---------------- data invariants ---------------- */
check("15 tracks", tracks.length === 15, tracks.length);
check("removed tracks archived and absent", tracks.every((t: any) => !ARCHIVED_TRACKS.includes(t.id)) && tracks.length === 15);
check("dynamic totals", LEVEL_SIZE === 15 && TASKS_PER_TRACK === 100 && TOTAL_LEARN_TASKS === 1500 && XP_PER_LEVEL === 150 && MAX_BASE_XP === 22500);
let langTasks = 0;
let langChecks = 0;
const ids = new Set<string>();
for (const t of tracks) {
  check(`${t.id} has 100 tasks`, t.tasks.length === 100, t.tasks.length);
  for (const task of t.tasks) {
    langTasks += 1;
    langChecks += task.checks.length;
    ids.add(task.id);
    check(`${task.id} has 3 checks`, task.checks.length === 3);
    check(`${task.id} text fields`, Boolean(task.title && task.concept && task.question && task.hint));
  }
}
check("1500 language tasks", langTasks === TOTAL_LEARN_TASKS && langTasks === 1500, langTasks);
check("4500 language checks", langChecks === TOTAL_LEARN_TASKS * 3, langChecks);
check("10 projects", projects.length === 10, projects.length);
check("50 features", projects.reduce((n: number, p: any) => n + p.features.length, 0) === 50);
check("500 labs", labs.length === 500, labs.length);
let labChecks = 0;
for (const lab of labs) {
  labChecks += lab.checks.length;
  ids.add(lab.id);
  check(`${lab.id} has 3 checks`, lab.checks.length === 3);
  check(`${lab.id} has project/feature context`, Boolean(lab.projectId && lab.featureId && lab.featureRule && lab.featureInputs?.length));
}
check("1500 lab checks", labChecks === 1500, labChecks);
check("2000 unique ids", ids.size === 2000, ids.size);
check("6000 total checks", langChecks + labChecks === 6000, langChecks + labChecks);
check("total exercises", langTasks + labs.length === 2000 && TOTAL_LEARN_TASKS + labs.length === 2000);
check("lab xp value", XP_PER_LAB === 15 && XP_PER_WIN === 10);
const requiredIds = tracks
  .filter((t: any) => (REQUIRED_TRACKS as readonly string[]).includes(t.id))
  .flatMap((t: any) => t.tasks.map((x: any) => x.id))
  .concat(labs.map((l: any) => l.id));
check("2000 required ids", requiredIds.length === 2000, requiredIds.length);
check("required id set matches helper", requiredIds.every((id: string) => isRequiredTask(id)));
const C001 = "C-001";
check("C-001 is required", isRequiredTask(C001) && !isElectiveTask(C001));
check("JS-001 is required", isRequiredTask("JS-001"));

/* ---------------- helper: state with N required wins ---------------- */
function winIds(n: number): string[] {
  const out: string[] = [];
  for (const track of REQUIRED_TRACKS) {
    for (let i = 1; i <= 100 && out.length < n; i++) out.push(taskIdFor(track, i));
  }
  for (let i = 1; i <= 500 && out.length < n; i++) out.push(labIdFor(i));
  return out;
}
function withWins(n: number, extra: string[] = []): V2State {
  let s = defaultV2();
  for (const id of [...winIds(n), ...extra]) s = awardCompletion(s, id, "2026-01-01T00:00:00.000Z").state;
  return s;
}

/* ---------------- level boundaries ---------------- */
const levelCases: [number, number, string][] = [
  [0, 0, "E"],
  [9, 0, "E"],
  [10, 0, "E"],
  [14, 0, "E"],
  [15, 1, "E"],
  [29, 1, "E"],
  [30, 2, "E"],
  [149, 9, "E"],
  [449, 29, "C"],
  [450, 30, "C"],
  [999, 66, "S"],
  [1000, 66, "S"],
  [1499, 99, "SSS"],
  [1500, 100, "MAX"],
];
const rankCases: [number, string][] = [
  [0, "E"], [1, "E"], [9, "E"], [10, "D"], [19, "D"], [20, "C"], [34, "C"],
  [35, "B"], [49, "B"], [50, "A"], [64, "A"], [65, "S"], [79, "S"],
  [80, "SS"], [89, "SS"], [90, "SSS"], [99, "SSS"], [100, "MAX"],
];
for (const [level, rank] of rankCases) check(`rankForLevel(${level}) = ${rank}`, rankForLevel(level) === rank, rankForLevel(level));
for (const [wins, level, rank] of levelCases) {
  check(`level for ${wins} wins = ${level}`, levelFor(wins) === level, levelFor(wins));
  check(`rank for level ${level} = ${rank}`, rankForLevel(level) === rank, rankForLevel(level));
  const s = withWins(wins);
  const info = levelInfo(s);
  check(`requiredWins(${wins})`, info.wins === wins, info.wins);
  check(`levelInfo level(${wins})`, info.level === level, info.level);
  check(`remaining(${wins})`, info.remainingForDungeon === Math.max(0, REQUIRED_CORE_TOTAL - wins) + REQUIRED_LAB_TOTAL);
}

/* ---------------- all active languages count equally ---------------- */
{
  const s = withWins(12, ["RS-001", "KT-001", "SQL-001"]);
  const info = levelInfo(s);
  check("all 15 languages count equally", info.wins === 15 && info.level === 1 && xpEarned(s) === 150, info);
  check("all language tasks are required", isRequiredTask("C-001") && !isElectiveTask("C-001"));
  check("LEVEL_SIZE tasks give level 1", levelInfo(withWins(LEVEL_SIZE)).level === 1);
  // Bonus XP can unlock a level up to two Learn tasks early, but never level 100.
  let bonus = withWins(14);
  bonus = awardCompletion(bonus, labIdFor(1), "2026-01-01T00:00:00.000Z").state;
  check("bonus XP unlocks level 1 at 14 Learn tasks", levelInfo(bonus).level === 1, levelInfo(bonus));
  let early100 = withWins(1499);
  for (let i = 1; i <= 500; i++) early100 = awardCompletion(early100, labIdFor(i), "2026-01-01T00:00:00.000Z").state;
  check("labs cannot replace Learn tasks for level 100", levelInfo(early100).level === 99 && !finalDungeonUnlocked(early100), levelInfo(early100));
}

/* ---------------- duplicate completion pays once ---------------- */
{
  let s = defaultV2();
  const first = awardCompletion(s, "HTML-001", "2026-01-01T00:00:00.000Z");
  s = first.state;
  const second = awardCompletion(s, "HTML-001", "2026-01-01T00:00:01.000Z");
  check("first win pays 10", first.firstWin && first.awarded === 10);
  check("repeat win pays 0", !second.firstWin && second.awarded === 0);
  check("xp earned once", xpEarned(s) === 10 && Object.keys(s.ledger).length === 1, xpEarned(s));
}

/* ---------------- mastery badge once + level up signal ---------------- */
{
  let s = defaultV2();
  for (let i = 1; i <= 100; i++) s = awardCompletion(s, taskIdFor("HTML", i), "2026-01-01T00:00:00.000Z").state;
  check("mastery badge awarded at 100", s.badges.includes("mastery:HTML"), s.badges);
  const again = awardCompletion(s, "HTML-100", "2026-01-01T00:00:00.000Z");
  check("mastery badge only once", again.newBadges.length === 0 && again.awarded === 0);
}

/* ---------------- unlock rules ---------------- */
{
  let s = defaultV2();
  check("task 001 open", isTrackTaskUnlocked(s, "HTML", 1));
  check("task 002 locked", !isTrackTaskUnlocked(s, "HTML", 2));
  s = awardCompletion(s, "HTML-001").state;
  check("task 002 open after 001", isTrackTaskUnlocked(s, "HTML", 2));
  check("task 003 still locked", !isTrackTaskUnlocked(s, "HTML", 3));
  check("currentTaskNumber = 2", currentTaskNumber(s, "HTML") === 2);
  check("practice locked before core", !practiceUnlocked(s) && !isLabUnlocked(s, 1));
}

/* ---------------- practice + final dungeon ---------------- */
{
  const coreDone = withWins(TOTAL_LEARN_TASKS);
  check("core complete at 1500", coreComplete(coreDone) && practiceUnlocked(coreDone));
  check("lab 001 open after core", isLabUnlocked(coreDone, 1));
  check("lab 002 locked before lab 001", !isLabUnlocked(coreDone, 2));
  check("final dungeon locked at 1500 Learn tasks without labs", !finalDungeonUnlocked(coreDone));
  check("level 100 at 1500 Learn tasks", levelInfo(coreDone).level === 100 && MAX_LEVEL === 100);
  const lab1 = awardCompletion(coreDone, labIdFor(1), "2026-01-02T00:00:00.000Z");
  check("lab 002 open after lab 001", isLabUnlocked(lab1.state, 2));
  check("current lab = 2", currentLabNumber(lab1.state) === 2);
  check("lab pays 15 XP", lab1.awarded === 15, lab1.awarded);
  const almost = withWins(TOTAL_LEARN_TASKS + REQUIRED_LAB_TOTAL - 1);
  check("final dungeon locked at 499 labs", !finalDungeonUnlocked(almost));
  check("level 100 at 1500 Learn + 499 labs", levelInfo(almost).level === 100);
  const done = withWins(TOTAL_LEARN_TASKS + REQUIRED_LAB_TOTAL);
  check("final dungeon unlocked at 1500 Learn + 500 labs", finalDungeonUnlocked(done));
  check("level 100 at 2000 total", levelInfo(done).level === 100 && MAX_LEVEL === 100);
  check("unlockedAt set once", Boolean(done.finalDungeon.unlockedAt));
  const next = nextStep(done);
  check("next step is final dungeon", next.kind === "final-dungeon", next);
  const early = nextStep(defaultV2());
  check("next step on fresh state is a task", early.kind === "task" && early.n === 1, early);
  check("labs cannot replace Learn tasks", levelInfo(withWins(TOTAL_LEARN_TASKS + REQUIRED_LAB_TOTAL - 1)).level === 100 && !finalDungeonUnlocked(withWins(TOTAL_LEARN_TASKS + REQUIRED_LAB_TOTAL - 1)));
}

/* ---------------- XP spend, hints ---------------- */
{
  let s = withWins(1); // 10 XP
  check("hint 1 free", nextHintCost(s, "HTML-001") === 0 && applyHint(s, "HTML-001").charged === 0);
  s = applyHint(s, "HTML-001").state;
  s = applyHint(s, "HTML-001").state;
  s = applyHint(s, "HTML-001").state;
  check("3 hints free", s.hints["HTML-001"] === 3 && xpSpent(s) === 0);
  check("hint 4 costs 2", nextHintCost(s, "HTML-001") === HINT_COST);
  const h4 = applyHint(s, "HTML-001");
  check("hint 4 charged 2", h4.ok && h4.charged === 2, h4);
  s = h4.state;
  check("balance after hint 4", xpAvailable(s) === 8, xpAvailable(s));
  // Zero balance cannot buy a hint, and nothing changes.
  let zero = defaultV2();
  zero = applyHint(applyHint(applyHint(zero, "C-001").state, "C-001").state, "C-001").state;
  const denied = applyHint(zero, "C-001");
  check("hint denied at 0 XP", !denied.ok && denied.reason === "insufficient_xp" && xpAvailable(denied.state) === 0);
  check("denied hint keeps hint count", (denied.state.hints["C-001"] ?? 0) === 3);

  // A canceled purchase leaves the state unchanged.
  const before = JSON.stringify(zero);
  const again = applyHint(zero, "C-001");
  check("canceled purchase is a no-op", !again.ok && JSON.stringify(again.state) === before);
}

/* ---------------- failed checks ---------------- */
{
  let s = withWins(2); // 20 XP; same task repeated failures
  const task = "HTML-002";
  for (let i = 1; i <= 4; i++) {
    const r = recordFailedCheck(s, task, `2026-01-01T00:00:0${i}.000Z`);
    s = r.state;
    if (i < 4) check(`failure ${i} charges 0`, r.charged === 0);
    if (i === 4) check("failure 4 warns next", r.warnNext && r.charged === 0, r);
  }
  const fifth = recordFailedCheck(s, task, "2026-01-01T00:00:05.000Z");
  check("failure 5 charges 5", fifth.charged === FAILURE_COST && fifth.count === 5, fifth);
  s = fifth.state;
  check("balance after failure 5", xpAvailable(s) === 15);
  for (let i = 6; i <= 9; i++) s = recordFailedCheck(s, task, "2026-01-01T00:00:06.000Z").state;
  const tenth = recordFailedCheck(s, task, "2026-01-01T00:00:10.000Z");
  check("failure 10 charges 5", tenth.charged === 5, tenth);
  s = tenth.state;
  check("deductions capped at 10", taskDeducted(s, task) === 10 && xpAvailable(s) === 10, { ded: taskDeducted(s, task), xp: xpAvailable(s) });
  for (let i = 11; i <= 15; i++) s = recordFailedCheck(s, task, "2026-01-01T00:00:11.000Z").state;
  check("failure 15 charges 0 at cap", taskDeducted(s, task) === 10 && failedChecks(s, task) === 15);
  // At zero balance a charge takes nothing.
  let zero = defaultV2();
  for (let i = 1; i <= 5; i++) zero = recordFailedCheck(zero, "C-002").state;
  check("zero balance never goes negative", xpAvailable(zero) === 0);
}

/* ---------------- timer and overtime ---------------- */
{
  const T0 = 1_700_000_000_000;
  let s = withWins(3); // 30 XP
  s = startAttempt(s, "HTML-003", 20, T0);
  // 20 active minutes: no overtime.
  let r = settleAttempt(s, "HTML-003", T0 + 20 * 60_000);
  s = r.state;
  check("20/20 minutes charges 0", r.charged === 0 && !r.frozen, r);
  // 21 minutes: 1 XP.
  r = settleAttempt(s, "HTML-003", T0 + 21 * 60_000);
  s = r.state;
  check("minute 21 charges 1", r.charged === 1 && xpAvailable(s) === 29, r);
  // 25 minutes: 4 more full minutes = 4 XP, total 5.
  r = settleAttempt(s, "HTML-003", T0 + 25 * 60_000);
  s = r.state;
  check("minute 25 total charge 5", r.charged === 4 && taskDeducted(s, "HTML-003") === 5, r);
  // 31 minutes: +6, but the cap stops at 10 total.
  r = settleAttempt(s, "HTML-003", T0 + 31 * 60_000);
  s = r.state;
  check("overtime respects 10 XP cap", taskDeducted(s, "HTML-003") === 10 && !r.frozen, { ded: taskDeducted(s, "HTML-003"), r });
  // 60 minutes: frozen, code is kept by the caller.
  r = settleAttempt(s, "HTML-003", T0 + 60 * 60_000);
  s = r.state;
  check("60 minutes freezes", r.frozen && s.attempts["HTML-003"].frozen, r);
  check("frozen attempt no longer ticks", s.attempts["HTML-003"].lastTickAt === null);
  // A 60-minute target has no overtime window.
  let long = withWins(3);
  long = startAttempt(long, "HTML-004", 60, T0);
  const longSettle = settleAttempt(long, "HTML-004", T0 + 59 * 60_000);
  check("60 minute target: no overtime at 59", longSettle.charged === 0 && !longSettle.frozen);
  const longFreeze = settleAttempt(long, "HTML-004", T0 + 60 * 60_000);
  check("60 minute target freezes at 60", longFreeze.frozen && longFreeze.charged === 0);
  // Paused time (hidden tab) is not billed.
  let paused = withWins(3);
  paused = startAttempt(paused, "HTML-005", 20, T0);
  paused = pauseAttempt(paused, "HTML-005", T0 + 10 * 60_000); // 10 active min
  const pausedSettle = settleAttempt(paused, "HTML-005", T0 + 120 * 60_000); // 110 min wall time later
  check("paused wall time is not charged", pausedSettle.charged === 0 && pausedSettle.state.attempts["HTML-005"].activeMs === 10 * 60_000, pausedSettle);
  paused = resumeAttempt(pausedSettle.state, "HTML-005", T0 + 120 * 60_000);
  const resumed = settleAttempt(paused, "HTML-005", T0 + 131 * 60_000); // 10 + 11 = 21 active min
  check("resumed time bills the 21st minute", resumed.charged === 1, resumed);
  // Failure + overtime share the 10 XP cap.
  let shared = withWins(3);
  shared = startAttempt(shared, "HTML-006", 10, T0);
  for (let i = 1; i <= 5; i++) shared = recordFailedCheck(shared, "HTML-006").state; // -5
  const sharedSettle = settleAttempt(shared, "HTML-006", T0 + 25 * 60_000); // 15 overtime minutes
  check("failure + overtime capped at 10", taskDeducted(sharedSettle.state, "HTML-006") === 10 && sharedSettle.charged === 5, sharedSettle);
}

/* ---------------- check outcome -> pass advances, fail stays ---------------- */
{
  // Fresh track task: a failed check keeps the learner on task 001.
  const fresh = defaultV2();
  const failed = applyCheckOutcome(fresh, "HTML-001", "failed", "2026-01-01T00:00:00.000Z");
  check("failed check does not complete the task", !failed.advanced && !failed.state.completions["HTML-001"]);
  check("failed check keeps the learner on task 001", currentTaskNumber(failed.state, "HTML") === 1);
  check("failed check keeps task 002 locked", !isTrackTaskUnlocked(failed.state, "HTML", 2));
  check("failed check is counted", failedChecks(failed.state, "HTML-001") === 1 && failed.failure?.count === 1);
  check("failed check pays no XP", xpAvailable(failed.state) === 0);

  // Passing all cases advances to the next task and pays 10 XP once.
  const passed = applyCheckOutcome(fresh, "HTML-001", "passed", "2026-01-01T00:00:00.000Z");
  check("passed check advances", passed.advanced && passed.nextUnlocked);
  check("passed check completes the task", Boolean(passed.state.completions["HTML-001"]));
  check("passed check unlocks task 002", isTrackTaskUnlocked(passed.state, "HTML", 2));
  check("passed check moves current task to 002", currentTaskNumber(passed.state, "HTML") === 2);
  check("passed check awards 10 XP once", xpAvailable(passed.state) === 10 && passed.award?.awarded === 10);

  // Repeating a pass on the same task keeps state and does not double-pay.
  const repeat = applyCheckOutcome(passed.state, "HTML-001", "passed", "2026-01-01T00:00:01.000Z");
  check("repeat pass does not advance again", !repeat.advanced && repeat.award?.awarded === 0);
  check("repeat pass pays no extra XP", xpAvailable(repeat.state) === 10);

  // Unavailable grading changes nothing and never counts as a failure.
  const before = JSON.stringify(fresh);
  const unavailable = applyCheckOutcome(fresh, "HTML-001", "unavailable");
  check("unavailable grading changes nothing", JSON.stringify(unavailable.state) === before);
  check("unavailable grading is not a failure", !unavailable.failure && !unavailable.advanced);

  // Task 002 stays locked after task 001 fails, and opens after task 001 passes.
  const afterFailThenPass = applyCheckOutcome(failed.state, "HTML-001", "passed", "2026-01-01T00:00:02.000Z");
  check("pass after a failure opens task 002", isTrackTaskUnlocked(afterFailThenPass.state, "HTML", 2));
  check("pass after a failure still pays 10 XP", xpAvailable(afterFailThenPass.state) === 10);

  // Labs follow the same rule: fail stays, pass opens the next lab.
  const coreDone = withWins(TOTAL_LEARN_TASKS);
  const labFail = applyCheckOutcome(coreDone, labIdFor(1), "failed", "2026-01-01T00:00:00.000Z");
  check("failed lab stays on lab 001", currentLabNumber(labFail.state) === 1 && !isLabUnlocked(labFail.state, 2));
  const labPass = applyCheckOutcome(coreDone, labIdFor(1), "passed", "2026-01-01T00:00:00.000Z");
  check("passed lab unlocks lab 002", labPass.advanced && labPass.nextUnlocked && isLabUnlocked(labPass.state, 2));
  check("passed lab moves current lab to 002", currentLabNumber(labPass.state) === 2);
  check("passed lab pays 15 XP", labPass.award?.awarded === 15, labPass.award);

  // Last task of a track passes into the next eligible step (C-001).
  let trackDone = defaultV2();
  for (let i = 1; i <= 100; i++) {
    trackDone = applyCheckOutcome(trackDone, taskIdFor("HTML", i), "passed", "2026-01-01T00:00:00.000Z").state;
  }
  const step = nextStep(trackDone);
  check("HTML 100 pass opens C 001", step.kind === "task" && step.track === "C" && step.n === 1, step);
  check("HTML 100 pass awards the mastery badge", trackDone.badges.includes("mastery:HTML"));

  // Last lab pass opens the Final Dungeon at 1,500 Learn tasks + 500 labs.
  const almost = withWins(TOTAL_LEARN_TASKS + REQUIRED_LAB_TOTAL - 1);
  const lastLab = applyCheckOutcome(almost, labIdFor(500), "passed", "2026-01-01T00:00:00.000Z");
  check("lab 500 pass unlocks the Final Dungeon", lastLab.advanced && lastLab.nextUnlocked && finalDungeonUnlocked(lastLab.state));
  check("level 100 after lab 500 pass", levelInfo(lastLab.state).level === 100);
}

/* ---------------- merge ---------------- */
{
  let a = defaultV2();
  a = awardCompletion(a, "HTML-001", "2026-01-01T00:00:00.000Z").state;
  a = applyHint(applyHint(applyHint(applyHint(a, "HTML-002").state, "HTML-002").state, "HTML-002").state, "HTML-002").state;
  let b = defaultV2();
  b = awardCompletion(b, "HTML-002", "2026-01-01T00:00:01.000Z").state;
  b = { ...b, drafts: { "HTML-003": "code b" } };
  const merged = mergeV2(a, b);
  check("merge keeps both wins", Boolean(merged.completions["HTML-001"] && merged.completions["HTML-002"]));
  check("merge keeps ledger union", Object.keys(merged.ledger).length === 3, Object.keys(merged.ledger));
  check("merge never double-pays", xpEarned(merged) === 20 && xpSpent(merged) === 2 && xpAvailable(merged) === 18);
  check("merge keeps hints and drafts", merged.hints["HTML-002"] === 4 && merged.drafts["HTML-003"] === "code b");
  const again = mergeV2(merged, a);
  check("merge is idempotent", JSON.stringify(again) === JSON.stringify(merged));
}

/* ---------------- archived tracks keep history, never block ---------------- */
{
  let legacy = defaultV2();
  for (let i = 1; i <= 100; i++) legacy = awardCompletion(legacy, taskIdFor("PLS", i), "2026-01-01T00:00:00.000Z").state;
  legacy = awardCompletion(legacy, taskIdFor("TSQL", 1), "2026-01-01T00:00:00.000Z").state;
  legacy = { ...legacy, badges: [...legacy.badges, "legacy:kept"] };
  check("archived wins excluded from active progress", requiredWins(legacy).core === 0 && archivedWins(legacy) === 101, requiredWins(legacy));
  check("archived completions keep XP", xpEarned(legacy) === 1010 && Object.keys(legacy.completions).length === 101, xpEarned(legacy));
  check("archived completions keep level", levelInfo(legacy).level >= 6 && legacy.badges.includes("legacy:kept") && legacy.badges.includes("mastery:PLS"), levelInfo(legacy));
  check("archived tracks never unlock active practice", !practiceUnlocked(legacy) && !coreComplete(legacy));
  check("archived routes detected", isArchivedTrack("PLS") && isArchivedTrack("pls") && isArchivedTrack("TSQL-050") && !isArchivedTrack("SQL"));
  check("removed tracks are not required tasks", !isRequiredTask("PLS-001") && !isRequiredTask("TSQL-001"));
}

/* ---------------- report ---------------- */
console.log(`verify-v2: ${passed} checks passed, ${failures.length} failed`);
for (const item of failures) console.error("FAIL " + item);
if (failures.length > 0) process.exit(1);
console.log("OK verify-v2");
