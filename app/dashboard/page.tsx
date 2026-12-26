"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, BookOpen, Code, Flask, Sparkle } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress, ACHIEVEMENTS } from "@/frontend/components/ProgressProvider";
import { HunterBanner } from "@/frontend/components/hunter/HunterBanner";
import { StatisticsCard } from "@/frontend/components/dashboard/StatisticsCard";
import { ContinueLearningCard } from "@/frontend/components/dashboard/ContinueLearningCard";
import { WeeklyActivityChart } from "@/frontend/components/dashboard/WeeklyActivityChart";
import { LanguageCard } from "@/frontend/components/dashboard/LanguageCard";
import { AchievementCard } from "@/frontend/components/AchievementCard";
import { LanguageIcon } from "@/frontend/components/LanguageIcon";
import {
  ALL_TRACKS,
  REQUIRED_CORE_TOTAL,
  REQUIRED_LAB_TOTAL,
  TASKS_PER_TRACK,
  TRACK_LABELS,
  levelInfo,
  nextStep,
  taskTrack,
  trackWins,
  xpEarned,
} from "@/packages/curriculum/v2/engine";
import { rankDefinitionForLevel, nextRankForLevel } from "@/packages/curriculum/v2/ranks";

export default function DashboardPage() {
  const { progress, accountSync } = useProgress();
  const v2 = progress.v2;

  const info = levelInfo(v2);
  const next = nextStep(v2);
  const mastered = ALL_TRACKS.filter((track) => trackWins(v2, track) === TASKS_PER_TRACK).length;

  const sortedLanguages = useMemo(() => {
    const lastSeen = new Map<string, number>();
    for (const [id, item] of Object.entries(v2.completions)) {
      if (id.startsWith("LAB-")) continue;
      const track = taskTrack(id);
      const time = new Date(item.at).getTime() || 0;
      lastSeen.set(track, Math.max(lastSeen.get(track) ?? 0, time));
    }
    for (const [id, attempt] of Object.entries(v2.attempts)) {
      if (id.startsWith("LAB-")) continue;
      const track = taskTrack(id);
      lastSeen.set(track, Math.max(lastSeen.get(track) ?? 0, attempt.startedAt || 0));
    }
    return [...ALL_TRACKS].sort((a, b) => {
      const recentDiff = (lastSeen.get(b) ?? 0) - (lastSeen.get(a) ?? 0);
      if (recentDiff !== 0) return recentDiff;
      return ALL_TRACKS.indexOf(a) - ALL_TRACKS.indexOf(b);
    });
  }, [v2]);

  const topLanguages = sortedLanguages.slice(0, 5);
  const unlockedAchievements = ACHIEVEMENTS.filter((item) => progress.achievements.includes(item.id));
  const rankNext = nextRankForLevel(info.level);
  const rankDef = rankDefinitionForLevel(info.level);

  return (
    <AppShell wide>
      <link
        rel="preload"
        as="image"
        type="image/webp"
        href="/assets/zora/backgrounds/dashboard-hero-small.webp"
        media="(max-width: 640px)"
        fetchPriority="high"
      />
      <link
        rel="preload"
        as="image"
        type="image/webp"
        imageSrcSet="/assets/zora/backgrounds/dashboard-hero-960.webp 960w, /assets/zora/backgrounds/dashboard-hero.webp 1440w"
        imageSizes="(min-width: 641px) calc(100vw - 320px), 100vw"
        media="(min-width: 641px)"
        fetchPriority="high"
      />
      <div className="space-y-5">
        <HunterBanner />

        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <StatisticsCard
            title="Learn tasks"
            icon={BookOpen}
            color="#38BDF8"
            value={`${info.core.toLocaleString()} / ${REQUIRED_CORE_TOTAL.toLocaleString()}`}
          />
          <StatisticsCard
            title="Languages mastered"
            icon={Code}
            color="#C026FF"
            value={`${mastered} / ${ALL_TRACKS.length}`}
          />
          <StatisticsCard
            title="Practice labs"
            icon={Flask}
            color="#FF5C7A"
            value={`${info.labs} / ${REQUIRED_LAB_TOTAL}`}
          />
          <StatisticsCard
            title="XP earned"
            icon={Sparkle}
            color="#38BDF8"
            value={xpEarned(v2).toLocaleString()}
          />
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.78fr)_minmax(320px,1fr)]">
          <ContinueLearningCard />
          <WeeklyActivityChart />
        </div>

        <section aria-labelledby="your-languages-heading">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="your-languages-heading" className="text-[24px] leading-tight font-extrabold text-ink">
              Your languages
            </h2>
            <Link
              href="/learn"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#BB86FC] transition-colors hover:text-[#D9B8FF]"
            >
              View all <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {topLanguages.map((track) => {
              const wins = trackWins(v2, track);
              return (
                <LanguageCard
                  key={track}
                  track={track}
                  wins={wins}
                  percent={Math.round((wins / TASKS_PER_TRACK) * 100)}
                />
              );
            })}
          </div>
        </section>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <section aria-labelledby="recent-achievements-heading">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="recent-achievements-heading" className="text-[22px] font-extrabold text-ink">
                Recent achievements
              </h2>
              <Link href="/achievements" className="inline-flex items-center gap-1 text-sm font-bold text-[#BB86FC] hover:text-[#D9B8FF]">
                All achievements <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {unlockedAchievements.length > 0 ? (
                unlockedAchievements.slice(-4).map((item, index) => (
                  <AchievementCard key={item.id} title={item.name} detail={item.detail} unlocked rarity={index === 0 ? "Rare" : "Common"} />
                ))
              ) : (
                <AchievementCard
                  title="First spark"
                  detail="Win your first Learn task. Every verified task gives 10 XP."
                  unlocked={false}
                  rarity="Common"
                />
              )}
              {v2.badges.slice(-2).map((badge) => (
                <AchievementCard key={badge} title={badge.replace(/^mastery:/, "") + " mastery"} detail="Complete all 100 tasks in a language." unlocked rarity="Epic" />
              ))}
              <AchievementCard
                title={`Rank ${info.rank} · ${rankDef.title}`}
                detail={rankNext.next ? `Reach Level ${rankNext.next.minLevel} for Rank ${rankNext.next.rank}.` : "The highest Hunter rank is earned."}
                unlocked={info.level >= 1}
                rarity="Rare"
              />
            </div>
          </section>

          <section aria-labelledby="recommended-actions-heading">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="recommended-actions-heading" className="text-[22px] font-extrabold text-ink">
                Recommended next actions
              </h2>
            </div>
            <div className="grid gap-3">
              {next.kind === "final-dungeon" ? (
                <Link href="/final-dungeon" className="hunter-card flex items-center gap-3 p-4 hover:-translate-y-0.5">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#FF914D]/15 text-[#FF914D]">
                    <Sparkle size={22} weight="fill" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-ink">Final Dungeon is open</span>
                    <span className="block text-xs text-[#B9BDD4]">All Learn tasks and labs are complete.</span>
                  </span>
                  <ArrowRight size={16} className="text-[#BB86FC]" aria-hidden="true" />
                </Link>
              ) : next.kind === "task" && next.track ? (
                <Link href={`/learn/${next.track}/${next.n}`} className="hunter-card flex items-center gap-3 p-4 hover:-translate-y-0.5">
                  <LanguageIcon track={next.track} size={44} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-ink">Continue {TRACK_LABELS[next.track]}</span>
                    <span className="block truncate text-xs text-[#B9BDD4]">Next: task {String(next.n).padStart(3, "0")}</span>
                  </span>
                  <ArrowRight size={16} className="text-[#BB86FC]" aria-hidden="true" />
                </Link>
              ) : null}
              <Link href="/rpg" className="hunter-card flex items-center gap-3 p-4 hover:-translate-y-0.5">
                <span className="grid h-11 w-11 place-items-center overflow-hidden rounded-xl bg-[#463462]/60">
                  <img src={rankDef.badgeWebp} alt="" className="h-11 w-11 object-contain" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-ink">Hunter character</span>
                  <span className="block text-xs text-[#B9BDD4]">
                    {rankNext.next ? `Rank ${rankNext.next.rank} at Level ${rankNext.next.minLevel} · ${rankNext.levelsRemaining} level(s) away` : "Shadow Monarch reached"}
                  </span>
                </span>
                <ArrowRight size={16} className="text-[#BB86FC]" aria-hidden="true" />
              </Link>
              <Link href="/practice" className="hunter-card flex items-center gap-3 p-4 hover:-translate-y-0.5">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#45E8F2]/10 text-[#45E8F2]">
                  <Flask size={22} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-ink">Practice labs</span>
                  <span className="block text-xs text-[#B9BDD4]">
                    {info.labs} of {REQUIRED_LAB_TOTAL} complete · opens after all {REQUIRED_CORE_TOTAL.toLocaleString()} Learn tasks
                  </span>
                </span>
                <ArrowRight size={16} className="text-[#BB86FC]" aria-hidden="true" />
              </Link>
            </div>
            <p className="mt-3 text-[11px] text-[#8B90AA]">
              {accountSync === "enabled" ? "Progress and profile sync to your account." : "Progress is saved in this browser. Sign in to sync across devices."}
            </p>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
