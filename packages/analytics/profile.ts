import { QUESTS } from "@/packages/curriculum/quests/index";
import { WORLDS } from "@/packages/shared/worlds";
import { retentionRate } from "@/packages/analytics/revision";
import type { MistakeKind, Progress, Quest } from "@/packages/shared/types";

export type TopicStats = {
  key: string;
  label: string;
  path: "dsa" | "fullstack";
  world: number;
  attempts: number;
  wins: number;
  checks: number;
  hints: number;
  mistakes: number;
  accuracy: number;
  independence: number;
  efficiency: number;
  retention: number;
  mastery: number;
  minutes: number;
  lastActive: string | null;
};

export type LearnerProfile = {
  xp: number;
  level: number;
  rank: string;
  wins: number;
  checks: number;
  accuracy: number;
  hintDependency: number;
  independence: number;
  codingEfficiency: number;
  retention: number;
  learningSpeed: number;
  activeDays: number;
  minutes: number;
  topics: TopicStats[];
  strengths: TopicStats[];
  weaknesses: TopicStats[];
  mistakeKinds: { kind: MistakeKind; count: number }[];
  preferences: { language: string; mode: string; class: string };
  evidenceCount: number;
};

const DAY = 86_400_000;

function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

/**
 * Builds the profile from stored evidence only: wins, checks, hints,
 * recorded mistakes, reviews and minutes. XP is shown separately and never
 * used as mastery.
 */
export function buildProfile(progress: Progress, now = new Date()): LearnerProfile {
  const questById = new Map(QUESTS.map((quest) => [quest.id, quest]));
  const wins = Object.entries(progress.wins ?? {});
  const totalHints = Object.values(progress.hints ?? {}).reduce((sum, value) => sum + value, 0);
  const totalChecks = Object.values(progress.attempts ?? {}).reduce((sum, value) => sum + value, 0);
  const mistakes = progress.mistakes ?? [];
  const retention = retentionRate(progress);

  const buckets = new Map<string, TopicStats>();
  const bucketFor = (quest: Quest): TopicStats => {
    const key = `${quest.path}-w${quest.world}`;
    const world = WORLDS.find((item) => item.path === quest.path && item.id === quest.world);
    const existing = buckets.get(key);
    if (existing) return existing;
    const created: TopicStats = {
      key,
      label: world?.name ?? `World ${quest.world}`,
      path: quest.path,
      world: quest.world,
      attempts: 0,
      wins: 0,
      checks: 0,
      hints: 0,
      mistakes: 0,
      accuracy: 0,
      independence: 0,
      efficiency: 0,
      retention: 0,
      mastery: 0,
      minutes: 0,
      lastActive: null,
    };
    buckets.set(key, created);
    return created;
  };

  for (const quest of QUESTS) {
    const stats = bucketFor(quest);
    stats.checks += progress.attempts[quest.id] ?? 0;
    stats.hints += progress.hints[quest.id] ?? 0;
    if (progress.wins[quest.id]) {
      stats.wins += 1;
      const at = progress.wins[quest.id].at;
      if (at && (!stats.lastActive || at > stats.lastActive)) stats.lastActive = at;
    }
  }

  for (const mistake of mistakes) {
    const quest = questById.get(mistake.questId);
    if (quest) bucketFor(quest).mistakes += 1;
  }

  const reviews = Object.values(progress.reviews ?? {});
  const activeDaySet = new Set<string>();
  for (const [, win] of wins) if (win.at) activeDaySet.add(dayKey(win.at));
  for (const review of reviews) for (const item of review.history) activeDaySet.add(dayKey(item.at));
  for (const session of progress.focus ?? []) activeDaySet.add(dayKey(session.at));

  const activeDays = activeDaySet.size;
  const minutes = Math.round((progress.timeSpentSec ?? 0) / 60);

  for (const stats of buckets.values()) {
    stats.attempts = stats.checks;
    stats.accuracy = stats.checks > 0 ? Math.min(1, stats.wins / stats.checks) : 0;
    stats.independence = stats.wins > 0 ? Math.max(0, 1 - stats.hints / Math.max(1, stats.wins * 3)) : 0;
    stats.efficiency = stats.wins > 0 ? Math.min(1, 1 / Math.max(1, stats.checks / stats.wins)) : 0;
    const topicReviews = reviews.filter((review) => {
      const quest = questById.get(review.questId);
      return quest && quest.path === stats.path && quest.world === stats.world;
    });
    const history = topicReviews.flatMap((review) => review.history);
    stats.retention = history.length > 0 ? history.filter((item) => item.ok).length / history.length : 0;
    stats.minutes = activeDays > 0 ? Math.round(minutes / Math.max(1, buckets.size)) : 0;

    const mistakePenalty = Math.min(20, stats.mistakes * 4);
    if (stats.wins === 0) {
      stats.mastery = 0;
    } else {
      const raw = stats.accuracy * 40 + stats.independence * 25 + stats.efficiency * 15 + stats.retention * 20;
      stats.mastery = Math.max(0, Math.min(100, Math.round(raw - mistakePenalty)));
    }
  }

  const topics = [...buckets.values()].filter((item) => item.checks > 0 || item.wins > 0 || item.mistakes > 0);
  const ranked = [...topics].sort((a, b) => b.mastery - a.mastery || b.accuracy - a.accuracy);
  const strengths = ranked.filter((item) => item.mastery >= 60).slice(0, 3);
  const weaknesses = [...topics]
    .filter((item) => item.wins > 0 || item.checks > 0)
    .sort((a, b) => a.mastery - b.mastery || b.mistakes - a.mistakes)
    .slice(0, 3);

  const kindCounts = new Map<MistakeKind, number>();
  for (const mistake of mistakes) kindCounts.set(mistake.kind, (kindCounts.get(mistake.kind) ?? 0) + 1);

  const totalXp = wins.reduce((sum, [, win]) => sum + (win.xp ?? 0), 0);

  return {
    xp: totalXp,
    level: 1 + Math.floor(totalXp / 250),
    rank: "from XP only",
    wins: wins.length,
    checks: totalChecks,
    accuracy: totalChecks > 0 ? Math.min(1, wins.length / totalChecks) : 0,
    hintDependency: wins.length > 0 ? Math.round((totalHints / wins.length) * 10) / 10 : 0,
    independence: wins.length > 0 ? Math.max(0, 1 - totalHints / Math.max(1, wins.length * 3)) : 0,
    codingEfficiency: wins.length > 0 ? Math.min(1, 1 / Math.max(1, totalChecks / wins.length)) : 0,
    retention: retention.rate,
    learningSpeed: activeDays > 0 ? Math.round((wins.length / activeDays) * 10) / 10 : 0,
    activeDays,
    minutes,
    topics,
    strengths,
    weaknesses,
    mistakeKinds: [...kindCounts.entries()].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count),
    preferences: {
      language: progress.onboarding?.language ?? progress.settings.gradeLanguage,
      mode: progress.onboarding?.mode ?? "ultimate",
      class: progress.onboarding?.developerClass ?? "explorer",
    },
    evidenceCount: wins.length + totalChecks + totalHints + mistakes.length + retention.total,
  };
}

export type Weakness = {
  topic: string;
  score: number;
  evidence: string[];
  quests: { id: string; code: string; title: string }[];
  prerequisite: string;
};

/** Weak topics with the evidence behind each call, plus a prerequisite to visit. */
export function predictWeaknesses(profile: LearnerProfile, progress: Progress): Weakness[] {
  return profile.weaknesses.map((topic) => {
    const quests = QUESTS.filter(
      (quest) => quest.path === topic.path && quest.world === topic.world && !progress.wins[quest.id],
    ).map((quest) => ({ id: quest.id, code: quest.code, title: quest.title.en }));
    const evidence = [
      `Accuracy ${Math.round(topic.accuracy * 100)}% across ${topic.checks} check(s).`,
      topic.hints > 0 ? `${topic.hints} hint(s) used.` : "No hints used.",
      topic.mistakes > 0 ? `${topic.mistakes} recorded mistake(s).` : "No recorded mistakes.",
      topic.retention > 0 ? `Revision recall ${Math.round(topic.retention * 100)}%.` : "No revision reviews yet.",
    ];
    const earlierWorld = WORLDS.find((item) => item.path === topic.path && item.id === topic.world - 1);
    return {
      topic: topic.label,
      score: topic.mastery,
      evidence,
      quests: quests.slice(0, 3),
      prerequisite: earlierWorld ? `Revisit ${earlierWorld.name} before harder work here.` : "Revisit the first quests in this world.",
    };
  });
}

export function weeklyActiveDays(progress: Progress, now = new Date()): { day: string; active: boolean }[] {
  const rows: { day: string; active: boolean }[] = [];
  const activeSet = new Set<string>();
  for (const win of Object.values(progress.wins ?? {})) if (win.at) activeSet.add(dayKey(win.at));
  for (const session of progress.focus ?? []) activeSet.add(dayKey(session.at));
  for (const review of Object.values(progress.reviews ?? {})) for (const item of review.history) activeSet.add(dayKey(item.at));
  for (let offset = 6; offset >= 0; offset -= 1) {
    const key = new Date(now.getTime() - offset * DAY).toISOString().slice(0, 10);
    rows.push({ day: key, active: activeSet.has(key) });
  }
  return rows;
}
