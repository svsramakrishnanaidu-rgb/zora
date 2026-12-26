"use client";

import { PencilSimple } from "@phosphor-icons/react";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { ProfileBanner } from "@/frontend/components/profile/ProfileBanner";
import { ProfileAvatar } from "@/frontend/components/profile/ProfileAvatar";
import { openProfileCustomizer } from "@/frontend/components/profile/openCustomizer";
import { HunterRankBadge } from "@/frontend/components/hunter/HunterRankBadge";
import { levelInfo } from "@/packages/curriculum/v2/engine";
import { rankDefinitionForLevel } from "@/packages/curriculum/v2/ranks";
import { XP_PER_LEVEL } from "@/packages/curriculum/v2/engine";

export function HunterBanner() {
  const { progress } = useProgress();
  const info = levelInfo(progress.v2);
  const rankDef = rankDefinitionForLevel(info.level);
  const currentXp = info.level >= 100 ? XP_PER_LEVEL : Math.max(0, Math.min(XP_PER_LEVEL, XP_PER_LEVEL - info.nextLevelXp));
  const pct = info.level >= 100 ? 100 : Math.round((currentXp / XP_PER_LEVEL) * 100);
  // Decorative level milestone art; the real level and XP above stay authoritative.
  const milestone = Math.min(100, Math.max(10, Math.ceil(info.level / 10) * 10));
  const milestoneArt = `/assets/zora/Badges/level-${String(milestone).padStart(3, "0")}.svg`;

  return (
    <section
      className="zora-hero relative isolate min-h-[330px] overflow-hidden rounded-[20px] border sm:min-h-[350px]"
      aria-labelledby="hunter-profile-heading"
    >
      <ProfileBanner />
      <span aria-hidden="true" className="zora-hero-milestone hidden sm:block" style={{ backgroundImage: `url("${milestoneArt}")` }} />
      <button
        type="button"
        onClick={openProfileCustomizer}
        className="zora-hero-edit absolute top-4 right-4 z-20 inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold backdrop-blur transition focus-visible:opacity-100"
        aria-label="Edit profile banner and avatar"
      >
        <PencilSimple size={14} /> Edit banner
      </button>

      <div className="relative z-10 flex h-full min-h-[330px] flex-col justify-between p-5 sm:min-h-[350px] sm:p-8">
        <div className="max-w-[58%] sm:max-w-[52%]">
          <p className="text-[11px] font-bold tracking-[0.22em] text-[#45E8F2] uppercase">Hunter profile</p>
          <h1 id="hunter-profile-heading" className="mt-1.5 font-display text-[32px] leading-[1.02] font-extrabold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)] sm:text-[42px] lg:text-[46px]">
            Welcome back,<br />{progress.name || "Hunter"}
          </h1>
        </div>

        <div className="mt-5 max-w-[420px]">
          <div className="flex items-center gap-4">
            <HunterRankBadge level={info.level} size={86} />
            <div className="min-w-0">
              <p className="text-[22px] leading-tight font-extrabold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]">Level {info.level}</p>
              <p className="mt-0.5 text-sm font-bold" style={{ color: rankDef.color }}>
                Rank {info.rank} · <span className="text-white/85">{rankDef.title}</span>
              </p>
            </div>
          </div>

          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between gap-3 text-xs font-semibold text-white/90">
              <span>Level progress</span>
              <span>
                {currentXp} / {XP_PER_LEVEL} XP
              </span>
            </div>
            <div
              className="zora-hero-progress h-3 w-full overflow-hidden rounded-full ring-1 ring-white/10"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={XP_PER_LEVEL}
              aria-valuenow={currentXp}
              aria-label={`Level ${info.level} progress: ${currentXp} of ${XP_PER_LEVEL} XP`}
            >
              <div
                className="zora-hero-progress-fill h-full rounded-full transition-[width] duration-700 ease-out"
                style={{ width: `${Math.max(2, pct)}%` }}
              />
            </div>
            <p className="mt-2 text-xs font-medium text-white/80 drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
              {info.level >= 100 ? "Maximum Hunter level reached." : `${info.toNextLevel} task${info.toNextLevel === 1 ? "" : "s"} to Level ${info.level + 1}`}
            </p>
          </div>
        </div>
      </div>

      <div className="absolute right-4 bottom-4 z-10 hidden items-end gap-2 sm:flex">
        <ProfileAvatar size={46} ring={false} className="border border-white/25 shadow-lg" />
      </div>
    </section>
  );
}
