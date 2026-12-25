import { HTTP_LESSON } from "@/packages/curriculum/lessons/http-rest";
import { SQL_LESSON } from "@/packages/curriculum/lessons/sql";
import { mergeLessons } from "@/packages/curriculum/index";
import type { Lesson } from "@/packages/curriculum/types";

/**
 * Published lessons. Adding the same level twice cannot create a duplicate copy:
 * mergeLessons keeps one lesson per level.
 */
export const LESSONS: Lesson[] = mergeLessons([HTTP_LESSON, SQL_LESSON]);

export function lessonForLevel(level: number): Lesson | undefined {
  return LESSONS.find((lesson) => lesson.level === level);
}

export function lessonBySlug(slug: string): Lesson | undefined {
  return LESSONS.find((lesson) => lesson.slug === slug);
}
