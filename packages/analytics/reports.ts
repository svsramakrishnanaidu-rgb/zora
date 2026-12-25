import { QUESTS } from "@/packages/curriculum/quests/index";
import { dueReviews } from "@/packages/analytics/revision";
import type { LearnerProfile } from "@/packages/analytics/profile";
import type { Progress } from "@/packages/shared/types";

const DAY = 86_400_000;

function key(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export type DayActivity = { day: string; wins: number; checks: number; reviews: number; focusMinutes: number };

export function activityByDay(progress: Progress, days = 30, now = new Date()): DayActivity[] {
  const rows: DayActivity[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = key(new Date(now.getTime() - offset * DAY));
    rows.push({
      day,
      wins: Object.values(progress.wins ?? {}).filter((win) => win.at?.slice(0, 10) === day).length,
      checks: 0,
      reviews: Object.values(progress.reviews ?? {}).flatMap((review) => review.history).filter((item) => item.at.slice(0, 10) === day).length,
      focusMinutes: (progress.focus ?? []).filter((session) => session.at.slice(0, 10) === day).reduce((sum, session) => sum + session.minutes, 0),
    });
  }
  return rows;
}

/** 13 weeks of contribution cells, oldest first. */
export function heatmap(progress: Progress, weeks = 13, now = new Date()): { day: string; value: number }[] {
  const days = weeks * 7;
  const counts = new Map<string, number>();
  for (const win of Object.values(progress.wins ?? {})) {
    if (!win.at) continue;
    const day = win.at.slice(0, 10);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  for (const review of Object.values(progress.reviews ?? {})) {
    for (const item of review.history) counts.set(item.at.slice(0, 10), (counts.get(item.at.slice(0, 10)) ?? 0) + 1);
  }
  for (const session of progress.focus ?? []) {
    counts.set(session.at.slice(0, 10), (counts.get(session.at.slice(0, 10)) ?? 0) + 1);
  }
  const cells: { day: string; value: number }[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = key(new Date(now.getTime() - offset * DAY));
    cells.push({ day, value: counts.get(day) ?? 0 });
  }
  return cells;
}

export function radarData(profile: LearnerProfile): { label: string; value: number }[] {
  return profile.topics
    .slice()
    .sort((a, b) => a.world - b.world || a.path.localeCompare(b.path))
    .slice(0, 6)
    .map((topic) => ({ label: topic.label, value: topic.mastery }));
}

export type Report = {
  label: string;
  from: string;
  to: string;
  wins: number;
  checks: number;
  accuracy: number;
  hints: number;
  mistakes: number;
  minutes: number;
  activeDays: number;
  reviews: number;
  retention: number;
  topTopic: string | null;
  weakestTopic: string | null;
  summary: string;
};

export function report(progress: Progress, profile: LearnerProfile, days: number, label: string, now = new Date()): Report {
  const from = new Date(now.getTime() - days * DAY);
  const inRange = (iso: string | undefined) => Boolean(iso && new Date(iso).getTime() >= from.getTime());
  const wins = Object.values(progress.wins ?? {}).filter((win) => inRange(win.at));
  const mistakes = (progress.mistakes ?? []).filter((item) => inRange(item.at));
  const reviews = Object.values(progress.reviews ?? {}).flatMap((review) => review.history).filter((item) => inRange(item.at));
  const focus = (progress.focus ?? []).filter((item) => inRange(item.at));
  const activeDays = new Set([...wins.map((win) => win.at.slice(0, 10)), ...focus.map((item) => item.at.slice(0, 10))]).size;
  const retention = reviews.length > 0 ? reviews.filter((item) => item.ok).length / reviews.length : 0;
  const checks = profile.checks;
  const accuracy = checks > 0 ? Math.min(1, wins.length / Math.max(1, wins.length + mistakes.length)) : 0;
  const top = profile.strengths[0]?.label ?? null;
  const weak = profile.weaknesses[0]?.label ?? null;

  return {
    label,
    from: from.toISOString().slice(0, 10),
    to: now.toISOString().slice(0, 10),
    wins: wins.length,
    checks,
    accuracy,
    hints: Object.values(progress.hints ?? {}).reduce((sum, value) => sum + value, 0),
    mistakes: mistakes.length,
    minutes: focus.reduce((sum, item) => sum + item.minutes, 0) + Math.round((progress.timeSpentSec ?? 0) / 60 / Math.max(1, days) * Math.min(days, 7)),
    activeDays,
    reviews: reviews.length,
    retention,
    topTopic: top,
    weakestTopic: weak,
    summary:
      wins.length === 0
        ? `No quest was won in this period. ${dueReviews(progress).length} review(s) are waiting.`
        : `${wins.length} quest(s) won over ${activeDays} active day(s). Strongest area: ${top ?? "not enough evidence yet"}. Weakest area: ${weak ?? "not enough evidence yet"}.`,
  };
}

export type Records = {
  bestStreak: number;
  bestDayWins: number;
  bestDay: string | null;
  fewestAttemptsWin: { code: string; attempts: number } | null;
  longestFocus: number;
  totalFocusMinutes: number;
  firstWin: string | null;
};

export function personalRecords(progress: Progress): Records {
  const winsByDay = new Map<string, number>();
  for (const win of Object.values(progress.wins ?? {})) {
    const day = win.at?.slice(0, 10);
    if (day) winsByDay.set(day, (winsByDay.get(day) ?? 0) + 1);
  }
  let bestDay: string | null = null;
  let bestDayWins = 0;
  for (const [day, count] of winsByDay) {
    if (count > bestDayWins) {
      bestDay = day;
      bestDayWins = count;
    }
  }
  let fewest: { code: string; attempts: number } | null = null;
  for (const quest of QUESTS) {
    if (!progress.wins[quest.id]) continue;
    const attempts = progress.wins[quest.id].attempts || progress.attempts[quest.id] || 1;
    if (!fewest || attempts < fewest.attempts) fewest = { code: quest.code, attempts };
  }
  const focus = progress.focus ?? [];
  return {
    bestStreak: progress.streakCount ?? 0,
    bestDayWins,
    bestDay,
    fewestAttemptsWin: fewest,
    longestFocus: focus.reduce((max, item) => Math.max(max, item.minutes), 0),
    totalFocusMinutes: focus.reduce((sum, item) => sum + item.minutes, 0),
    firstWin: Object.values(progress.wins ?? {})
      .map((win) => win.at)
      .filter(Boolean)
      .sort()[0] ?? null,
  };
}

export type Recommendation = { id: string; kind: "quest" | "review" | "weakness" | "mistake"; title: string; why: string; href: string };

export function recommendations(progress: Progress, profile: LearnerProfile, now = new Date()): Recommendation[] {
  const rows: Recommendation[] = [];
  const next = QUESTS.find((quest) => !progress.wins[quest.id] && (quest.index === 1 || progress.wins[QUESTS.find((item) => item.path === quest.path && item.world === quest.world && item.index === quest.index - 1)?.id ?? ""]));
  if (next) {
    rows.push({
      id: `next-${next.id}`,
      kind: "quest",
      title: `${next.code} ${next.title.en}`,
      why: "This is the next quest on your path.",
      href: `/quest/${next.id}`,
    });
  }
  for (const review of dueReviews(progress, now).slice(0, 2)) {
    const quest = QUESTS.find((item) => item.id === review.questId);
    if (!quest) continue;
    rows.push({
      id: `review-${quest.id}`,
      kind: "review",
      title: `Review ${quest.code} ${quest.title.en}`,
      why: review.overdueDays > 0 ? `Due ${review.overdueDays} day(s) ago.` : "Due today for spaced repetition.",
      href: `/planner#review-${quest.id}`,
    });
  }
  const weak = profile.weaknesses[0];
  if (weak) {
    rows.push({
      id: `weak-${weak.key}`,
      kind: "weakness",
      title: `Practice ${weak.label}`,
      why: `Mastery ${weak.mastery}% with accuracy ${Math.round(weak.accuracy * 100)}%.`,
      href: "/roadmap",
    });
  }
  const mistake = (progress.mistakes ?? []).find((item) => !item.resolved);
  if (mistake) {
    const quest = QUESTS.find((item) => item.id === mistake.questId);
    if (quest) {
      rows.push({
        id: `mistake-${quest.id}`,
        kind: "mistake",
        title: `Retry ${quest.code}`,
        why: `A ${mistake.kind} mistake is still open from ${new Date(mistake.at).toLocaleDateString()}.`,
        href: `/mistake-dungeon`,
      });
    }
  }
  return rows.slice(0, 4);
}

/** Three daily missions built from real plans, reviews and weak topics. */
export function dailyQuests(progress: Progress, profile: LearnerProfile, now = new Date()) {
  const rows: { id: string; title: string; detail: string; href: string }[] = [];
  const plan = progress.plans?.[now.toISOString().slice(0, 10)];
  if (plan) rows.push({ id: "plan", title: plan.objective, detail: `${plan.targetWins} quest win(s) planned`, href: "/planner" });
  const due = dueReviews(progress, now)[0];
  if (due) {
    const quest = QUESTS.find((item) => item.id === due.questId);
    if (quest) rows.push({ id: `rev-${quest.id}`, title: `Review ${quest.code}`, detail: "Short recall check", href: `/planner#review-${quest.id}` });
  }
  const weak = profile.weaknesses[0];
  if (weak) rows.push({ id: `weak-${weak.key}`, title: `Practice ${weak.label}`, detail: `Mastery ${weak.mastery}%`, href: "/roadmap" });
  const next = QUESTS.find((quest) => !progress.wins[quest.id]);
  if (next && rows.length < 3) rows.push({ id: `next-${next.id}`, title: `Start ${next.code}`, detail: "Next unwon quest", href: `/quest/${next.id}` });
  return rows.slice(0, 3);
}
