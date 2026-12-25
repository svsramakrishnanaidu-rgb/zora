import type { Progress, Review } from "@/packages/shared/types";

/** Fixed review steps in days. */
export const INTERVALS = [1, 3, 7, 14, 30, 60] as const;

const DAY = 86_400_000;

export function newReview(questId: string, now = new Date()): Review {
  return {
    questId,
    step: 0,
    dueAt: new Date(now.getTime() + INTERVALS[0] * DAY).toISOString(),
    ease: 2.2,
    history: [],
  };
}

/**
 * Grades one review. A pass moves to the next interval; the ease factor
 * stretches or shrinks that interval. A miss drops back two steps and
 * returns in one day, because the idea was not retained.
 */
export function gradeReview(review: Review, ok: boolean, now = new Date()): Review {
  const history = [...review.history, { at: now.toISOString(), ok }].slice(-20);
  if (!ok) {
    const step = Math.max(0, review.step - 2);
    const ease = Math.max(1.3, Math.round((review.ease - 0.2) * 10) / 10);
    return { ...review, step, ease, history, dueAt: new Date(now.getTime() + DAY).toISOString() };
  }
  const step = Math.min(INTERVALS.length - 1, review.step + 1);
  const ease = Math.min(2.8, Math.round((review.ease + 0.1) * 10) / 10);
  const base = INTERVALS[step];
  const days = Math.max(1, Math.round((base * ease) / 2.2));
  return { ...review, step, ease, history, dueAt: new Date(now.getTime() + days * DAY).toISOString() };
}

export type DueReview = { questId: string; dueAt: string; overdueDays: number; step: number };

export function dueReviews(progress: Progress, now = new Date()): DueReview[] {
  return Object.values(progress.reviews ?? {})
    .filter((review) => new Date(review.dueAt).getTime() <= now.getTime())
    .map((review) => ({
      questId: review.questId,
      dueAt: review.dueAt,
      overdueDays: Math.max(0, Math.floor((now.getTime() - new Date(review.dueAt).getTime()) / DAY)),
      step: review.step,
    }))
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
}

/** The next seven days of reviews, including overdue ones. */
export function revisionCalendar(progress: Progress, now = new Date()): { day: string; items: { questId: string; step: number }[] }[] {
  const rows: { day: string; items: { questId: string; step: number }[] }[] = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const day = new Date(now.getTime() + offset * DAY);
    const key = day.toISOString().slice(0, 10);
    const items = Object.values(progress.reviews ?? {})
      .filter((review) => review.dueAt.slice(0, 10) <= key)
      .filter((review) => (offset === 0 ? new Date(review.dueAt).getTime() <= day.getTime() + DAY - 1 : review.dueAt.slice(0, 10) === key))
      .map((review) => ({ questId: review.questId, step: review.step }));
    rows.push({ day: key, items });
  }
  return rows;
}

export function retentionRate(progress: Progress): { rate: number; passed: number; total: number } {
  const history = Object.values(progress.reviews ?? {}).flatMap((review) => review.history);
  if (history.length === 0) return { rate: 0, passed: 0, total: 0 };
  const passed = history.filter((item) => item.ok).length;
  return { rate: passed / history.length, passed, total: history.length };
}
