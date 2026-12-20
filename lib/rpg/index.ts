import { QUESTS, worldQuests } from "../quests";
import { WORLDS, rankFor } from "../worlds";
import { buildProfile, type LearnerProfile } from "../intelligence/profile";
import type { Mistake, Progress, Quest, RpgState, AvatarConfig } from "../types";

/* ------------------------------------------------------------------ */
/* Attributes                                                          */
/* ------------------------------------------------------------------ */

export const ATTRIBUTES = [
  { id: "logic", label: "Logical thinking" },
  { id: "problem", label: "Problem solving" },
  { id: "debug", label: "Debugging" },
  { id: "optimize", label: "Optimization" },
  { id: "algorithms", label: "Algorithms" },
  { id: "structures", label: "Data structures" },
  { id: "frontend", label: "Frontend" },
  { id: "backend", label: "Backend" },
  { id: "databases", label: "Databases" },
  { id: "design", label: "System design" },
  { id: "ai", label: "AI engineering" },
  { id: "creativity", label: "Creativity" },
  { id: "consistency", label: "Consistency" },
] as const;

export type AttributeId = (typeof ATTRIBUTES)[number]["id"];
export type AttributeScore = { id: AttributeId; label: string; value: number; evidence: string };

function clamp(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function worldMastery(profile: LearnerProfile, path: "dsa" | "fullstack", worlds: number[]): number {
  const rows = profile.topics.filter((topic) => topic.path === path && worlds.includes(topic.world));
  if (rows.length === 0) return 0;
  return Math.round(rows.reduce((sum, row) => sum + row.mastery, 0) / rows.length);
}

/**
 * Attributes come from stored evidence only. No attribute is raised by
 * watching a story scene or opening the character screen.
 */
export function attributesFor(progress: Progress, profile: LearnerProfile): AttributeScore[] {
  const mistakes = progress.mistakes ?? [];
  const resolved = mistakes.filter((item) => item.resolved).length;
  const debugEvidence = mistakes.length > 0 ? resolved / mistakes.length : 0;
  const reflections = Object.keys(progress.reflections ?? {}).filter((id) => (progress.reflections[id] ?? "").trim().length > 40).length;
  const aiUsed = progress.notes.length + Object.keys(progress.reviews).length > 0 ? 1 : 0;

  const values: Record<AttributeId, { value: number; evidence: string }> = {
    logic: { value: profile.accuracy * 100, evidence: `${Math.round(profile.accuracy * 100)}% of checks passed` },
    problem: { value: profile.independence * 100, evidence: `${profile.hintDependency} hints per win` },
    debug: { value: debugEvidence * 100, evidence: `${resolved} of ${mistakes.length} recorded mistakes fixed` },
    optimize: { value: profile.codingEfficiency * 100, evidence: `${Math.round(profile.codingEfficiency * 100)}% wins per check` },
    algorithms: { value: worldMastery(profile, "dsa", [1, 2, 3, 6]), evidence: "Mastery in the DSA logic and strategy worlds" },
    structures: { value: worldMastery(profile, "dsa", [4, 5]), evidence: "Mastery in the structure and graph worlds" },
    frontend: { value: worldMastery(profile, "fullstack", [1, 2, 3, 4]), evidence: "Mastery in the interface worlds" },
    backend: { value: worldMastery(profile, "fullstack", [5]), evidence: "Mastery in the API world" },
    databases: { value: worldMastery(profile, "fullstack", [6]), evidence: "Mastery in the data world" },
    design: { value: (worldMastery(profile, "fullstack", [5, 6]) + worldMastery(profile, "dsa", [6])) / 2, evidence: "Combined API, data and strategy mastery" },
    ai: { value: aiUsed ? clamp(20 + Object.keys(progress.reviews).length * 6 + progress.notes.length * 3) : 0, evidence: "Teaching, notes and revision practice" },
    creativity: { value: reflections * 8 + progress.notes.length * 4, evidence: `${reflections} written reflections, ${progress.notes.length} notes` },
    consistency: { value: performanceConsistency(progress), evidence: `${profile.activeDays} active day(s), ${progress.streakCount} day streak` },
  };

  return ATTRIBUTES.map((item) => ({ id: item.id, label: item.label, value: clamp(values[item.id].value), evidence: values[item.id].evidence }));
}

export function performanceConsistency(progress: Progress): number {
  const days = new Set<string>();
  for (const win of Object.values(progress.wins)) if (win.at) days.add(win.at.slice(0, 10));
  for (const session of progress.focus ?? []) days.add(session.at.slice(0, 10));
  for (const review of Object.values(progress.reviews)) for (const item of review.history) days.add(item.at.slice(0, 10));
  return clamp(days.size * 12 + progress.streakCount * 6);
}

/* ------------------------------------------------------------------ */
/* Classes and evolution                                               */
/* ------------------------------------------------------------------ */

export type ClassStage = { level: number; name: string; creed: string };
export type HeroClass = { id: string; name: string; focus: AttributeId[]; colour: string; stages: ClassStage[] };

export const CLASSES: HeroClass[] = [
  {
    id: "warden",
    name: "Warden of Logic",
    focus: ["logic", "algorithms", "problem"],
    colour: "#22d3ee",
    stages: [
      { level: 0, name: "Logic Warden", creed: "Order before speed." },
      { level: 5, name: "Sigil Warden", creed: "Every rule leaves a trace." },
      { level: 12, name: "Runeblade Warden", creed: "Break the problem, not the rule." },
      { level: 20, name: "Archwarden", creed: "Keep the path clear for those behind you." },
    ],
  },
  {
    id: "artificer",
    name: "Artificer of Interfaces",
    focus: ["frontend", "creativity", "design"],
    colour: "#f472b6",
    stages: [
      { level: 0, name: "Interface Artificer", creed: "Make it usable first." },
      { level: 5, name: "Loom Artificer", creed: "The eye follows the clearer path." },
      { level: 12, name: "Weaver Artificer", creed: "Structure is the design." },
      { level: 20, name: "Grand Artificer", creed: "Every reader deserves a door." },
    ],
  },
  {
    id: "keeper",
    name: "Keeper of Data",
    focus: ["structures", "databases", "backend"],
    colour: "#a3e635",
    stages: [
      { level: 0, name: "Data Keeper", creed: "Know what you store." },
      { level: 5, name: "Vault Keeper", creed: "Shape the data, not the code." },
      { level: 12, name: "Archive Keeper", creed: "A model outlives its syntax." },
      { level: 20, name: "Grand Keeper", creed: "Guard the truth, not the format." },
    ],
  },
  {
    id: "artisan",
    name: "Artisan of Systems",
    focus: ["backend", "design", "ai"],
    colour: "#fbbf24",
    stages: [
      { level: 0, name: "System Artisan", creed: "Find the seam." },
      { level: 5, name: "Engine Artisan", creed: "Small parts, clear contracts." },
      { level: 12, name: "Forge Artisan", creed: "Design the failure path too." },
      { level: 20, name: "Grand Artisan", creed: "Systems serve people, not the other way." },
    ],
  },
];

export function classFor(attributeScores: AttributeScore[]): HeroClass {
  const score = (classDef: HeroClass) =>
    classDef.focus.reduce((sum, id) => sum + (attributeScores.find((item) => item.id === id)?.value ?? 0), 0);
  return [...CLASSES].sort((a, b) => score(b) - score(a))[0];
}

export function classStage(hero: HeroClass, level: number): { current: ClassStage; next: ClassStage | null } {
  const ordered = [...hero.stages].sort((a, b) => a.level - b.level);
  let current = ordered[0];
  for (const stage of ordered) if (level >= stage.level) current = stage;
  const next = ordered.find((stage) => stage.level > level) ?? null;
  return { current, next };
}

export const AWAKENINGS = [
  { id: "spark", name: "First Spark", level: 1, power: "See a failing case as a clue, not a verdict." },
  { id: "loop", name: "Loop Sight", level: 3, power: "Trace a loop by hand without running it." },
  { id: "edge", name: "Edge Sense", level: 6, power: "Find the empty and largest cases before the checker." },
  { id: "structure", name: "Structure Call", level: 10, power: "Name the cost of a structure before you use it." },
  { id: "echo", name: "Echo Mind", level: 15, power: "Explain a solution without reading it." },
  { id: "core", name: "Core Clarity", level: 22, power: "Design the failure path first." },
] as const;

export function rpgLevel(xp: number): number {
  return Math.max(1, 1 + Math.floor(Math.max(0, xp) / 250));
}

export function xpForLevel(level: number): number {
  return Math.max(0, level - 1) * 250;
}

/* ------------------------------------------------------------------ */
/* Titles                                                              */
/* ------------------------------------------------------------------ */

export type Title = { id: string; name: string; requirement: string; earned: (progress: Progress, profile: LearnerProfile) => boolean };

export const TITLES: Title[] = [
  { id: "awakener", name: "The Awakener", requirement: "Win your first quest", earned: (p) => Object.keys(p.wins).length >= 1 },
  { id: "no-hint", name: "Unaided", requirement: "Win 5 quests without hints", earned: (p) => Object.values(p.wins).filter((win) => win.hints === 0).length >= 5 },
  { id: "edge-walker", name: "Edge Walker", requirement: "Clear 5 boundary mistakes", earned: (p) => p.mistakes.filter((m) => m.kind === "boundary" && m.resolved).length >= 5 },
  { id: "recaller", name: "The Recaller", requirement: "Pass 10 spaced reviews", earned: (p) => Object.values(p.reviews).flatMap((r) => r.history).filter((h) => h.ok).length >= 10 },
  { id: "builder", name: "Interface Builder", requirement: "Win 10 full stack quests", earned: (p) => QUESTS.filter((q) => q.path === "fullstack" && p.wins[q.id]).length >= 10 },
  { id: "strategist", name: "Citadel Strategist", requirement: "Win 5 strategy world quests", earned: (p) => QUESTS.filter((q) => q.path === "dsa" && q.world === 6 && p.wins[q.id]).length >= 5 },
  { id: "teacher", name: "The Explainer", requirement: "Write 3 reflections", earned: (p) => Object.values(p.reflections).filter((text) => text.trim().length > 40).length >= 3 },
  { id: "steady", name: "The Steady", requirement: "Reach a 7 day streak", earned: (p) => p.streakCount >= 7 },
  { id: "boss-slayer", name: "Boss Slayer", requirement: "Clear a boss battle", earned: (p) => Object.values(p.rpg.boss).some((stage) => stage >= 6) },
  { id: "archivist", name: "Archivist", requirement: "Read 6 chapters", earned: (p) => p.rpg.story.seen.length >= 6 },
];

/* ------------------------------------------------------------------ */
/* Cosmetics and forging                                               */
/* ------------------------------------------------------------------ */

export type Cosmetic = {
  id: string;
  name: string;
  slot: "cloak" | "emblem" | "aura" | "companion" | "blade";
  description: string;
  requirement: string;
  unlock: (progress: Progress, profile: LearnerProfile) => boolean;
  colour: string;
};

export const COSMETICS: Cosmetic[] = [
  { id: "cloak-ash", name: "Ash Cloak", slot: "cloak", description: "Woven from the first bug you fixed.", requirement: "Record one mistake", colour: "#94a3b8", unlock: (p) => p.mistakes.length >= 1 },
  { id: "cloak-tide", name: "Tide Cloak", slot: "cloak", description: "Its folds move with passing checks.", requirement: "Win 5 quests", colour: "#38bdf8", unlock: (p) => Object.keys(p.wins).length >= 5 },
  { id: "blade-starter", name: "Starter Blade", slot: "blade", description: "A plain edge. No glow yet.", requirement: "Win one quest", colour: "#cbd5e1", unlock: (p) => Object.keys(p.wins).length >= 1 },
  { id: "blade-ember", name: "Ember Edge", slot: "blade", description: "Forged from three cleared boss stages.", requirement: "Clear 3 boss stages", colour: "#fb923c", unlock: (p) => Object.values(p.rpg.boss).reduce((sum, stage) => sum + Math.min(6, stage), 0) >= 3 },
  { id: "aura-mint", name: "Mint Aura", slot: "aura", description: "A quiet ring for steady practice.", requirement: "Reach a 3 day streak", colour: "#34d399", unlock: (p) => p.streakCount >= 3 },
  { id: "aura-violet", name: "Violet Aura", slot: "aura", description: "Hums when a review is due.", requirement: "Pass 5 reviews", colour: "#a78bfa", unlock: (p) => Object.values(p.reviews).flatMap((r) => r.history).filter((h) => h.ok).length >= 5 },
  { id: "emblem-brass", name: "Brass Sigil", slot: "emblem", description: "Proof of the first kingdom.", requirement: "Read 3 chapters", colour: "#d97706", unlock: (p) => p.rpg.story.seen.length >= 3 },
  { id: "emblem-glass", name: "Glass Sigil", slot: "emblem", description: "Clear as an explained idea.", requirement: "Write 3 reflections", colour: "#67e8f9", unlock: (p) => Object.values(p.reflections).filter((t) => t.trim().length > 40).length >= 3 },
  { id: "companion-owl", name: "Archivist Owl", slot: "companion", description: "Repeats your notes back to you.", requirement: "Write one note", colour: "#c084fc", unlock: (p) => p.notes.length >= 1 },
  { id: "companion-fox", name: "Trace Fox", slot: "companion", description: "Sniffs out the failing branch.", requirement: "Fix 3 mistakes", colour: "#fdba74", unlock: (p) => p.mistakes.filter((m) => m.resolved).length >= 3 },
  { id: "companion-moth", name: "Lantern Moth", slot: "companion", description: "Lights the revision road.", requirement: "Finish a review", colour: "#facc15", unlock: (p) => Object.values(p.reviews).some((r) => r.history.length > 0) },
  { id: "cloak-void", name: "Void Cloak", slot: "cloak", description: "A chapter of the story in cloth.", requirement: "Clear chapter 6", colour: "#e879f9", unlock: (p) => p.rpg.story.seen.includes(6) },
  { id: "blade-mirror", name: "Mirror Blade", slot: "blade", description: "Reflects your own best run.", requirement: "Clear a boss battle", colour: "#e2e8f0", unlock: (p) => Object.values(p.rpg.boss).some((s) => s >= 6) },
  { id: "aura-crown", name: "Crown Aura", slot: "aura", description: "For the one who finished the archive.", requirement: "Read 10 chapters", colour: "#fde68a", unlock: (p) => p.rpg.story.seen.length >= 10 },
];

export function unlockedCosmetics(progress: Progress, profile: LearnerProfile): string[] {
  return COSMETICS.filter((item) => item.unlock(progress, profile)).map((item) => item.id);
}

export function shardsEarned(progress: Progress): number {
  return Object.values(progress.rpg.boss).reduce((sum, stage) => sum + Math.min(6, stage), 0);
}

/** Forging opens one locked cosmetic after three earned shards. Shards come from cleared boss stages. */
export function forgeNext(progress: Progress, profile: LearnerProfile): Cosmetic | null {
  if (shardsEarned(progress) < 3) return null;
  const unlocked = new Set(progress.rpg.cosmetics);
  return COSMETICS.find((item) => item.slot !== "companion" && !unlocked.has(item.id) && item.unlock(progress, profile)) ?? null;
}

/* ------------------------------------------------------------------ */
/* Story campaign                                                      */
/* ------------------------------------------------------------------ */

export type Chapter = {
  id: number;
  title: string;
  place: string;
  boss: string;
  lore: string;
  trial: string;
  art: number;
  accent: string;
};

export const CHAPTERS: Chapter[] = [
  { id: 1, title: "The Awakening", place: "Syntax Valley", boss: "The Null Wraith", trial: "D01", art: 1, accent: "#22d3ee", lore: "A signal wakes in Syntax Valley. You are the only reader left who can answer it. The Null Wraith guards the first gate and offers nothing to those who guess." },
  { id: 2, title: "The Lost Archive", place: "Array Woods", boss: "Rootbound Scribe", trial: "D07", art: 2, accent: "#34d399", lore: "Rows of records lie in rows of trees, half of them out of order. The Scribe rewrote history by index. Find the first true entry and the archive opens." },
  { id: 3, title: "The Broken Connections", place: "Search Summit", boss: "Splitpoint, the Halved Peak", trial: "D13", art: 3, accent: "#38bdf8", lore: "Every road on the Summit is cut in half and both halves claim to be whole. Splitpoint asks one question: which side still contains what you seek?" },
  { id: 4, title: "The Forest of Decisions", place: "Structure Keep", boss: "The Gnarled Choice", trial: "D19", art: 2, accent: "#a78bfa", lore: "The Forest changes shape with every choice you hesitate to make. The Gnarled Choice grows from abandoned options. Carry only the structure you need." },
  { id: 5, title: "The Infinite Labyrinth", place: "Graph Highlands", boss: "Ouroboros, the Ringed Knot", trial: "D25", art: 1, accent: "#f472b6", lore: "The Labyrinth repeats until marked. Ouroboros has eaten its own map and now believes every path leads home. Prove that your marks hold." },
  { id: 6, title: "The Mirror of Possibilities", place: "Strategy Citadel", boss: "The Infinite Variant", trial: "D31", art: 3, accent: "#fbbf24", lore: "The Mirror shows every strategy you did not choose. The Infinite Variant lives in the one you did. Justify the base case and the Mirror will close." },
  { id: 7, title: "The Interface Kingdom", place: "Markup Meadow", boss: "The Broken Banner", trial: "W01", art: 2, accent: "#fb7185", lore: "A kingdom built from pages no one can read aloud. The Broken Banner hides behind missing labels and empty alt text. Restore meaning and the gates open." },
  { id: 8, title: "The Engine Beneath", place: "Style Springs", boss: "The Cascade Beast", trial: "W07", art: 1, accent: "#22d3ee", lore: "Below the Kingdom, water falls through rules that override each other. The Cascade Beast speaks only in computed values. Measure, do not assume." },
  { id: 9, title: "The Vault of Knowledge", place: "Script Harbor", boss: "The State Keeper", trial: "W13", art: 3, accent: "#a3e635", lore: "The Vault opens only when its events agree. The State Keeper holds a single stale value and calls it truth. Make the page react and the doors answer." },
  { id: 10, title: "The Floating Citadel", place: "Data Ridge", boss: "The Unjoined Record", trial: "W19", art: 2, accent: "#60a5fa", lore: "The Citadel floats on records that never met their match. The Unjoined Record drifts between tables. Join the names and the floor becomes solid." },
  { id: 11, title: "The Intelligence Core", place: "API Outpost", boss: "The Silent 500", trial: "W25", art: 1, accent: "#c084fc", lore: "A Core that answers every question with a server error. The Silent 500 has forgotten which status belongs to which mistake. Return the right code and it must speak." },
  { id: 12, title: "The Final Restoration", place: "Launch Castle", boss: "The Last Regression", trial: "D35", art: 3, accent: "#fde68a", lore: "The Castle assembles every layer you restored. The Last Regression returns one old bug to test whether your order held. Ship with evidence, not hope." },
];

export function chapterFor(progress: Progress, id: number): { unlocked: boolean; cleared: boolean; trialDone: boolean } {
  const chapter = CHAPTERS.find((item) => item.id === id) ?? CHAPTERS[0];
  const quest = QUESTS.find((item) => item.code === chapter.trial);
  const trialDone = Boolean(quest && progress.wins[quest.id]);
  const previous = CHAPTERS.find((item) => item.id === id - 1);
  const previousQuest = previous ? QUESTS.find((item) => item.code === previous.trial) : null;
  const previousDone = !previous || Boolean(previousQuest && progress.wins[previousQuest.id]) || progress.rpg.story.skipped;
  return { unlocked: previousDone, cleared: progress.rpg.story.seen.includes(id), trialDone };
}

/* ------------------------------------------------------------------ */
/* Quest board                                                         */
/* ------------------------------------------------------------------ */

export type BoardQuest = {
  id: string;
  kind: "daily" | "weekly" | "monthly" | "main" | "side" | "hidden" | "revision" | "project" | "boss";
  title: string;
  detail: string;
  href: string;
  reward: string;
  done: boolean;
};

export function questBoard(progress: Progress, profile: LearnerProfile, now = new Date()): BoardQuest[] {
  const rows: BoardQuest[] = [];
  const day = now.toISOString().slice(0, 10);
  const weekStart = new Date(now.getTime() - now.getUTCDay() * 86_400_000).toISOString().slice(0, 10);
  const month = day.slice(0, 7);
  const winsToday = Object.values(progress.wins).filter((win) => win.at.slice(0, 10) === day).length;
  const winsWeek = Object.values(progress.wins).filter((win) => win.at.slice(0, 10) >= weekStart).length;
  const winsMonth = Object.values(progress.wins).filter((win) => win.at.slice(0, 7) === month).length;
  const next = QUESTS.find((quest) => !progress.wins[quest.id]);
  const plan = progress.plans?.[day];
  const due = Object.values(progress.reviews).filter((review) => review.dueAt.slice(0, 10) <= day);

  rows.push({
    id: "daily-win",
    kind: "daily",
    title: plan?.objective || "Win one quest today",
    detail: `${winsToday} win(s) today`,
    href: next ? `/quest/${next.id}` : "/roadmap",
    reward: "Evidence for consistency",
    done: winsToday >= 1,
  });
  rows.push({
    id: "weekly-wins",
    kind: "weekly",
    title: "Win 5 quests this week",
    detail: `${winsWeek}/5 wins since ${weekStart}`,
    href: "/quests",
    reward: "Weekly title progress",
    done: winsWeek >= 5,
  });
  rows.push({
    id: "monthly-win",
    kind: "monthly",
    title: "Win 12 quests this month",
    detail: `${winsMonth}/12 wins in ${month}`,
    href: "/quests",
    reward: "Monthly record entry",
    done: winsMonth >= 12,
  });
  if (next) {
    rows.push({
      id: `main-${next.code}`,
      kind: "main",
      title: `Main quest: ${next.code} ${next.title.en}`,
      detail: next.boss ? "World boss quest" : `World ${next.world}, position ${next.index}`,
      href: `/quest/${next.id}`,
      reward: `${next.xp} XP`,
      done: false,
    });
  }
  const side = QUESTS.filter((quest) => !progress.wins[quest.id] && quest.index > 3)[0];
  if (side) {
    rows.push({ id: `side-${side.code}`, kind: "side", title: `Side quest: ${side.code}`, detail: "An optional quest from a started world", href: `/quest/${side.id}`, reward: `${side.xp} XP`, done: false });
  }
  const signature = QUESTS.find((quest) => quest.code === "D09") ?? QUESTS[0];
  const hiddenDone = progress.hints[signature.id] === undefined && Boolean(progress.wins[signature.id]);
  rows.push({
    id: "hidden-clean",
    kind: "hidden",
    title: `Hidden: win ${signature.code} without a hint`,
    detail: hiddenDone ? "Found. No hint was used." : "No one has shown you this condition.",
    href: `/quest/${signature.id}`,
    reward: "Hidden cosmetic shard",
    done: hiddenDone,
  });
  rows.push({
    id: "revision",
    kind: "revision",
    title: "Clear the revision queue",
    detail: `${due.length} review(s) due`,
    href: "/planner",
    reward: "Retention evidence",
    done: due.length === 0,
  });
  const mistakes = progress.mistakes.filter((item) => !item.resolved).slice(0, 0);
  const project = Object.keys(progress.wins).length >= 6;
  rows.push({
    id: "project",
    kind: "project",
    title: "Project: build with the studio",
    detail: project ? "Studio is open. Ship a small working page." : "Win 6 quests to open",
    href: "/studio",
    reward: "Portfolio entry",
    done: false,
  });
  const bossChapter = CHAPTERS.find((chapter) => !progress.wins[QUESTS.find((q) => q.code === chapter.trial)?.id ?? ""]);
  rows.push({
    id: "boss",
    kind: "boss",
    title: `Boss: ${bossChapter?.boss ?? "The Last Regression"}`,
    detail: bossChapter ? `Chapter ${bossChapter.id} · ${bossChapter.title}` : "All chapters cleared",
    href: bossChapter ? `/boss?chapter=${bossChapter.id}` : "/story",
    reward: "Boss shard + cosmetic",
    done: !bossChapter,
  });
  void mistakes;
  return rows;
}

/* ------------------------------------------------------------------ */
/* Boss battles                                                       */
/* ------------------------------------------------------------------ */

export type BossStage = {
  index: number;
  name: string;
  task: string;
  kind: "quiz" | "quest" | "write";
  options?: { id: string; text: string }[];
  answer?: string;
  prompt?: string;
  minChars?: number;
};

export type BossBattle = {
  key: string;
  chapter: Chapter;
  hero: string;
  taunt: string;
  stages: BossStage[];
  trialQuest: Quest | null;
  playable: boolean;
  reason: string | null;
};

function shuffleStable<T>(items: T[], seed: string): T[] {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) hash = (hash * 31 + seed.charCodeAt(index)) % 2147483647;
  return items
    .map((item, position) => ({ item, key: (hash + position * 7919) % 1000 }))
    .sort((a, b) => a.key - b.key)
    .map((row) => row.item);
}

function optionText(value: unknown): string {
  if (value === undefined) return "undefined";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value) ?? "undefined";
  } catch {
    return String(value);
  }
}

/**
 * Builds four distinct choices around one correct answer. Returns null when
 * there is no valid correct answer, so a broken question is never shown.
 */
function optionsFor(correct: string, wrong: string[], seed: string): { options: { id: string; text: string }[]; answer: string } | null {
  const clean = correct.trim();
  if (!clean || clean === "undefined") return null;
  const fallback = ["The program prints nothing", "The checker reports a hidden failure", "The function throws an error"];
  const seen = new Set<string>([clean]);
  const rows: { text: string; correct: boolean }[] = [{ text: clean, correct: true }];
  for (const item of [...wrong, ...fallback]) {
    const text = item.trim();
    if (!text || text === "undefined" || seen.has(text)) continue;
    seen.add(text);
    rows.push({ text, correct: false });
    if (rows.length === 4) break;
  }
  if (rows.length < 2) return null;
  const ordered = shuffleStable(rows, seed);
  const options = ordered.map((item, index) => ({ id: String.fromCharCode(97 + index), text: item.text }));
  const answer = options[ordered.findIndex((item) => item.correct)]?.id;
  if (!answer) return null;
  return { options, answer };
}

type QuizFact = { prompt: string; correct: string; wrong: string[] };

function outputVariants(text: string): string[] {
  return [text.toLowerCase(), text.toUpperCase(), text.replace(/[,.!?]+/g, ""), text.replace(/\s+/g, "")].filter(
    (value) => value.length > 0 && value !== text,
  );
}

/** Real, answerable quiz facts taken from the trial quest's own checks and tests. */
function quizFacts(quest: Quest): QuizFact[] {
  if (quest.kind === "code") {
    const facts: QuizFact[] = [];
    quest.tests.slice(0, 3).forEach((test, index) => {
      const others = quest.tests
        .filter((_, other) => other !== index)
        .map((item) => optionText(item.expected).slice(0, 80));
      facts.push({
        prompt: `${quest.code} ${quest.title.en} — solve(${test.args.map(optionText).join(", ")}) must return which value?`,
        correct: optionText(test.expected).slice(0, 80),
        wrong: others,
      });
    });
    return facts;
  }
  if (quest.kind === "console") {
    const out = quest.expectedOutput;
    const variants = outputVariants(out);
    return [
      {
        prompt: `${quest.code} ${quest.title.en} — which exact console output does the trial require?`,
        correct: out,
        wrong: variants,
      },
      {
        prompt: `${quest.code} ${quest.title.en} — which change still produces the required output?`,
        correct: out,
        wrong: [out.replace(/\s+/g, ""), out.toLowerCase(), out.replace(/[,.!?]+/g, ""), out.slice(0, -1)].filter((value) => value && value !== out),
      },
      {
        prompt: `${quest.code} ${quest.title.en} — the checker trims extra outer spaces and compares the text exactly. Which output passes?`,
        correct: out,
        wrong: [...variants, out.replace(",", ";")].filter((value) => value && value !== out),
      },
    ];
  }
  if (quest.kind === "markup") {
    const facts: QuizFact[] = [
      {
        prompt: `${quest.code} ${quest.title.en} — which task does the trial ask for?`,
        correct: quest.goal.en,
        wrong: ["Add a button that opens a menu", "Create a list with three items", "Change the page background colour"],
      },
    ];
    for (const check of quest.checks.slice(0, 2)) {
      facts.push({
        prompt: `${quest.code} ${quest.title.en} — which requirement does the trial's HTML checker expect?`,
        correct: check.absent ? `${check.selector} is absent` : `${check.selector}${check.text ? ` contains "${check.text}"` : check.count !== undefined ? ` appears ${check.count} time(s)` : " is present"}`,
        wrong: quest.checks
          .filter((item) => item !== check)
          .map((item) => `${item.selector}${item.text ? ` contains "${item.text}"` : item.absent ? " is absent" : " is present"}`),
      });
      if (check.text) {
        const tag = check.selector.replace(/[^a-z0-9]/gi, "") || "h1";
        const good = `<${tag}>${check.text}</${tag}>`;
        facts.push({
          prompt: `${quest.code} ${quest.title.en} — which HTML snippet passes the checker?`,
          correct: good,
          wrong: [`<${tag}>${check.text.toLowerCase()}</${tag}>`, `<div>${check.text}</div>`, `${check.text}`].filter((value) => value !== good),
        });
      }
    }
    return facts.slice(0, 3);
  }
  const facts: QuizFact[] = [
    {
      prompt: `${quest.code} ${quest.title.en} — which task does the trial ask for?`,
      correct: quest.goal.en,
      wrong: ["Round every corner on the page", "Make the page background black", "Hide every heading on the page"],
    },
  ];
  for (const check of quest.checks.slice(0, 2)) {
    facts.push({
      prompt: `${quest.code} ${quest.title.en} — which style rule does the trial's checker accept?`,
      correct: `${check.selector} ${check.prop} = ${check.accept.join(" or ")}`,
      wrong: quest.checks
        .filter((item) => item !== check)
        .map((item) => `${item.selector} ${item.prop} = ${item.accept.join(" or ")}`),
    });
    const good = `${check.selector} { ${check.prop}: ${check.accept[0]}; }`;
    facts.push({
      prompt: `${quest.code} ${quest.title.en} — which CSS rule passes the checker?`,
      correct: good,
      wrong: [`${check.selector} { ${check.prop}: pink; }`, `body { ${check.prop}: ${check.accept[0]}; }`, `${check.selector} { ${check.prop}: inherit; }`].filter(
        (value) => value !== good,
      ),
    });
  }
  return facts.slice(0, 3);
}

/** Builds a six stage battle from the chapter trial quest's real checks. */
export function buildBoss(chapterId: number): BossBattle {
  const chapter = CHAPTERS.find((item) => item.id === chapterId) ?? CHAPTERS[0];
  const quest = QUESTS.find((item) => item.code === chapter.trial) ?? null;
  const facts = quest ? quizFacts(quest) : [];
  const titles = ["Knowledge assessment", "Debug the wrong path", "Advanced variation"];
  const tasks = [
    "Which result does the trial require for the shown input?",
    "A wrong value blocks the gate. Which answer matches the trial?",
    "The boss changes the case. Which answer is correct for this check?",
  ];
  const stagesFor = [1, 2, 6].map((index, slot) => {
    const fact = facts[slot];
    const built = fact ? optionsFor(fact.correct, fact.wrong, `s${index}-${chapter.id}`) : null;
    if (!fact || !built) return null;
    const stage: BossStage = {
      index,
      name: titles[slot],
      task: tasks[slot],
      kind: "quiz",
      prompt: fact.prompt,
      ...built,
    };
    return stage;
  });

  const stage1 = stagesFor[0];
  const stage2 = stagesFor[1];
  const stage6 = stagesFor[2];

  const stage3: BossStage = {
    index: 3,
    name: "Implement the solution",
    task: quest ? `Win the real trial: ${quest.code} ${quest.title.en}` : "No trial is published yet.",
    kind: "quest",
  };

  const stage4: BossStage = {
    index: 4,
    name: "Optimize the solution",
    task: "Name the part of your solution that repeats the most work, and say how you would reduce it. Your answer is stored, not machine-graded.",
    kind: "write",
    minChars: 40,
    prompt: "Example shape: the loop over the list repeats the scan, so I would store the values I already saw.",
  };

  const stage5: BossStage = {
    index: 5,
    name: "Explain the approach",
    task: "Explain the approach to a beginner in three sentences. No code.",
    kind: "write",
    minChars: 60,
    prompt: "Your explanation is saved. Professor Zora can review it in Teach Professor Zora.",
  };

  const stages: BossStage[] = [stage1, stage2, stage3, stage4, stage5, stage6].filter((stage): stage is BossStage => Boolean(stage));
  const playable = Boolean(quest) && Boolean(stage1 && stage2 && stage6);
  return {
    key: `chapter-${chapterId}`,
    chapter,
    hero: quest?.boss ? `${WORLDS.find((world) => world.path === quest.path && world.id === quest.world)?.boss ?? chapter.boss}` : chapter.boss,
    taunt: `"${chapter.lore.split(".")[0]}."`,
    stages,
    trialQuest: quest,
    playable,
    reason: playable ? null : "This boss battle is not open yet. Its trial questions are still being reviewed.",
  };
}

/** Deterministic quiz bank for the arena, built from real quest tests. */
export function quizBank(progress: Progress, limit = 60): { id: string; quest: string; prompt: string; answer: string; options: string[] }[] {
  const won = new Set(Object.keys(progress.wins));
  const pool = QUESTS.filter((quest) => quest.kind === "code" && quest.tests.length > 0 && (won.size === 0 || won.has(quest.id))).slice(0, limit);
  const rows: { id: string; quest: string; prompt: string; answer: string; options: string[] }[] = [];
  for (const quest of pool) {
    if (quest.kind !== "code") continue;
    for (const test of quest.tests.filter((item) => !item.hidden).slice(0, 2)) {
      const answer = typeof test.expected === "string" ? test.expected : JSON.stringify(test.expected);
      const input = JSON.stringify(test.args);
      const distractors = quest.tests
        .map((item) => (typeof item.expected === "string" ? item.expected : JSON.stringify(item.expected)))
        .filter((value) => value !== answer)
        .slice(0, 3);
      if (distractors.length < 3) continue;
      rows.push({
        id: `${quest.code}-${rows.length}`,
        quest: quest.code,
        prompt: `${quest.code} ${quest.title.en} — ${quest.goal.en} Given that task, what does f(${input.slice(1, -1)}) return?`,
        answer,
        options: [answer, ...distractors],
      });
    }
  }
  return rows;
}
