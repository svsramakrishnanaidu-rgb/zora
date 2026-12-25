/**
 * Verifies the learning intelligence calculations against hand-computed
 * numbers. No network, no browser. Run with: bun tests/unit/check-intelligence.ts
 */
import { QUESTS } from "@/packages/curriculum/quests/index";
import { buildProfile, predictWeaknesses } from "@/packages/analytics/profile";
import { INTERVALS, dueReviews, gradeReview, newReview, retentionRate } from "@/packages/analytics/revision";
import { activityByDay, dailyQuests, heatmap, personalRecords, report } from "@/packages/analytics/reports";
import { classifyMistake } from "@/packages/analytics/mistakes";
import type { Progress } from "@/packages/shared/types";
import { defaultV2 } from "@/packages/curriculum/v2/engine";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, extra = "") {
  if (cond) {
    pass += 1;
  } else {
    fail += 1;
    console.error(`FAIL ${name}${extra ? ` — ${extra}` : ""}`);
  }
}
const near = (a: number, b: number, tol = 0.005) => Math.abs(a - b) <= tol;

const DAY = 86_400_000;
const now = new Date("2026-12-13T12:00:00.000Z");
const dsaW1 = QUESTS.filter((q) => q.path === "dsa" && q.world === 1).slice(0, 3);
const ids = dsaW1.map((q) => q.id);

function base(): Progress {
  return {
    version: 1,
    name: "Tester",
    path: "dsa",
    onboarding: {
      done: true,
      goal: "dsa",
      mode: "dsa",
      language: "python",
      developerClass: "builder",
      assessment: { score: 3, total: 5, at: new Date(now.getTime() - 30 * DAY).toISOString() },
      startedAt: new Date(now.getTime() - 30 * DAY).toISOString(),
    },
    createdAt: new Date(now.getTime() - 30 * DAY).toISOString(),
    wins: {},
    drafts: {},
    reflections: {},
    attempts: {},
    hints: {},
    timeSpentSec: 90 * 60,
    streakCount: 2,
    streakDay: now.toISOString().slice(0, 10),
    achievements: [],
    lessonsDone: {},
    mistakes: [],
    reviews: {},
    plans: {},
    focus: [],
    notes: [],
    flashcards: [],
    prefs: { recommendations: true, persistHistory: true, voice: true, analytics: true },
    rpg: {
      avatar: { skin: 0, hair: 0, hairColor: 0, eyes: 0, outfit: 0, accessory: 0, aura: 0 },
      title: null,
      playerClass: null,
      cosmetics: [],
      equipped: [],
      boss: {},
      story: { seen: [], skipped: false },
      arena: { survivalBest: 0, timeAttackBest: 0, reverseBest: 0 },
      companion: null,
      serverXp: 0,
      claimed: [],
    },
    settings: { lang: "en", theme: "dark", reducedMotion: false, highContrast: false, editorFontSize: 14, gradeLanguage: "javascript" },
    aiConsent: false,
    v2: defaultV2(),
  };
}

// --- Profile evidence ---
const p = base();
p.wins[ids[0]] = { at: new Date(now.getTime() - 5 * DAY).toISOString(), xp: 100, attempts: 1, hints: 0, independent: true };
p.wins[ids[1]] = { at: new Date(now.getTime() - 4 * DAY).toISOString(), xp: 120, attempts: 2, hints: 2, independent: false };
p.attempts = { [ids[0]]: 3, [ids[1]]: 2, [ids[2]]: 1 };
p.hints = { [ids[1]]: 2 };
p.mistakes = [
  { id: "m1", at: new Date(now.getTime() - 4 * DAY).toISOString(), questId: ids[2], kind: "boundary", detail: "expected 0", resolved: false },
];

const profile = buildProfile(p, now);
check("wins counted", profile.wins === 2, String(profile.wins));
check("checks counted", profile.checks === 6, String(profile.checks));
check("accuracy = wins / checks", near(profile.accuracy, 2 / 6), String(profile.accuracy));
check("hint dependency = hints / wins", near(profile.hintDependency, 1), String(profile.hintDependency));
check("independence = 1 - hints/(3*wins)", near(profile.independence, 1 - 2 / 6), String(profile.independence));
check("xp totals only stored wins", profile.xp === 220, String(profile.xp));
check("topic mastery uses evidence, not xp", profile.topics[0].mastery === 31, String(profile.topics[0].mastery));
check("mastery is not equal to xp", profile.topics[0].mastery !== profile.xp);
check("mistake kinds counted", profile.mistakeKinds[0]?.kind === "boundary" && profile.mistakeKinds[0]?.count === 1);
check("evidence count adds wins, checks, hints, mistakes", profile.evidenceCount === 2 + 6 + 2 + 1);

const weak = predictWeaknesses(profile, p);
check("weakness keeps a score", weak.length === 1, String(weak.length));
check("weakness shows evidence", weak[0]?.evidence.join(" ").includes("Accuracy 33%"), weak[0]?.evidence.join(" "));
check("weakness suggests a prerequisite", typeof weak[0]?.prerequisite === "string" && weak[0].prerequisite.length > 0);

// --- Spaced repetition ---
check("intervals are 1,3,7,14,30,60", INTERVALS.join(",") === "1,3,7,14,30,60");
const first = newReview("X", now);
check("new review is due after 1 day", first.dueAt.slice(0, 10) === "2026-12-14", first.dueAt);
check("new review starts at step 0", first.step === 0);

const step1 = gradeReview(first, true, now);
check("pass moves to step 1", step1.step === 1);
check("pass raises ease to 2.3", step1.ease === 2.3, String(step1.ease));
check("second interval is 3 days at ease 2.2 rounded", step1.dueAt.slice(0, 10) === "2026-12-16", step1.dueAt);

const step2 = gradeReview(step1, true, now);
check("second pass moves to step 2", step2.step === 2, String(step2.step));
check("third interval stretches with ease", step2.dueAt.slice(0, 10) === "2026-12-21", step2.dueAt);

const failed = gradeReview(step2, false, now);
check("miss drops two steps to 0", failed.step === 0, String(failed.step));
check("miss lowers ease to 2.2", failed.ease === 2.2, String(failed.ease));
check("miss returns after one day", failed.dueAt.slice(0, 10) === "2026-12-14", failed.dueAt);
check("history keeps both grades", failed.history.length === 3);

p.reviews = {
  [ids[0]]: { questId: ids[0], step: 1, ease: 2.3, dueAt: new Date(now.getTime() - 2 * DAY).toISOString(), history: [{ at: new Date(now.getTime() - 9 * DAY).toISOString(), ok: true }] },
  [ids[1]]: newReview(ids[1], now),
};
const due = dueReviews(p, now);
check("one review is due", due.length === 1, String(due.length));
check("overdue day count", due[0].overdueDays === 2, String(due[0].overdueDays));
check("retention = 1/1 passed", near(retentionRate(p).rate, 1));

// --- Charts and reports ---
const cells = heatmap(p, 13, now);
check("heatmap has 13 weeks", cells.length === 91, String(cells.length));
check("heatmap marks the win day", cells.find((cell) => cell.day === new Date(now.getTime() - 4 * DAY).toISOString().slice(0, 10))?.value === 1);
check("activity window length", activityByDay(p, 14, now).length === 14);
check("activity shows wins", activityByDay(p, 14, now).reduce((sum, row) => sum + row.wins, 0) === 2);

const q = base();
q.wins[ids[0]] = { at: new Date(now.getTime() - DAY).toISOString(), xp: 100, attempts: 1, hints: 0, independent: true };
q.wins[ids[1]] = { at: new Date(now.getTime() - DAY).toISOString(), xp: 120, attempts: 2, hints: 0, independent: true };
q.wins[ids[2]] = { at: new Date(now.getTime() - 10 * DAY).toISOString(), xp: 140, attempts: 3, hints: 1, independent: false };
q.focus = [{ at: new Date(now.getTime() - DAY).toISOString(), minutes: 25 }];
const qProfile = buildProfile(q, now);
const weekly = report(q, qProfile, 7, "Weekly", now);
const monthly = report(q, qProfile, 30, "Monthly", now);
check("weekly report counts only the window", weekly.wins === 2, String(weekly.wins));
check("monthly report counts the window", monthly.wins === 3, String(monthly.wins));
check("weekly report names the weakest topic", weekly.weakestTopic === "Syntax Valley", String(weekly.weakestTopic));
check("monthly retention is zero without reviews", monthly.retention === 0);

const records = personalRecords(q);
check("best day counts same-day wins", records.bestDayWins === 2, String(records.bestDayWins));
check("longest focus", records.longestFocus === 25, String(records.longestFocus));
check("fewest checks for a win", records.fewestAttemptsWin?.attempts === 1, JSON.stringify(records.fewestAttemptsWin));

const daily = dailyQuests({ ...q, plans: { [now.toISOString().slice(0, 10)]: { objective: "Finish two quests", targetWins: 2, done: false } } }, qProfile, now);
check("daily quests include the saved plan", daily.some((item) => item.id === "plan" && item.title === "Finish two quests"));
check("daily quests are capped at three", daily.length <= 3, String(daily.length));

// --- Mistake classification ---
const dsaQuest = QUESTS.find((item) => item.path === "dsa" && item.lang === "javascript")!;
check("syntax from parser message", classifyMistake({ quest: dsaQuest, error: "SyntaxError: Unexpected token ')'", results: [] }).kind === "syntax");
check("runtime from TypeError", classifyMistake({ quest: dsaQuest, error: "TypeError: x is not a function", results: [] }).kind === "runtime");
check(
  "boundary from empty input",
  classifyMistake({ quest: dsaQuest, error: null, results: [{ index: 0, hidden: false, label: "empty", input: "[]", expected: "0", actual: "null", pass: false }] }).kind === "boundary",
);
check(
  "logic from a plain mismatch",
  classifyMistake({ quest: dsaQuest, error: null, results: [{ index: 0, hidden: false, label: "case", input: "2,3", expected: "5", actual: "6", pass: false }] }).kind === "logic",
);
// No shipped quest uses the SQL checker yet, so the SQL branch is tested with a labelled copy.
const sqlQuest = { ...dsaQuest, lang: "sql" as const };
check("sql quest kind", classifyMistake({ quest: sqlQuest, error: null, results: [] }).kind === "sql");
const apiQuest = QUESTS.find((item) => item.path === "fullstack" && item.world === 5);
check("fullstack late world is api", Boolean(apiQuest) && classifyMistake({ quest: apiQuest!, error: null, results: [] }).kind === "api");
const feQuest = QUESTS.find((item) => item.path === "fullstack" && item.world === 1);
check("fullstack early world is frontend", Boolean(feQuest) && classifyMistake({ quest: feQuest!, error: null, results: [] }).kind === "frontend");
check(
  "resolved mistakes stay in memory",
  (() => {
    const fixed = buildProfile({ ...p, mistakes: [{ ...p.mistakes[0], resolved: true }] }, now);
    return fixed.mistakeKinds[0]?.count === 1;
  })(),
);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
