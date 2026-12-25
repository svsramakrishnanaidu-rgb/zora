// Prints the real curriculum coverage and writes docs/curriculum-coverage.md.
// Run with: bun scripts/curriculum-report.ts
import { writeFile } from "node:fs/promises";
import { curriculumCoverage, LEVELS, QUEST_LEVELS } from "@/packages/curriculum/index";
import { LESSONS } from "@/packages/curriculum/lessons/index";

const coverage = curriculumCoverage(LESSONS);

const lines: string[] = [];
const say = (line = "") => {
  lines.push(line);
  console.log(line);
};

say("# Curriculum coverage");
say();
say(`Generated from the data in packages/curriculum. Levels: ${coverage.levels}. Bands: ${coverage.bands}.`);
say(`Published lessons: ${coverage.lessons}. Playable quests mapped to levels: ${coverage.levelsWithQuest}.`);
say(`Levels with no published lesson and no quest: ${coverage.levelsWithoutContent}.`);
say();
say("## Bands");
say();
say("| Band | Levels | Lessons | Levels with a quest | Quests |");
say("| --- | --- | --- | --- | --- |");
for (const row of coverage.rows) {
  say(`| ${row.band.name} | ${row.band.from}-${row.band.to} | ${row.withLesson}/${row.levels} | ${row.withQuest} | ${row.quests} |`);
}
say();
say("## Content counts (real, from published lessons)");
say();
say("| Item | Count |");
say("| --- | --- |");
for (const [key, value] of Object.entries(coverage.content)) {
  say(`| ${key} | ${value} |`);
}
say();
say("## Validation");
say();
if (coverage.issues.length === 0) {
  say("No issues. Every prerequisite points at an earlier level, no cycles, no duplicate titles, no duplicate lessons.");
} else {
  for (const issue of coverage.issues) say(`- ${issue.kind}: ${issue.message}`);
}

const unmapped = Object.entries(QUEST_LEVELS).filter(([, level]) => !LEVELS[level]);
if (unmapped.length > 0) {
  say();
  say(`Quests mapped to a missing level: ${unmapped.map(([code, level]) => `${code}→${level}`).join(", ")}`);
}

say();
say("## What is not published yet");
say();
const missing = coverage.rows.flatMap((row) => row.missing);
say(
  `Levels without a lesson: ${missing.length}. They are listed in the roadmap as "Lesson not written". No empty lesson is published and no count above is a placeholder.`,
);

await writeFile(new URL("../docs/curriculum-coverage.md", import.meta.url), `${lines.join("\n")}\n`, "utf8");

if (coverage.issues.length > 0) {
  console.error(`Validation failed with ${coverage.issues.length} issue(s).`);
  process.exit(1);
}
console.log("\nReport written to docs/curriculum-coverage.md");
