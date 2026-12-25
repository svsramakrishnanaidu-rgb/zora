/**
 * Imports the reviewed lesson supplement (HTML reader export or JSON) into the
 * ZORA curriculum.
 *
 * Usage: bun scripts/import-supplement.ts <path-to-Zora-Lesson-Reader.html>
 *
 * The public lesson text and practice inputs go to packages/curriculum/supplement-data.ts.
 * Grading keys, reference code and rationales go to packages/curriculum/supplement-keys.ts,
 * which is imported only by the server-side answer check route.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { LEVELS } from "@/packages/curriculum/levels";

type RawLesson = {
  levelId: number;
  title: string;
  module: string;
  prerequisiteIds: number[];
  lessonId: string;
  concept: string;
  workedExample: string;
  challenge: {
    type: string;
    instructions: string;
    hint: string;
    starterCode?: string;
    examples?: { args: unknown[]; expected: unknown }[];
  };
  quiz: { question: string; options: { id: string; text: string }[] };
  furtherReading: string[];
  walkthrough?: {
    heading: string;
    explanation: string;
    javascript: string;
    examples: { args: unknown[]; expected: unknown }[];
  };
};

type RawKey = {
  answerId: string;
  rationale: string;
  practiceGuide?: string;
  referenceCode?: string;
  complexity?: string;
  additionalTests?: { args: unknown[]; expected: unknown }[];
};

const source = process.argv[2];
if (!source) {
  console.error("Usage: bun scripts/import-supplement.ts <Zora-Lesson-Reader.html>");
  process.exit(1);
}

const text = readFileSync(resolve(source), "utf8");
let pack: { lessons: RawLesson[]; instructorOnly: Record<string, RawKey> } | null = null;
const match = text.match(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/);
if (match) {
  pack = JSON.parse(match[1]);
} else {
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed.lessons)) pack = { lessons: parsed.lessons, instructorOnly: parsed.instructorOnly ?? {} };
  } catch {
    pack = null;
  }
}
if (!pack) {
  console.error("Could not find the lesson data in the input file.");
  process.exit(1);
}

const errors: string[] = [];
const levelsSeen = new Set<number>();
const idsSeen = new Set<string>();

const publicLessons = pack.lessons.map((lesson) => {
  const level = LEVELS[lesson.levelId];
  if (!level) errors.push(`L${lesson.levelId}: level does not exist in the curriculum.`);
  if (levelsSeen.has(lesson.levelId)) errors.push(`L${lesson.levelId}: duplicate level.`);
  levelsSeen.add(lesson.levelId);
  if (idsSeen.has(lesson.lessonId)) errors.push(`${lesson.lessonId}: duplicate lessonId.`);
  idsSeen.add(lesson.lessonId);
  if (level && level.title !== lesson.title) errors.push(`L${lesson.levelId}: title "${lesson.title}" does not match "${level.title}".`);
  for (const prereq of lesson.prerequisiteIds) {
    if (prereq >= lesson.levelId) errors.push(`L${lesson.levelId}: prerequisite ${prereq} is not earlier.`);
    if (!LEVELS[prereq]) errors.push(`L${lesson.levelId}: prerequisite ${prereq} does not exist.`);
  }
  if (!lesson.concept?.trim() || !lesson.workedExample?.trim()) errors.push(`L${lesson.levelId}: missing concept or worked example.`);
  if (!lesson.challenge?.instructions?.trim() || !lesson.challenge?.hint?.trim()) errors.push(`L${lesson.levelId}: incomplete challenge.`);
  const key = pack!.instructorOnly[lesson.lessonId];
  if (!key) errors.push(`L${lesson.levelId}: missing instructor key.`);
  const optionIds = lesson.quiz.options.map((option) => option.id);
  if (new Set(optionIds).size !== optionIds.length) errors.push(`L${lesson.levelId}: duplicate quiz option ids.`);
  const optionTexts = lesson.quiz.options.map((option) => option.text.trim().toLowerCase());
  if (new Set(optionTexts).size !== optionTexts.length) errors.push(`L${lesson.levelId}: duplicate quiz options.`);
  if (key && !optionIds.includes(key.answerId)) errors.push(`L${lesson.levelId}: answerId is not one of the options.`);
  if (lesson.quiz.options.some((option) => !option.text?.trim() || option.text.includes("undefined"))) {
    errors.push(`L${lesson.levelId}: quiz has an empty or undefined option.`);
  }
  const examples = lesson.challenge.examples ?? [];
  const tests = key?.additionalTests?.length ? [...examples, ...key.additionalTests] : examples;
  if (tests.some((test) => test.expected === undefined)) errors.push(`L${lesson.levelId}: a test expected value is undefined.`);
  return {
    level: lesson.levelId,
    lessonId: lesson.lessonId,
    title: lesson.title,
    module: lesson.module,
    prereqs: lesson.prerequisiteIds,
    concept: lesson.concept,
    workedExample: lesson.workedExample,
    challenge: {
      type: lesson.challenge.type,
      instructions: lesson.challenge.instructions,
      hint: lesson.challenge.hint,
      starterCode: lesson.challenge.starterCode ?? null,
      tests,
    },
    quiz: lesson.quiz,
    furtherReading: lesson.furtherReading ?? [],
    walkthrough: lesson.walkthrough
      ? {
          heading: lesson.walkthrough.heading,
          explanation: lesson.walkthrough.explanation,
          javascript: lesson.walkthrough.javascript,
          examples: lesson.walkthrough.examples,
        }
      : null,
  };
});

if (errors.length > 0) {
  console.error(`Validation failed with ${errors.length} issue(s):`);
  for (const error of errors) console.error(" - " + error);
  process.exit(1);
}

const keys: Record<string, { answerId: string; rationale: string; practiceGuide: string; referenceCode: string | null; complexity: string | null }> = {};
for (const lesson of pack.lessons) {
  const key = pack.instructorOnly[lesson.lessonId];
  keys[lesson.lessonId] = {
    answerId: key.answerId,
    rationale: key.rationale ?? "",
    practiceGuide: key.practiceGuide ?? "",
    referenceCode: key.referenceCode ?? null,
    complexity: key.complexity ?? null,
  };
}

const header = `// AUTO-GENERATED by scripts/import-supplement.ts from the reviewed lesson supplement.\n// Do not edit by hand. Re-run the script to refresh. Public content only: no answer keys.\n`;

const dataFile = `${header}export type SupplementExample = { args: unknown[]; expected: unknown };

export type SupplementLesson = {
  level: number;
  lessonId: string;
  title: string;
  module: string;
  prereqs: number[];
  concept: string;
  workedExample: string;
  challenge: {
    type: "javascript" | "guided_practice" | "project";
    instructions: string;
    hint: string;
    starterCode: string | null;
    tests: SupplementExample[];
  };
  quiz: { question: string; options: { id: string; text: string }[] };
  furtherReading: string[];
  walkthrough: { heading: string; explanation: string; javascript: string; examples: SupplementExample[] } | null;
};

export const SUPPLEMENT_LESSONS: SupplementLesson[] = ${JSON.stringify(publicLessons, null, 2)};

export const SUPPLEMENT_BY_LEVEL = new Map(SUPPLEMENT_LESSONS.map((lesson) => [lesson.level, lesson]));

export function supplementForLevel(level: number): SupplementLesson | undefined {
  return SUPPLEMENT_BY_LEVEL.get(level);
}
`;

const keysFile = `${header}// Server-only grading keys. Import this file only from server routes.\nexport type SupplementKey = {
  answerId: string;
  rationale: string;
  practiceGuide: string;
  referenceCode: string | null;
  complexity: string | null;
};

export const SUPPLEMENT_KEYS: Record<string, SupplementKey> = ${JSON.stringify(keys, null, 2)};
`;

writeFileSync(resolve("packages/curriculum/supplement-data.ts"), dataFile);
writeFileSync(resolve("packages/curriculum/supplement-keys.ts"), keysFile);
console.log(`Imported ${publicLessons.length} lessons.`);
console.log(`Covered levels: ${[...levelsSeen].sort((a, b) => a - b).join(", ")}`);
