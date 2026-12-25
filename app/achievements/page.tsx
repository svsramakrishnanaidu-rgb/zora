"use client";

import { useMemo } from "react";
import { AppShell } from "@/frontend/components/AppShell";
import { ACHIEVEMENTS, useProgress } from "@/frontend/components/ProgressProvider";
import { Badge } from "@/frontend/components/ui";
import { AchievementCard } from "@/frontend/components/AchievementCard";
import { HunterRankBadge } from "@/frontend/components/hunter/HunterRankBadge";
import { LanguageIcon } from "@/frontend/components/LanguageIcon";
import {
  ALL_TRACKS,
  TASKS_PER_TRACK,
  TRACK_LABELS,
  badgeLabel,
  levelInfo,
  requiredWins,
  trackWins,
  xpEarned,
} from "@/packages/curriculum/v2/engine";
import { RANKS, rankDefinitionForLevel } from "@/packages/curriculum/v2/ranks";
import { ZORA_ASSETS } from "@/packages/shared/assets";

export default function AchievementsPage() {
  const { progress, ready } = useProgress();
  const v2 = progress.v2;
  const info = levelInfo(v2);
  const rankDef = rankDefinitionForLevel(info.level);
  const wins = requiredWins(v2);

  const mastery = useMemo(
    () =>
      ALL_TRACKS.map((track) => ({
        track,
        wins: trackWins(v2, track),
        done: trackWins(v2, track) >= TASKS_PER_TRACK,
      })),
    [v2],
  );
  const completedMastery = mastery.filter((item) => item.done).length;
  const unlockedAchievements = ACHIEVEMENTS.filter((item) => progress.achievements.includes(item.id));

  if (!ready) return <AppShell wide><div className="min-h-[80vh] animate-pulse rounded-2xl border border-[#2D314A] bg-[#191D30]" aria-busy="true" /></AppShell>;

  return (
    <AppShell wide>
      <div className="space-y-5">
        <section className="hunter-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
          <div>
            <p className="text-[11px] font-bold tracking-[0.2em] text-[#45E8F2] uppercase">Achievements</p>
            <h1 className="mt-1 font-display text-[32px] leading-tight font-extrabold text-ink sm:text-[38px]">Trophies earned by real work</h1>
            <p className="mt-1 max-w-2xl text-sm text-[#B9BDD4]">
              Every badge comes from verified completions, tasks and labs. Locked badges show exactly what is still required.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge tone="violet">{unlockedAchievements.length} of {ACHIEVEMENTS.length} achievements</Badge>
              <Badge tone="mint">{completedMastery} of {ALL_TRACKS.length} languages mastered</Badge>
              <Badge tone="gold">Level {info.level} · Rank {info.rank}</Badge>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <HunterRankBadge level={info.level} size={86} showTitle />
            {info.rank === "A" ? <img src={ZORA_ASSETS.rankACrystal.webp} alt="Rank A crystal celebration" className="hidden h-24 w-24 object-contain sm:block" /> : null}
          </div>
        </section>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: "Hunter level", value: `${info.level} / 100` },
            { label: "Hunter rank", value: `${rankDef.rank} · ${rankDef.title}`, color: rankDef.color },
            { label: "Learn tasks", value: `${wins.core} / 1,500` },
            { label: "Practice labs", value: `${wins.labs} / 500` },
            { label: "Lifetime XP", value: xpEarned(v2).toLocaleString() },
            { label: "Languages mastered", value: `${completedMastery} / ${ALL_TRACKS.length}` },
          ].map((item) => (
            <div key={item.label} className="hunter-card p-4">
              <p className="text-[11px] font-semibold text-[#8B90AA]">{item.label}</p>
              <p className="mt-1 text-sm font-extrabold leading-tight sm:text-base" style={item.color ? { color: item.color } : undefined}>{item.value}</p>
            </div>
          ))}
        </div>

        <section aria-labelledby="achievement-gallery-heading">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="achievement-gallery-heading" className="text-[24px] font-extrabold text-ink">Achievement gallery</h2>
              <p className="mt-1 text-sm text-[#B9BDD4]">Unlocked and locked milestones with their real requirements.</p>
            </div>
            <span className="text-xs font-semibold text-[#8B90AA]">{unlockedAchievements.length} unlocked</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ACHIEVEMENTS.map((achievement, index) => {
              const unlocked = progress.achievements.includes(achievement.id);
              const rarity = index >= 7 ? "Epic" : index >= 4 ? "Rare" : "Common";
              return (
                <AchievementCard
                  key={achievement.id}
                  title={achievement.name}
                  detail={achievement.detail}
                  unlocked={unlocked}
                  rarity={rarity}
                  date={unlocked ? undefined : undefined}
                />
              );
            })}
            {v2.badges.map((badge) => (
              <AchievementCard
                key={badge}
                title={badgeLabel(badge)}
                detail="Mastery badge: complete all 100 tasks in this language."
                unlocked
                rarity="Epic"
              />
            ))}
          </div>
        </section>

        <section aria-labelledby="rank-badges-heading">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="rank-badges-heading" className="text-[24px] font-extrabold text-ink">Hunter rank badges</h2>
              <p className="mt-1 text-sm text-[#B9BDD4]">All nine rank badges unlock automatically at their level boundary. Earned badges cannot be duplicated.</p>
            </div>
            <Badge tone="violet">Current: Rank {rankDef.rank}</Badge>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 xl:grid-cols-9">
            {RANKS.map((rank) => {
              const earned = info.level >= rank.minLevel;
              return (
                <article key={rank.rank} className={`hunter-card flex flex-col items-center p-3 text-center ${earned ? "" : "opacity-60"}`}>
                  <img src={rank.badgeWebp} alt={`Rank ${rank.rank} badge: ${rank.title}`} className={`h-20 w-20 object-contain ${earned ? "" : "grayscale"}`} loading="lazy" decoding="async" />
                  <p className="mt-1 text-sm font-extrabold" style={{ color: rank.color }}>Rank {rank.rank}</p>
                  <p className="text-[11px] font-semibold text-[#B9BDD4]">{rank.title}</p>
                  <p className="mt-1 text-[10px] font-medium text-[#8B90AA]">{rank.minLevel === rank.maxLevel ? "Level 100" : `Levels ${rank.minLevel}–${rank.maxLevel}`}</p>
                  <span className={`mt-2 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase ${earned ? "bg-[#50E5A8]/15 text-[#50E5A8]" : "bg-[#22263C] text-[#8B90AA]"}`}>
                    {earned ? "Earned" : "Locked"}
                  </span>
                </article>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="mastery-heading">
          <div className="mb-3 flex items-end justify-between gap-2">
            <div>
              <h2 id="mastery-heading" className="text-[24px] font-extrabold text-ink">Language mastery</h2>
              <p className="mt-1 text-sm text-[#B9BDD4]">Complete 100 verified tasks in a language to unlock its mastery badge.</p>
            </div>
            <span className="text-xs font-semibold text-[#8B90AA]">{completedMastery} of {ALL_TRACKS.length}</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {mastery.map(({ track, wins: done, done: mastered }) => (
              <article key={track} className={`hunter-card flex items-center gap-3 p-3 ${mastered ? "border-[#50E5A8]/35" : ""}`}>
                <LanguageIcon track={track} size={38} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-ink">{TRACK_LABELS[track]}</p>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#0D101E]">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#50E5A8] to-[#62F4D4]" style={{ width: `${done}%` }} />
                  </div>
                  <p className="mt-1 text-[11px] font-medium text-[#8B90AA]">{done}/100 {mastered ? "· Mastered" : "tasks"}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
