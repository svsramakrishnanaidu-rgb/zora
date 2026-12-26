/**
 * Hunter rank boundary verification.
 * Run: bun tests/unit/verify-ranks.ts
 */
import fs from "node:fs";
import path from "node:path";
import { RANKS, nextRankForLevel, rankDefinitionForLevel, rankForLevel, rankTitleForLevel } from "@/packages/curriculum/v2/ranks";
import { awardCompletion, defaultV2, finalDungeonUnlocked, levelInfo, xpEarned, xpAvailable, applyCheckOutcome, taskIdFor, applyHint } from "@/packages/curriculum/v2/engine";

let passed = 0;
const failures: string[] = [];
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : " -> " + JSON.stringify(detail)}`);
}

const expected: [string, number, number, string][] = [
  ["E", 1, 9, "Beginner Hunter"],
  ["D", 10, 19, "Rising Hunter"],
  ["C", 20, 34, "Skilled Hunter"],
  ["B", 35, 49, "Elite Hunter"],
  ["A", 50, 64, "Master Hunter"],
  ["S", 65, 79, "Legendary Hunter"],
  ["SS", 80, 89, "Supreme Hunter"],
  ["SSS", 90, 99, "Mythic Hunter"],
  ["MAX", 100, 100, "Shadow Monarch"],
];

check("nine ranks", RANKS.length === 9, RANKS.length);
for (const [rank, min, max, title] of expected) {
  const def = RANKS.find((r) => r.rank === rank);
  check(`definition ${rank}`, Boolean(def) && def!.minLevel === min && def!.maxLevel === max && def!.title === title, def);
  check(`badge file ${rank}`, Boolean(def) && fs.existsSync(path.join(process.cwd(), "public", def!.badgePng.replace(/^\//, ""))) && fs.existsSync(path.join(process.cwd(), "public", def!.badgeWebp.replace(/^\//, ""))), def?.badgePng);
  for (const level of [min, max]) {
    check(`level ${level} => ${rank}`, rankForLevel(level) === rank && rankTitleForLevel(level) === title, { level, got: rankForLevel(level), title: rankTitleForLevel(level) });
  }
}

const expectedForLevel = (level: number) => expected.find(([, min, max]) => level >= min && level <= max)![0];
for (let level = 1; level <= 100; level++) {
  const want = expectedForLevel(level);
  check(`L${level}`, rankForLevel(level) === want, { level, want, got: rankForLevel(level) });
  const next = nextRankForLevel(level);
  const cur = expected.find(([rank]) => rank === want)!;
  const nextIdx = expected.findIndex(([rank]) => rank === cur[0]) + 1;
  if (nextIdx < expected.length) {
    check(`L${level} next rank`, next.next?.rank === expected[nextIdx][0] && next.levelsRemaining === Math.max(0, expected[nextIdx][1] - level), next);
  } else {
    check(`L${level} max rank`, next.next === null && next.levelsRemaining === 0, next);
  }
}
for (const [level, rank] of [[0, "E"], [101, "MAX"], [-5, "E"]] as const) {
  check(`clamp level ${level} => ${rank}`, rankForLevel(level) === rank, rankForLevel(level));
}

// Next rank boundaries and remainders.
check("level 1 needs 9 levels to D", nextRankForLevel(1).next?.rank === "D" && nextRankForLevel(1).levelsRemaining === 9);
check("level 9 needs 1 level to D", nextRankForLevel(9).levelsRemaining === 1);
check("level 10 next C, 10 levels", nextRankForLevel(10).next?.rank === "C" && nextRankForLevel(10).levelsRemaining === 10);
check("level 50 next S, 15 levels", nextRankForLevel(50).next?.rank === "S" && nextRankForLevel(50).levelsRemaining === 15);
check("level 99 next MAX, 1 level", nextRankForLevel(99).next?.rank === "MAX" && nextRankForLevel(99).levelsRemaining === 1);
check("rank definitions strictly contiguous", RANKS.every((r, i) => i === 0 || r.minLevel === RANKS[i - 1].maxLevel + 1));

// Duplicate completion cannot duplicate XP or progression.
{
  let state = defaultV2();
  for (let i = 1; i <= 15; i++) state = awardCompletion(state, taskIdFor("C", i), "2026-01-01T00:00:00.000Z").state;
  const before = levelInfo(state);
  check("15 wins => level 1 Rank E", before.level === 1 && before.rank === "E" && xpEarned(state) === 150, before);
  const dup = awardCompletion(state, "C-001", "2026-01-01T00:01:00.000Z");
  check("duplicate completion awards 0", dup.awarded === 0 && dup.firstWin === false && xpEarned(dup.state) === xpEarned(state), dup);
  const pass = applyCheckOutcome(state, "C-001", "passed", "2026-01-01T00:02:00.000Z");
  check("repeat pass awards 0 and does not advance", (pass.award?.awarded ?? 0) === 0 && !pass.advanced, pass);
  // Spendable XP changes never lower earned level or rank.
  let spent = state;
  for (let i = 0; i < 4; i++) spent = applyHint(spent, "C-016").state;
  check("hint spending lowers balance only", xpEarned(spent) === 150 && xpAvailable(spent) === 148, { earned: xpEarned(spent), available: xpAvailable(spent) });
  check("spending never lowers earned level/rank", levelInfo(spent).level === before.level && levelInfo(spent).rank === before.rank, levelInfo(spent));
}

// Level 100 / final dungeon eligibility requirements stay intact.
{
  let s = defaultV2();
  for (const track of ["C", "CPP", "JAVA", "PY", "JS", "TS", "HTML", "CSS", "SQL", "PHP", "CS", "RB", "GO", "RS", "KT"]) {
    for (let i = 1; i <= 100; i++) s = awardCompletion(s, taskIdFor(track, i), "2026-01-01T00:00:00.000Z").state;
  }
  const info = levelInfo(s);
  check("1500 learn tasks => level 100, MAX rank", info.level === 100 && info.rank === "MAX" && rankTitleForLevel(info.level) === "Shadow Monarch", info);
  check("final dungeon still requires 500 labs", info.remainingForDungeon === 500 && !finalDungeonUnlocked(s), info);
  check("MAX is final rank", nextRankForLevel(100).next === null);
}

console.log(`verify-ranks: ${passed} checks passed, ${failures.length} failed`);
for (const f of failures) console.error("FAIL " + f);
if (failures.length) process.exit(1);
console.log("OK verify-ranks");
