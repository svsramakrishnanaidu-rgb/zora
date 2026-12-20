import { HTTP_LESSON } from "./http-rest";
import { SQL_LESSON } from "./sql";
import { mergeLessons } from "../index";
import type { Lesson } from "../types";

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
