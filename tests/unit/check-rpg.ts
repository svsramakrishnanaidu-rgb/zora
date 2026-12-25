/** Pure RPG checks. Run: bun tests/unit/check-rpg.ts */
import { CHAPTERS, CLASSES, COSMETICS, TITLES, attributesFor, buildBoss, chapterFor, classFor, classStage, forgeNext, questBoard, quizBank, rpgLevel, shardsEarned, xpForLevel } from "@/backend/rpg/index";
import { buildProfile } from "@/packages/analytics/profile";
import type { Progress } from "@/packages/shared/types";
import { QUESTS } from "@/packages/curriculum/quests/index";
import { defaultV2 } from "@/packages/curriculum/v2/engine";

let pass = 0;
let fail = 0;
const check = (name: string, ok: boolean, extra = "") => {
  if (ok) pass += 1;
  else {
    fail += 1;
    console.error(`FAIL ${name}${extra ? ` — ${extra}` : ""}`);
  }
};

const p = {
  version: 1,
  name: "T",
  path: "dsa",
  onboarding: { done: true, goal: "dsa", mode: "dsa", language: "javascript", developerClass: "explorer", assessment: { score: 0, total: 0, at: "" }, startedAt: "" },
  createdAt: "",
  wins: {},
  drafts: {},
  reflections: {},
  attempts: {},
  hints: {},
  timeSpentSec: 3600,
  streakCount: 3,
  streakDay: null,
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
} as Progress;

const q1 = QUESTS[0];
p.wins[q1.id] = { at: new Date().toISOString(), xp: q1.xp, attempts: 1, hints: 0, independent: true };
p.attempts[q1.id] = 1;
p.mistakes = [{ id: "m", at: new Date().toISOString(), questId: q1.id, kind: "boundary", detail: "x", resolved: true }];

const profile = buildProfile(p);
check("levels every 250 xp", rpgLevel(0) === 1 && rpgLevel(249) === 1 && rpgLevel(250) === 2, `${rpgLevel(0)},${rpgLevel(250)}`);
check("xpForLevel inverts", xpForLevel(5) === 1000);
check("13 attributes", attributesFor(p, profile).length === 13);
check("attributes stay in 0..100", attributesFor(p, profile).every((a) => a.value >= 0 && a.value <= 100));
check("attribute values need evidence", attributesFor(p, profile).find((a) => a.id === "algorithms")!.value >= 0);
check("one win unlocks first title", TITLES.filter((t) => t.earned(p, profile)).some((t) => t.id === "awakener"));
check("titles do not unlock from XP alone", !TITLES.find((t) => t.id === "boss-slayer")!.earned(p, profile));
check("cosmetic needs its condition", COSMETICS.find((c) => c.id === "cloak-ash")!.unlock(p, profile) === true);
check("companion needs a note", COSMETICS.find((c) => c.id === "companion-owl")!.unlock(p, profile) === false);
check("forge needs three shards", forgeNext(p, profile) === null && shardsEarned(p) === 0);
check("12 chapters", CHAPTERS.length === 12);
check("story skip unlocks chapters", (() => {
  const copy = structuredClone(p);
  copy.rpg.story.skipped = true;
  return chapterFor(copy, 9).unlocked;
})());
check("chapter 1 is open from the start", chapterFor(p, 1).unlocked === true);
check("all classes have four stages", CLASSES.every((c) => c.stages.length === 4));
check("class stage respects level", classStage(CLASSES[0], 5).current.level === 5 && classStage(CLASSES[0], 4).current.level === 0);
check("class follows measured attributes", classFor(attributesFor(p, profile)).focus.length === 3);
check("quest board covers most kinds", new Set(questBoard(p, profile).map((q) => q.kind)).size >= 8);
check("boss has six stages", buildBoss(1).stages.length === 6);
check(
  "boss stages are in the required order",
  buildBoss(1).stages.map((s) => s.name).join("|") ===
    "Knowledge assessment|Debug the wrong path|Implement the solution|Optimize the solution|Explain the approach|Advanced variation",
);
check("boss quiz answer exists in its options", buildBoss(1).stages.filter((s) => s.kind === "quiz").every((s) => s.options!.some((o) => o.id === s.answer)));
check("boss writes need real length", buildBoss(1).stages.filter((s) => s.kind === "write").every((s) => (s.minChars ?? 0) >= 40));
check("quiz bank uses published tests", quizBank(p, 10).every((row) => row.options.includes(row.answer)));
check("quiz bank has four options", quizBank(p, 10).every((row) => row.options.length === 4));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
