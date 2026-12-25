import { BANDS, LEVELS, QUEST_LEVELS, TOTAL_LEVELS, levelById } from "@/packages/curriculum/levels";
import { SUPPLEMENT_LESSONS } from "@/packages/curriculum/supplement-data";
import { QUESTS } from "@/packages/curriculum/quests/index";
import type { Band, CurriculumPath, Lesson, Level } from "@/packages/curriculum/types";

export { BANDS, LEVELS, QUEST_LEVELS, TOTAL_LEVELS, levelById };
export type { Band, CurriculumPath, Lesson, Level };

export type LearningMode = "dsa" | "fullstack" | "ultimate";

export const MODE_BANDS: Record<LearningMode, CurriculumPath[]> = {
  dsa: ["foundation", "dsa"],
  fullstack: ["foundation", "fullstack"],
  ultimate: ["foundation", "dsa", "fullstack", "cloud", "ai", "engineering", "master"],
};

/** Levels a learner sees for the chosen mode. */
export function levelsForMode(mode: LearningMode): Level[] {
  const paths = MODE_BANDS[mode];
  return LEVELS.filter((level) => paths.includes(level.path)).sort((a, b) => a.level - b.level);
}

export function bandById(id: string): Band | undefined {
  return BANDS.find((band) => band.id === id);
}

export function bandsForMode(mode: LearningMode): Band[] {
  const paths = MODE_BANDS[mode];
  return BANDS.filter((band) => paths.includes(band.path));
}

/** Quests that teach a level, in quest order. */
export function questCodesForLevel(level: number): string[] {
  return Object.entries(QUEST_LEVELS)
    .filter(([, value]) => value === level)
    .map(([code]) => code)
    .sort();
}

export function levelsWithQuests(): number[] {
  return [...new Set(Object.values(QUEST_LEVELS))].sort((a, b) => a - b);
}

/** Adds lessons without creating duplicates: one lesson per level, last file wins. */
export function mergeLessons(...groups: Lesson[][]): Lesson[] {
  const byLevel = new Map<number, Lesson>();
  const seenSlugs = new Set<string>();
  for (const group of groups) {
    for (const lesson of group) {
      if (seenSlugs.has(lesson.slug)) {
        byLevel.set(lesson.level, lesson);
        continue;
      }
      byLevel.set(lesson.level, lesson);
      seenSlugs.add(lesson.slug);
    }
  }
  return [...byLevel.values()].sort((a, b) => a.level - b.level);
}

export type CurriculumIssue = {
  kind: "prereq" | "cycle" | "duplicate" | "orphan" | "lesson";
  message: string;
  level?: number;
};

/** Checks prerequisites, cycles and duplicate titles. Safe to run at import time. */
export function validateCurriculum(lessons: Lesson[] = []): CurriculumIssue[] {
  const issues: CurriculumIssue[] = [];
  const titles = new Map<string, number>();

  for (const level of LEVELS) {
    const key = level.title.trim().toLowerCase();
    if (titles.has(key)) {
      issues.push({ kind: "duplicate", level: level.level, message: `Level ${level.level} repeats the title of level ${titles.get(key)}.` });
    } else {
      titles.set(key, level.level);
    }
    for (const prereq of level.prereqs) {
      if (!levelById(prereq)) {
        issues.push({ kind: "prereq", level: level.level, message: `Level ${level.level} needs missing level ${prereq}.` });
      }
      if (prereq >= level.level) {
        issues.push({ kind: "prereq", level: level.level, message: `Level ${level.level} needs level ${prereq}, which is not earlier.` });
      }
    }
    if (level.level > 0 && level.prereqs.length === 0) {
      issues.push({ kind: "orphan", level: level.level, message: `Level ${level.level} has no prerequisite.` });
    }
  }

  // No cycles: every prereq points earlier, but check anyway with depth-first search.
  const state = new Map<number, "open" | "done">();
  const visit = (level: number, trail: number[]): void => {
    if (state.get(level) === "done") return;
    if (state.get(level) === "open") {
      issues.push({ kind: "cycle", level, message: `Prerequisite loop: ${[...trail, level].join(" → ")}` });
      return;
    }
    state.set(level, "open");
    for (const prereq of levelById(level)?.prereqs ?? []) visit(prereq, [...trail, level]);
    state.set(level, "done");
  };
  for (const level of LEVELS) visit(level.level, []);

  const lessonLevels = new Set<number>();
  for (const lesson of lessons) {
    const target = levelById(lesson.level);
    if (!target) {
      issues.push({ kind: "lesson", level: lesson.level, message: `Lesson ${lesson.slug} points at a level that does not exist.` });
      continue;
    }
    if (lessonLevels.has(lesson.level)) {
      issues.push({ kind: "duplicate", level: lesson.level, message: `Two lessons claim level ${lesson.level}.` });
    }
    lessonLevels.add(lesson.level);
    if (lesson.next !== null && !levelById(lesson.next)) {
      issues.push({ kind: "lesson", level: lesson.level, message: `Lesson ${lesson.slug} points at missing next level ${lesson.next}.` });
    }
    if (lesson.path !== target.path) {
      issues.push({ kind: "lesson", level: lesson.level, message: `Lesson ${lesson.slug} path does not match its level.` });
    }
  }

  // Supplement lessons: same checks, plus quiz and challenge sanity.
  for (const lesson of SUPPLEMENT_LESSONS) {
    const target = levelById(lesson.level);
    if (!target) {
      issues.push({ kind: "lesson", level: lesson.level, message: `Supplement lesson ${lesson.lessonId} points at a missing level.` });
      continue;
    }
    if (lessonLevels.has(lesson.level)) {
      issues.push({ kind: "duplicate", level: lesson.level, message: `Two lessons claim level ${lesson.level}.` });
    }
    lessonLevels.add(lesson.level);
    if (target.title !== lesson.title) {
      issues.push({ kind: "lesson", level: lesson.level, message: `Supplement lesson ${lesson.lessonId} title does not match its level.` });
    }
    if (!lesson.concept.trim() || !lesson.workedExample.trim() || !lesson.challenge.instructions.trim()) {
      issues.push({ kind: "lesson", level: lesson.level, message: `Supplement lesson ${lesson.lessonId} has empty content.` });
    }
    const optionText = lesson.quiz.options.map((option) => option.text.trim().toLowerCase());
    if (optionText.length < 2 || new Set(optionText).size !== optionText.length) {
      issues.push({ kind: "lesson", level: lesson.level, message: `Supplement lesson ${lesson.lessonId} has duplicate or missing quiz options.` });
    }
    if (lesson.challenge.type === "javascript" && lesson.challenge.tests.length === 0) {
      issues.push({ kind: "lesson", level: lesson.level, message: `Supplement lesson ${lesson.lessonId} has no challenge tests.` });
    }
  }

  return issues;
}

export type CoverageRow = {
  band: Band;
  levels: number;
  withLesson: number;
  withQuest: number;
  quests: number;
  published: number;
  missing: number[];
};

export type Coverage = {
  levels: number;
  bands: number;
  lessons: number;
  quests: number;
  levelsWithQuest: number;
  levelsWithoutContent: number;
  rows: CoverageRow[];
  issues: CurriculumIssue[];
  content: {
    mcq: number;
    outputPrediction: number;
    challenges: number;
    debugging: number;
    interview: number;
    miniProjects: number;
    visualizations: number;
    implementations: number;
    bossChallenges: number;
    timedAssessments: number;
  };
};

/** Real counts from the data. Never estimates. */
export function curriculumCoverage(lessons: Lesson[]): Coverage {
  const questLevels = new Set(Object.values(QUEST_LEVELS));
  const lessonLevels = new Set([...lessons.map((lesson) => lesson.level), ...SUPPLEMENT_LESSONS.map((lesson) => lesson.level)]);
  const rows = BANDS.map((band) => {
    const levels = LEVELS.filter((level) => level.level >= band.from && level.level <= band.to);
    const missing = levels.filter((level) => !lessonLevels.has(level.level)).map((level) => level.level);
    const quests = Object.keys(QUEST_LEVELS).filter((code) => {
      const target = QUEST_LEVELS[code];
      return target >= band.from && target <= band.to;
    });
    return {
      band,
      levels: levels.length,
      withLesson: levels.filter((level) => lessonLevels.has(level.level)).length,
      withQuest: levels.filter((level) => questLevels.has(level.level)).length,
      quests: quests.length,
      published: levels.filter((level) => lessonLevels.has(level.level)).length,
      missing,
    };
  });

  const count = (each: (lesson: Lesson) => number) => lessons.reduce((sum, lesson) => sum + each(lesson), 0);

  return {
    levels: TOTAL_LEVELS,
    bands: BANDS.length,
    lessons: lessonLevels.size,
    quests: Object.keys(QUEST_LEVELS).length,
    levelsWithQuest: questLevels.size,
    levelsWithoutContent: LEVELS.filter((level) => !lessonLevels.has(level.level) && !questLevels.has(level.level)).length,
    rows,
    issues: validateCurriculum(lessons),
    content: {
      mcq: count((lesson) => lesson.mcq.length) + SUPPLEMENT_LESSONS.length,
      outputPrediction: count((lesson) => lesson.predict.length),
      challenges: count((lesson) => lesson.challenges.length) + SUPPLEMENT_LESSONS.length,
      debugging: count((lesson) => lesson.debugging.length),
      interview: count((lesson) => lesson.interview.length),
      miniProjects: count((lesson) => lesson.miniProjects.length),
      visualizations: count((lesson) => (lesson.visualization.frames.length > 0 ? 1 : 0)),
      implementations: count((lesson) => (lesson.implementation.code ? 1 : 0)),
      bossChallenges: count((lesson) => (lesson.bossChallenge.prompt ? 1 : 0)),
      timedAssessments: count((lesson) => (lesson.timedAssessment.tasks.length > 0 ? 1 : 0)),
    },
  };
}

/**
 * A level opens when every prerequisite is done. Quests count as done when won;
 * levels without a published lesson stay locked and say so.
 */
export function levelUnlocked(level: Level, done: Set<number>, lessons: Lesson[]): boolean {
  if (level.level === 0) return true;
  if (!level.prereqs.every((prereq) => done.has(prereq))) return false;
  if (lessons.some((lesson) => lesson.level === level.level)) return true;
  return questCodesForLevel(level.level).length > 0;
}

export type MasteryInput = {
  wins: Record<string, unknown>;
  attempts: Record<string, number>;
  hints: Record<string, number>;
};

/** Mastery of one level, from real quest evidence. 0-100. */
export function levelMastery(level: number, input: MasteryInput): { score: number; evidence: number } {
  const codes = questCodesForLevel(level);
  if (codes.length === 0) return { score: 0, evidence: 0 };
  let total = 0;
  for (const code of codes) {
    const quest = QUESTS.find((item) => item.code === code);
    const id = quest?.id ?? code;
    const won = Boolean(input.wins[id]);
    const attempts = input.attempts[id] ?? 0;
    const hints = input.hints[id] ?? 0;
    if (!won) continue;
    const penalty = Math.min(45, Math.max(0, attempts - 1) * 5 + hints * 10);
    total += Math.max(55, 100 - penalty);
  }
  return {
    score: Math.round(total / codes.length),
    evidence: codes.length,
  };
}
