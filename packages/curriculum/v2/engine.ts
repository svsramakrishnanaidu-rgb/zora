/**
 * ZORA curriculum engine (version 2).
 *
 * Pure rules shared by the UI, the API and the tests. No catalog data and no
 * browser APIs are imported here, so the file stays small in the client
 * bundle and can run in a script.
 *
 * Rules (one editable configuration):
 *  - all active languages have 100 Learn tasks each: 15 x 100 = 1,500 main tasks
 *  - every unique verified Learn task awards 10 XP; every unique lab awards 15 XP
 *  - every 15 Learn tasks and 150 eligible lifetime XP raise one Hunter level
 *  - levels 1-99 need XP >= 150*L and Learn tasks >= 15*L - 2 (bonus XP can
 *    unlock a level up to two Learn tasks early)
 *  - level 100 strictly needs all 1,500 verified active Learn tasks
 *  - maximum base XP is 1,500 * 10 + 500 * 15 = 22,500
 *  - earned XP and spent XP are separate ledger rows; available XP never goes below 0
 *  - first 3 hints on a task are free; hint 4+ costs 2 XP
 *  - every 5th distinct failed Check on a task costs 5 XP
 *  - overtime costs 1 XP per full active minute beyond the task budget, up to 60 minutes
 *  - failure and overtime deductions together are capped at 10 XP per task
 *  - Practice unlocks after all 1,500 active Learn tasks are complete
 *  - the Final Dungeon unlocks at Level 100 and 500 verified labs
 *  - PL/SQL (PLS) and T-SQL (TSQL) are archived: their old completions and
 *    badges stay in learner history and still help the task-count level gate,
 *    but they never block active progression.
 */

export const ALL_TRACKS = [
  "C",
  "CPP",
  "JAVA",
  "PY",
  "HTML",
  "CSS",
  "JS",
  "TS",
  "PHP",
  "CS",
  "RB",
  "GO",
  "RS",
  "KT",
  "SQL",
] as const;

/** Tracks removed from the active curriculum. Definitions are archived. */
export const ARCHIVED_TRACKS = ["PLS", "TSQL"] as const;

export const DSA_TRACKS = ["C", "CPP", "JAVA", "PY"] as const;
export const FULLSTACK_TRACKS = [
  "HTML",
  "CSS",
  "JS",
  "TS",
  "PHP",
  "CS",
  "RB",
  "GO",
  "RS",
  "KT",
  "SQL",
] as const;

export type TrackId = (typeof ALL_TRACKS)[number];
/** Every active language contributes equally to the Learn totals. */
export const REQUIRED_TRACKS = ALL_TRACKS;
export type RequiredTrack = (typeof ALL_TRACKS)[number];

export const TRACK_LABELS: Record<string, string> = {
  C: "C",
  CPP: "C++",
  JAVA: "Java",
  PY: "Python",
  HTML: "HTML",
  CSS: "CSS",
  JS: "JavaScript",
  TS: "TypeScript",
  PHP: "PHP",
  CS: "C#",
  RB: "Ruby",
  GO: "Go",
  RS: "Rust",
  KT: "Kotlin",
  SQL: "SQL",
  PLS: "PL/SQL",
  TSQL: "T-SQL",
};

/** The website path recommends these five tracks, in this order. */
export const RECOMMENDED_TRACKS: { track: TrackId; why: string }[] = [
  { track: "HTML", why: "HTML gives a web page its structure." },
  { track: "CSS", why: "CSS controls layout and visual design." },
  { track: "JS", why: "JavaScript adds interaction in the browser." },
  { track: "PY", why: "Python teaches DSA and backend logic." },
  { track: "SQL", why: "SQL stores and reads data." },
];

export const TASKS_PER_TRACK = 100;
export const LEVEL_SIZE = ALL_TRACKS.length;
export const XP_PER_WIN = 10;
export const XP_PER_LAB = 15;
export const XP_PER_LEVEL = XP_PER_WIN * LEVEL_SIZE;
export const TOTAL_LEARN_TASKS = ALL_TRACKS.length * TASKS_PER_TRACK;
export const REQUIRED_CORE_TOTAL = TOTAL_LEARN_TASKS;
export const REQUIRED_LAB_TOTAL = 500;
export const REQUIRED_TOTAL = TOTAL_LEARN_TASKS;
export const MAX_LEVEL = 100;
export const MAX_BASE_XP = TOTAL_LEARN_TASKS * XP_PER_WIN + REQUIRED_LAB_TOTAL * XP_PER_LAB;
export const FREE_HINTS = 3;
export const HINT_COST = 2;
export const FAILURES_PER_CHARGE = 5;
export const FAILURE_COST = 5;
export const DEDUCTION_CAP = 10;
export const OVERTIME_COST_PER_MINUTE = 1;
export const MAX_ATTEMPT_MINUTES = 60;
export const MIN_ATTEMPT_MINUTES = 10;

/* ------------------------------------------------------------------ */
/* IDs                                                                 */
/* ------------------------------------------------------------------ */

export function taskIdFor(track: string, n: number): string {
  return `${track}-${String(n).padStart(3, "0")}`;
}

export function labIdFor(n: number): string {
  return `LAB-${String(n).padStart(3, "0")}`;
}

export function taskNumber(id: string): number {
  const match = /-(\d{3})$/.exec(id);
  return match ? Number(match[1]) : 0;
}

export function taskTrack(id: string): string {
  if (id.startsWith("LAB-")) return "LAB";
  const match = /^([A-Z]+)-\d{3}$/.exec(id);
  return match ? match[1] : "";
}

export function isRequiredTask(id: string): boolean {
  if (/^LAB-\d{3}$/.test(id)) return true;
  return (ALL_TRACKS as readonly string[]).includes(taskTrack(id));
}

/** True for a task id or track id whose language is archived. */
export function isArchivedTrack(value: string): boolean {
  const track = value.includes("-") ? taskTrack(value) : value.toUpperCase();
  return (ARCHIVED_TRACKS as readonly string[]).includes(track);
}

export function isElectiveTask(id: string): boolean {
  if (id.startsWith("LAB-")) return false;
  return !(ALL_TRACKS as readonly string[]).includes(taskTrack(id));
}

/* ------------------------------------------------------------------ */
/* State types                                                         */
/* ------------------------------------------------------------------ */

export type XpKind = "win" | "hint" | "fail" | "overtime" | "refund";

export type XpEntry = {
  /** Stable id: the same event always has the same id, so tabs can merge safely. */
  id: string;
  at: string;
  taskId: string;
  kind: XpKind;
  /** Positive for earned XP, negative for spent XP. */
  amount: number;
  note?: string;
};

export type Completion = {
  at: string;
  xp: number;
  verified: boolean;
};

export type Attempt = {
  taskId: string;
  startedAt: number;
  minutes: number;
  activeMs: number;
  lastTickAt: number | null;
  frozen: boolean;
};

export type DungeonAttempt = {
  at: string;
  passed: boolean;
  evidence: string;
  failed: string[];
};

export type V2State = {
  version: 2;
  goal: "website" | "explore" | null;
  activeTrack: string | null;
  lastTask: string | null;
  onboardingDone: boolean;
  completions: Record<string, Completion>;
  ledger: Record<string, XpEntry>;
  hints: Record<string, number>;
  failedChecks: Record<string, number>;
  attempts: Record<string, Attempt>;
  activeTask: string | null;
  drafts: Record<string, string>;
  finalDungeon: {
    attempts: DungeonAttempt[];
    unlockedAt?: string;
    passedAt?: string;
  };
  badges: string[];
};

export function defaultV2(): V2State {
  return {
    version: 2,
    goal: null,
    activeTrack: null,
    lastTask: null,
    onboardingDone: false,
    completions: {},
    ledger: {},
    hints: {},
    failedChecks: {},
    attempts: {},
    activeTask: null,
    drafts: {},
    finalDungeon: { attempts: [] },
    badges: [],
  };
}

/* ------------------------------------------------------------------ */
/* XP, level, rank                                                     */
/* ------------------------------------------------------------------ */

/** Lifetime XP: only verified task and lab rewards. Spending never lowers this. */
export function xpEarned(state: V2State): number {
  return Object.values(state.ledger).reduce((sum, entry) => sum + (entry.kind === "win" ? Math.max(0, entry.amount) : 0), 0);
}

/** Net spendable XP removed by hints, failures, overtime and refunds. */
export function xpSpent(state: V2State): number {
  let spent = 0;
  for (const entry of Object.values(state.ledger)) {
    if (entry.amount < 0) spent += -entry.amount;
    else if (entry.kind === "refund") spent -= entry.amount;
  }
  return Math.max(0, spent);
}

export function xpRefunded(state: V2State): number {
  return Object.values(state.ledger).reduce((sum, entry) => sum + (entry.kind === "refund" ? Math.max(0, entry.amount) : 0), 0);
}

export function xpAvailable(state: V2State): number {
  return Math.max(0, xpEarned(state) - xpSpent(state));
}

export function xpHistory(state: V2State): XpEntry[] {
  return Object.values(state.ledger).sort((a, b) => b.at.localeCompare(a.at));
}

export function requiredWins(state: V2State): { core: number; labs: number; total: number } {
  let core = 0;
  let labs = 0;
  for (const id of Object.keys(state.completions)) {
    if (id.startsWith("LAB-")) labs += 1;
    else if ((ALL_TRACKS as readonly string[]).includes(taskTrack(id))) core += 1;
  }
  return { core, labs, total: core + labs };
}

/** Historical completions from archived languages. They are never required. */
export function archivedWins(state: V2State): number {
  let count = 0;
  for (const id of Object.keys(state.completions)) {
    if (!id.startsWith("LAB-") && isArchivedTrack(id)) count += 1;
  }
  return count;
}

/** Pure Learn-task level rule: 17 tasks per level, capped at 100. */
export function levelFor(wins: number): number {
  return Math.min(MAX_LEVEL, Math.floor(wins / LEVEL_SIZE));
}

/**
 * Full Hunter level rule. For levels 1-99 both eligible lifetime XP and
 * verified Learn tasks must pass the threshold. Level 100 needs all active
 * Learn tasks. Labs and side XP can help early levels, never level 100.
 * Archived language completions still count for the task gate, so removing
 * PL/SQL and T-SQL never lowers an earned Hunter level.
 */
export function levelForState(state: V2State): number {
  const w = requiredWins(state);
  const xp = xpEarned(state);
  const levelWins = w.core + archivedWins(state);
  if (w.core >= TOTAL_LEARN_TASKS && xp >= XP_PER_LEVEL * MAX_LEVEL) return MAX_LEVEL;
  for (let level = MAX_LEVEL - 1; level >= 1; level -= 1) {
    if (xp >= XP_PER_LEVEL * level && levelWins >= LEVEL_SIZE * level - 2) return level;
  }
  return 0;
}

import { rankForLevel, type RankBand } from "@/packages/curriculum/v2/ranks";
export {
  RANKS,
  nextRankForLevel,
  rankDefinitionForLevel,
  rankForLevel,
  rankTitleForLevel,
  type RankBand,
  type RankDefinition,
} from "@/packages/curriculum/v2/ranks";

export function levelInfo(state: V2State): {
  wins: number;
  core: number;
  labs: number;
  total: number;
  xpEarned: number;
  level: number;
  rank: RankBand;
  intoLevel: number;
  toNextLevel: number;
  nextLevelXp: number;
  nextLevelTasks: number;
  remainingForDungeon: number;
  remainingLearn: number;
  remainingLabs: number;
  ultimate: boolean;
} {
  const w = requiredWins(state);
  const xp = xpEarned(state);
  const level = levelForState(state);
  const levelWins = w.core + archivedWins(state);
  const intoLevel = level >= MAX_LEVEL ? 0 : levelWins % LEVEL_SIZE;
  const toNextLevel = level >= MAX_LEVEL ? 0 : LEVEL_SIZE - intoLevel;
  const nextLevel = Math.min(MAX_LEVEL, level + 1);
  return {
    wins: w.core,
    core: w.core,
    labs: w.labs,
    total: w.total,
    xpEarned: xp,
    level,
    rank: rankForLevel(level),
    intoLevel,
    toNextLevel,
    nextLevelXp: level >= MAX_LEVEL ? 0 : Math.max(0, XP_PER_LEVEL * nextLevel - xp),
    nextLevelTasks: level >= MAX_LEVEL ? 0 : Math.max(0, LEVEL_SIZE * nextLevel - 2 - levelWins),
    remainingForDungeon:
      Math.max(0, REQUIRED_CORE_TOTAL - w.core) + Math.max(0, REQUIRED_LAB_TOTAL - w.labs),
    remainingLearn: Math.max(0, REQUIRED_CORE_TOTAL - w.core),
    remainingLabs: Math.max(0, REQUIRED_LAB_TOTAL - w.labs),
    ultimate: Boolean(state.finalDungeon.passedAt),
  };
}

/* ------------------------------------------------------------------ */
/* Unlock rules                                                        */
/* ------------------------------------------------------------------ */

export function isTrackTaskComplete(state: V2State, track: string, n: number): boolean {
  return Boolean(state.completions[taskIdFor(track, n)]);
}

export function trackWins(state: V2State, track: string): number {
  let count = 0;
  for (let n = 1; n <= TASKS_PER_TRACK; n++) if (isTrackTaskComplete(state, track, n)) count += 1;
  return count;
}

/** Task 001 is open in every language. The next task opens after the previous win. */
export function isTrackTaskUnlocked(state: V2State, track: string, n: number): boolean {
  if (n < 1 || n > TASKS_PER_TRACK) return false;
  if (!(ALL_TRACKS as readonly string[]).includes(track)) return false;
  if (n === 1) return true;
  return isTrackTaskComplete(state, track, n - 1);
}

/** The current task is the first incomplete, unlocked task in that language. */
export function currentTaskNumber(state: V2State, track: string): number {
  for (let n = 1; n <= TASKS_PER_TRACK; n++) {
    if (!isTrackTaskComplete(state, track, n)) return n;
  }
  return TASKS_PER_TRACK;
}

export function coreComplete(state: V2State): boolean {
  return (ALL_TRACKS as readonly string[]).every((track) => trackWins(state, track) === TASKS_PER_TRACK);
}

/** Practice opens after all active Learn tasks are complete. */
export function practiceUnlocked(state: V2State): boolean {
  return coreComplete(state);
}

export function isLabComplete(state: V2State, n: number): boolean {
  return Boolean(state.completions[labIdFor(n)]);
}

export function isLabUnlocked(state: V2State, n: number): boolean {
  if (n < 1 || n > REQUIRED_LAB_TOTAL) return false;
  if (!practiceUnlocked(state)) return false;
  if (n === 1) return true;
  return isLabComplete(state, n - 1);
}

export function currentLabNumber(state: V2State): number {
  for (let n = 1; n <= REQUIRED_LAB_TOTAL; n++) {
    if (!isLabComplete(state, n)) return n;
  }
  return REQUIRED_LAB_TOTAL;
}

export function finalDungeonUnlocked(state: V2State): boolean {
  const info = levelInfo(state);
  return info.level >= MAX_LEVEL && info.labs >= REQUIRED_LAB_TOTAL;
}

export type NextStep = {
  kind: "task" | "lab" | "final-dungeon" | "done";
  track?: string;
  n?: number;
  label: string;
  reason: string;
};

/** The single recommended next action for a learner. */
export function nextStep(state: V2State, preferredTrack?: string | null): NextStep {
  const active = preferredTrack ?? state.activeTrack ?? null;
  if (active && (ALL_TRACKS as readonly string[]).includes(active)) {
    const n = currentTaskNumber(state, active);
    if (!isTrackTaskComplete(state, active, n)) {
      return {
        kind: "task",
        track: active,
        n,
        label: `${TRACK_LABELS[active]} ${String(n).padStart(3, "0")}`,
        reason:
          n === 1
            ? `Start ${TRACK_LABELS[active]} at task 001.`
            : `Task ${String(n - 1).padStart(3, "0")} is complete, so task ${String(n).padStart(3, "0")} is next.`,
      };
    }
  }
  // No active track or the active track is finished: first incomplete language.
  for (const trackId of ALL_TRACKS) {
    const n = currentTaskNumber(state, trackId);
    if (!isTrackTaskComplete(state, trackId, n)) {
      return {
        kind: "task",
        track: trackId,
        n,
        label: `${TRACK_LABELS[trackId]} ${String(n).padStart(3, "0")}`,
        reason: `Continue with ${TRACK_LABELS[trackId]}. All ${ALL_TRACKS.length} languages count equally.`,
      };
    }
  }
  if (practiceUnlocked(state)) {
    const n = currentLabNumber(state);
    if (!isLabComplete(state, n)) {
      return {
        kind: "lab",
        n,
        label: labIdFor(n),
        reason: n === 1 ? `All ${TOTAL_LEARN_TASKS} Learn tasks are complete. Start the practice labs.` : `Lab ${n - 1} is complete. Lab ${n} is next.`,
      };
    }
    if (finalDungeonUnlocked(state)) {
      return { kind: "final-dungeon", label: "Final Dungeon", reason: `All ${TOTAL_LEARN_TASKS} Learn tasks and ${REQUIRED_LAB_TOTAL} labs are done. Build the final project.` };
    }
  }
  return { kind: "done", label: "All done", reason: "There is no required task left." };
}

/* ------------------------------------------------------------------ */
/* Rewards                                                             */
/* ------------------------------------------------------------------ */

export function masteryBadge(track: string): string {
  return `mastery:${track}`;
}

export const MASTERY_TIERS = [
  { count: 10, id: "beginner", label: "Beginner" },
  { count: 25, id: "apprentice", label: "Apprentice" },
  { count: 50, id: "skilled", label: "Skilled" },
  { count: 75, id: "expert", label: "Expert" },
  { count: 100, id: "master", label: "Master" },
] as const;

export function masteryTierBadge(track: string, tier: string): string {
  return `mastery:${track}:${tier}`;
}

export function badgeLabel(badge: string): string {
  if (!badge.startsWith("mastery:")) return badge;
  const parts = badge.split(":");
  const track = TRACK_LABELS[parts[1] ?? ""] ?? parts[1] ?? "";
  if (parts[2]) {
    const tier = MASTERY_TIERS.find((item) => item.id === parts[2]);
    return `${track} ${tier?.label ?? parts[2]}`;
  }
  return `${track} Master`;
}

export type AwardResult = {
  state: V2State;
  firstWin: boolean;
  awarded: number;
  newBadges: string[];
  unlockedDungeon: boolean;
  leveledUp: boolean;
};

/** Adds one verified completion and its XP exactly once. */
export function awardCompletion(
  state: V2State,
  taskId: string,
  at: string = new Date().toISOString(),
): AwardResult {
  if (state.completions[taskId]) {
    return { state, firstWin: false, awarded: 0, newBadges: [], unlockedDungeon: false, leveledUp: false };
  }
  const isLab = taskId.startsWith("LAB-");
  const xp = isLab ? XP_PER_LAB : XP_PER_WIN;
  const before = levelInfo(state);
  const completions = { ...state.completions, [taskId]: { at, xp, verified: true } };
  const ledger = {
    ...state.ledger,
    [`win:${taskId}`]: { id: `win:${taskId}`, at, taskId, kind: "win" as const, amount: xp, note: isLab ? "Lab completed" : "Task completed" },
  };
  const next: V2State = { ...state, completions, ledger };
  const badges = [...state.badges];
  const track = taskTrack(taskId);
  if (track !== "LAB") {
    const wins = trackWins(next, track);
    for (const tier of MASTERY_TIERS) {
      if (wins >= tier.count) {
        const badge = masteryTierBadge(track, tier.id);
        if (!badges.includes(badge)) badges.push(badge);
      }
    }
    if (wins === TASKS_PER_TRACK) {
      const badge = masteryBadge(track);
      if (!badges.includes(badge)) badges.push(badge);
    }
  }
  next.badges = badges;
  const after = levelInfo(next);
  let unlockedDungeon = false;
  if (finalDungeonUnlocked(next) && !next.finalDungeon.unlockedAt) {
    next.finalDungeon = { ...next.finalDungeon, unlockedAt: at };
    unlockedDungeon = true;
  }
  return {
    state: next,
    firstWin: true,
    awarded: xp,
    newBadges: badges.filter((badge) => !state.badges.includes(badge)),
    unlockedDungeon,
    leveledUp: after.level > before.level,
  };
}

/* ------------------------------------------------------------------ */
/* Hints                                                               */
/* ------------------------------------------------------------------ */

/** Cost of the NEXT hint for this task (0 for hints 1-3). */
export function nextHintCost(state: V2State, taskId: string): number {
  const used = state.hints[taskId] ?? 0;
  return used < FREE_HINTS ? 0 : HINT_COST;
}

export function hintsUsed(state: V2State, taskId: string): number {
  return state.hints[taskId] ?? 0;
}

export type HintResult = {
  state: V2State;
  ok: boolean;
  charged: number;
  hintNumber: number;
  reason?: "insufficient_xp";
};

/**
 * Records the next hint for a task. Hints 1-3 are free. Hint 4 and each new
 * hint after it costs 2 XP, charged once. Passing the expected hint number
 * makes repeated delivery idempotent, so a double click cannot buy hint 5 too.
 */
export function applyHint(
  state: V2State,
  taskId: string,
  at: string = new Date().toISOString(),
  requestedHint?: number,
): HintResult {
  const current = state.hints[taskId] ?? 0;
  if (requestedHint !== undefined && requestedHint <= current) {
    return { state, ok: true, charged: 0, hintNumber: requestedHint };
  }
  const hintNumber = requestedHint !== undefined && requestedHint === current + 1 ? requestedHint : current + 1;
  if (hintNumber <= FREE_HINTS) {
    return { state: { ...state, hints: { ...state.hints, [taskId]: hintNumber } }, ok: true, charged: 0, hintNumber };
  }
  if (xpAvailable(state) < HINT_COST) {
    return { state, ok: false, charged: 0, hintNumber: current, reason: "insufficient_xp" };
  }
  const entry: XpEntry = {
    id: `hint:${taskId}:${hintNumber}`,
    at,
    taskId,
    kind: "hint",
    amount: -HINT_COST,
    note: `Hint ${hintNumber}`,
  };
  return {
    state: {
      ...state,
      hints: { ...state.hints, [taskId]: hintNumber },
      ledger: { ...state.ledger, [entry.id]: entry },
    },
    ok: true,
    charged: HINT_COST,
    hintNumber,
  };
}

/**
 * Refunds a paid hint when delivery fails. The original charge stays in the
 * ledger and a separate refund row restores spendable XP once.
 */
export function refundHint(
  state: V2State,
  taskId: string,
  hintNumber: number,
  at: string = new Date().toISOString(),
): { state: V2State; refunded: number } {
  if (hintNumber <= FREE_HINTS) return { state, refunded: 0 };
  const chargeId = `hint:${taskId}:${hintNumber}`;
  const charge = state.ledger[chargeId];
  if (!charge || charge.amount >= 0) return { state, refunded: 0 };
  const refundId = `refund:${chargeId}`;
  if (state.ledger[refundId]) return { state, refunded: 0 };
  const refunded = -charge.amount;
  const hints = { ...state.hints, [taskId]: Math.max(0, Math.min(state.hints[taskId] ?? 0, hintNumber - 1)) };
  if (hints[taskId] === 0) delete hints[taskId];
  return {
    state: {
      ...state,
      hints,
      ledger: {
        ...state.ledger,
        [refundId]: {
          id: refundId,
          at,
          taskId,
          kind: "refund",
          amount: refunded,
          note: `Refund for hint ${hintNumber}`,
        },
      },
    },
    refunded,
  };
}

/* ------------------------------------------------------------------ */
/* Failed checks                                                       */
/* ------------------------------------------------------------------ */

/** XP already deducted for one task (failures + overtime), never more than 10. */
export function taskDeducted(state: V2State, taskId: string): number {
  let total = 0;
  for (const entry of Object.values(state.ledger)) {
    if (entry.taskId === taskId && (entry.kind === "fail" || entry.kind === "overtime")) total += -entry.amount;
  }
  return Math.min(DEDUCTION_CAP, total);
}

export function failedChecks(state: V2State, taskId: string): number {
  return state.failedChecks[taskId] ?? 0;
}

export type FailureResult = {
  state: V2State;
  count: number;
  charged: number;
  /** True on the 4th, 9th, 14th... failure, before the next chargeable check. */
  warnNext: boolean;
  capReachedAt: boolean;
};

/**
 * Records one real, distinct failed Check Answer for the task.
 * Every 5th failure costs 5 XP, limited by the 10 XP task cap and the balance.
 * Blank input, runner errors and repeated delivery must call nothing.
 */
export function recordFailedCheck(
  state: V2State,
  taskId: string,
  at: string = new Date().toISOString(),
): FailureResult {
  const count = (state.failedChecks[taskId] ?? 0) + 1;
  const failed = { ...state.failedChecks, [taskId]: count };
  let next: V2State = { ...state, failedChecks: failed };
  let charged = 0;
  const chargeable = count % FAILURES_PER_CHARGE === 0;
  if (chargeable) {
    const capLeft = Math.max(0, DEDUCTION_CAP - taskDeducted(next, taskId));
    charged = Math.min(FAILURE_COST, capLeft, xpAvailable(next));
    if (charged > 0) {
      const entry: XpEntry = {
        id: `fail:${taskId}:${count}`,
        at,
        taskId,
        kind: "fail",
        amount: -charged,
        note: `Failed check ${count}`,
      };
      next = { ...next, ledger: { ...next.ledger, [entry.id]: entry } };
    }
  }
  return {
    state: next,
    count,
    charged,
    warnNext: count % FAILURES_PER_CHARGE === FAILURES_PER_CHARGE - 1,
    capReachedAt: chargeable && taskDeducted(next, taskId) >= DEDUCTION_CAP,
  };
}

/* ------------------------------------------------------------------ */
/* Timer and overtime                                                  */
/* ------------------------------------------------------------------ */

export function suggestedMinutes(minutes: number): number {
  return Math.min(MAX_ATTEMPT_MINUTES, Math.max(MIN_ATTEMPT_MINUTES, Math.round(minutes)));
}

export function startAttempt(state: V2State, taskId: string, minutes: number, nowMs: number): V2State {
  const previous = state.attempts[taskId];
  // A restart must use a fresh ledger prefix so overtime is never charged twice
  // for the same minute, even when the restart happens in the same millisecond.
  const uniqueNow = previous && nowMs <= previous.startedAt ? previous.startedAt + 1 : nowMs;
  const attempts = { ...state.attempts };
  // Pause any other active attempt so one learner has one running clock.
  for (const [id, attempt] of Object.entries(attempts)) {
    if (id !== taskId && attempt.lastTickAt !== null && !attempt.frozen) {
      attempts[id] = pauseAttemptAt(attempt, nowMs);
    }
  }
  attempts[taskId] = {
    taskId,
    startedAt: uniqueNow,
    minutes: suggestedMinutes(minutes),
    activeMs: 0,
    lastTickAt: uniqueNow,
    frozen: false,
  };
  return { ...state, attempts, activeTask: taskId };
}

function pauseAttemptAt(attempt: Attempt, nowMs: number): Attempt {
  if (attempt.frozen || attempt.lastTickAt === null) return { ...attempt, lastTickAt: null };
  const elapsed = Math.max(0, nowMs - attempt.lastTickAt);
  return { ...attempt, activeMs: attempt.activeMs + elapsed, lastTickAt: null };
}

export function pauseAttempt(state: V2State, taskId: string, nowMs: number): V2State {
  const attempt = state.attempts[taskId];
  if (!attempt) return state;
  return { ...state, attempts: { ...state.attempts, [taskId]: pauseAttemptAt(attempt, nowMs) } };
}

export function resumeAttempt(state: V2State, taskId: string, nowMs: number): V2State {
  const attempt = state.attempts[taskId];
  if (!attempt || attempt.frozen) return state;
  return { ...state, attempts: { ...state.attempts, [taskId]: { ...attempt, lastTickAt: nowMs } }, activeTask: taskId };
}

export function attemptActiveMs(attempt: Attempt, nowMs: number): number {
  if (attempt.lastTickAt === null || attempt.frozen) return attempt.activeMs;
  return attempt.activeMs + Math.max(0, nowMs - attempt.lastTickAt);
}

export function attemptRemainingMs(attempt: Attempt, nowMs: number): number {
  const active = attemptActiveMs(attempt, nowMs);
  return Math.max(0, attempt.minutes * 60_000 - active);
}

/**
 * Settles overtime for the active attempt:
 *  - each full active minute past the suggested budget costs 1 XP
 *  - a task with a 60 minute budget has no overtime window
 *  - at 60 active minutes the attempt freezes, the code is kept, charges stop
 *  - the per-task deduction cap (10 XP) includes earlier failures
 * Returns the new state and the XP charged by this call.
 */
export function settleAttempt(
  state: V2State,
  taskId: string,
  nowMs: number,
  at: string = new Date().toISOString(),
): { state: V2State; charged: number; frozen: boolean } {
  const attempt = state.attempts[taskId];
  if (!attempt) return { state, charged: 0, frozen: false };
  const activeMs = attemptActiveMs(attempt, nowMs);
  const limitMs = attempt.minutes * 60_000;
  const hardMs = MAX_ATTEMPT_MINUTES * 60_000;
  const frozen = attempt.frozen || activeMs >= hardMs;
  const base = { ...attempt, activeMs: Math.min(activeMs, hardMs), frozen, lastTickAt: frozen ? null : nowMs };
  let next: V2State = { ...state, attempts: { ...state.attempts, [taskId]: base } };
  if (frozen && !attempt.frozen) base.frozen = true;

  const activeMinutes = Math.min(MAX_ATTEMPT_MINUTES, Math.floor(activeMs / 60_000));
  const overtimeMinutes = Math.max(0, activeMinutes - attempt.minutes);
  let charged = 0;
  let alreadyCharged = 0;
  const prefix = `time:${taskId}:${attempt.startedAt}:`;
  for (const id of Object.keys(next.ledger)) if (id.startsWith(prefix)) alreadyCharged += 1;
  for (let m = alreadyCharged + 1; m <= overtimeMinutes; m++) {
    const capLeft = Math.max(0, DEDUCTION_CAP - taskDeducted(next, taskId));
    const charge = Math.min(OVERTIME_COST_PER_MINUTE, capLeft, xpAvailable(next));
    if (charge <= 0) break;
    const entry: XpEntry = {
      id: `${prefix}${m}`,
      at,
      taskId,
      kind: "overtime",
      amount: -charge,
      note: `Overtime minute ${m}`,
    };
    next = { ...next, ledger: { ...next.ledger, [entry.id]: entry } };
    charged += charge;
  }
  return { state: next, charged, frozen };
}

/* ------------------------------------------------------------------ */
/* Check outcome → progression                                         */
/* ------------------------------------------------------------------ */

export type CheckStatus = "passed" | "failed" | "unavailable";

export type CheckOutcome = {
  state: V2State;
  /** True only when this result was the first verified pass for the task. */
  advanced: boolean;
  /** True when the next step in the sequence is open after this pass. */
  nextUnlocked: boolean;
  award: AwardResult | null;
  failure: FailureResult | null;
};

/**
 * The single progression gate for Check Answer.
 *  - passed: award the task once (10 XP, or 15 XP for a lab) and open the next task or lab.
 *  - failed: count the failed check; the task stays current and the next stays locked.
 *  - unavailable: no grader ran; nothing changes and no failure is counted.
 */
export function applyCheckOutcome(
  state: V2State,
  taskId: string,
  status: CheckStatus,
  at: string = new Date().toISOString(),
): CheckOutcome {
  if (status === "passed") {
    const award = awardCompletion(state, taskId, at);
    const next = award.state;
    let nextUnlocked = false;
    if (taskId.startsWith("LAB-")) {
      const n = taskNumber(taskId);
      nextUnlocked = n < REQUIRED_LAB_TOTAL ? isLabUnlocked(next, n + 1) : finalDungeonUnlocked(next);
    } else {
      const track = taskTrack(taskId);
      const n = taskNumber(taskId);
      nextUnlocked = n < TASKS_PER_TRACK ? isTrackTaskUnlocked(next, track, n + 1) : true;
    }
    return { state: next, advanced: award.firstWin, nextUnlocked, award, failure: null };
  }
  if (status === "failed") {
    const failure = recordFailedCheck(state, taskId, at);
    return { state: failure.state, advanced: false, nextUnlocked: false, award: null, failure };
  }
  return { state, advanced: false, nextUnlocked: false, award: null, failure: null };
}

/* ------------------------------------------------------------------ */
/* Drafts                                                              */
/* ------------------------------------------------------------------ */

export function setDraft(state: V2State, taskId: string, code: string): V2State {
  return { ...state, drafts: { ...state.drafts, [taskId]: code } };
}

/* ------------------------------------------------------------------ */
/* Merge (two tabs / reload safety)                                    */
/* ------------------------------------------------------------------ */

/** Joins two copies of v2 progress. Nothing is lost; rewards are unions. */
// Map keys cannot mutate prototypes. Discard reserved keys from both snapshots.
function progressEntries<T>(record: Record<string, T>) {
  return Object.entries(record ?? {}).filter(([key]) =>
    key !== "__proto__" && key !== "constructor" && key !== "prototype");
}

export function mergeV2(a: V2State, b: V2State): V2State {
  const completions = new Map(progressEntries(a.completions));
  for (const [id, item] of progressEntries(b.completions)) {
    const old = completions.get(id);
    if (!old || item.at < old.at) completions.set(id, item);
  }
  const ledger = new Map(progressEntries(a.ledger));
  for (const [id, entry] of progressEntries(b.ledger)) {
    const old = ledger.get(id);
    if (!old || entry.at < old.at) ledger.set(id, entry);
  }
  const hints = new Map(progressEntries(a.hints));
  for (const [id, n] of progressEntries(b.hints)) hints.set(id, Math.max(hints.get(id) ?? 0, n));
  const failedChecks = new Map(progressEntries(a.failedChecks));
  for (const [id, n] of progressEntries(b.failedChecks)) failedChecks.set(id, Math.max(failedChecks.get(id) ?? 0, n));
  const attempts = new Map(progressEntries(a.attempts));
  for (const [id, attempt] of progressEntries(b.attempts)) {
    const old = attempts.get(id);
    if (!old || attempt.startedAt > old.startedAt) attempts.set(id, attempt);
  }
  const drafts = new Map(progressEntries(a.drafts));
  for (const [id, code] of progressEntries(b.drafts)) {
    if (code != null) drafts.set(id, code);
  }
  const dungeonAttempts = new Map<string, DungeonAttempt>();
  for (const item of [...(a.finalDungeon?.attempts ?? []), ...(b.finalDungeon?.attempts ?? [])]) {
    dungeonAttempts.set(item.at, item);
  }
  const dungeonTimes = [a.finalDungeon?.unlockedAt, b.finalDungeon?.unlockedAt].filter(Boolean) as string[];
  const passedTimes = [a.finalDungeon?.passedAt, b.finalDungeon?.passedAt].filter(Boolean) as string[];
  return {
    version: 2,
    goal: a.goal ?? b.goal,
    activeTrack: b.activeTrack ?? a.activeTrack,
    lastTask: b.lastTask ?? a.lastTask,
    onboardingDone: a.onboardingDone || b.onboardingDone,
    completions: Object.fromEntries(completions),
    ledger: Object.fromEntries(ledger),
    hints: Object.fromEntries(hints),
    failedChecks: Object.fromEntries(failedChecks),
    attempts: Object.fromEntries(attempts),
    activeTask: b.activeTask ?? a.activeTask,
    drafts: Object.fromEntries(drafts),
    finalDungeon: {
      attempts: [...dungeonAttempts.values()].sort((x, y) => x.at.localeCompare(y.at)),
      unlockedAt: dungeonTimes.length ? dungeonTimes.sort()[0] : undefined,
      passedAt: passedTimes.length ? passedTimes.sort()[0] : undefined,
    },
    badges: [...new Set([...(a.badges ?? []), ...(b.badges ?? [])])],
  };
}

/** Defensive load of an unknown stored v2 state. */
export function normalizeV2(raw: unknown): V2State {
  const base = defaultV2();
  if (!raw || typeof raw !== "object") return base;
  const input = raw as Partial<V2State>;
  if (input.version !== 2) return base;
  return {
    ...base,
    ...input,
    goal: input.goal === "website" || input.goal === "explore" ? input.goal : null,
    completions: input.completions ?? {},
    ledger: input.ledger ?? {},
    hints: input.hints ?? {},
    failedChecks: input.failedChecks ?? {},
    attempts: input.attempts ?? {},
    drafts: input.drafts ?? {},
    finalDungeon: { attempts: [], ...(input.finalDungeon ?? {}) },
    badges: Array.isArray(input.badges) ? input.badges : [],
  };
}
