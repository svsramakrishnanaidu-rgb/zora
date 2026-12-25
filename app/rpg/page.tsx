"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, CheckCircle, Lock, ShieldStar, Sparkle, Trophy } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Button, Panel } from "@/frontend/components/ui";
import { HunterRankBadge } from "@/frontend/components/hunter/HunterRankBadge";
import { ProfileAvatar } from "@/frontend/components/profile/ProfileAvatar";
import { ProfileBanner } from "@/frontend/components/profile/ProfileBanner";
import { openProfileCustomizer } from "@/frontend/components/profile/openCustomizer";
import { LanguageIcon } from "@/frontend/components/LanguageIcon";
import {
  ALL_TRACKS,
  LEVEL_SIZE,
  MAX_LEVEL,
  REQUIRED_CORE_TOTAL,
  REQUIRED_LAB_TOTAL,
  TASKS_PER_TRACK,
  TRACK_LABELS,
  levelInfo,
  requiredWins,
  trackWins,
  xpAvailable,
  xpEarned,
} from "@/packages/curriculum/v2/engine";
import { RANKS, nextRankForLevel, rankDefinitionForLevel } from "@/packages/curriculum/v2/ranks";
import { ZORA_ASSETS } from "@/packages/shared/assets";

export default function CharacterPage() {
  const { progress, ready } = useProgress();
  const [sync, setSync] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const v2 = progress.v2;
  const info = levelInfo(v2);
  const wins = requiredWins(v2);
  const xp = xpEarned(v2);
  const rankDef = rankDefinitionForLevel(info.level);
  const rankNext = nextRankForLevel(info.level);
  const mastered = useMemo(() => ALL_TRACKS.filter((track) => trackWins(v2, track) === TASKS_PER_TRACK), [v2]);
  const topTracks = useMemo(
    () =>
      [...ALL_TRACKS]
        .map((track) => ({ track, wins: trackWins(v2, track) }))
        .sort((a, b) => b.wins - a.wins)
        .slice(0, 4),
    [v2],
  );

  const claim = async () => {
    setBusy(true);
    setSync(null);
    try {
      const codes = Object.keys(progress.wins);
      let added = 0;
      let duplicates = 0;
      for (const code of codes) {
        const response = await fetch("/api/rpg/claim", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ kind: "quest", code }),
        });
        if (response.status === 401) {
          setSync("Sign in to store rewards on the server. Local progress is safe.");
          break;
        }
        const data = (await response.json().catch(() => ({}))) as { duplicate?: boolean; xp?: number };
        if (data.duplicate) duplicates += 1;
        else added += data.xp ?? 0;
      }
      setSync(`Server check done. ${added} XP added, ${duplicates} duplicate claim(s) refused.`);
    } catch {
      setSync("The server could not be reached. Nothing was lost on this device.");
    } finally {
      setBusy(false);
    }
  };

  if (!ready) {
    return (
      <AppShell wide>
        <div className="h-[70vh] animate-pulse rounded-2xl border border-[#2D314A] bg-[#191D30]" aria-busy="true" />
      </AppShell>
    );
  }

  return (
    <AppShell wide>
      <div className="space-y-5">
        <section className="relative isolate overflow-hidden rounded-[20px] border border-[#2D314A] bg-[#191D30]">
          <div className="absolute inset-0 opacity-70">
            <ProfileBanner />
          </div>
          <div className="relative z-10 flex flex-col gap-5 p-5 sm:flex-row sm:items-end sm:p-7">
            <ProfileAvatar size={154} className="shadow-[0_18px_50px_-18px_rgba(0,0,0,0.9)]" />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold tracking-[0.22em] text-[#45E8F2] uppercase">Hunter character</p>
              <h1 className="mt-1 font-display text-[34px] leading-tight font-extrabold text-white sm:text-[42px]">{progress.name || "Hunter"}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2.5">
                <HunterRankBadge level={info.level} size={62} />
                <div>
                  <p className="text-sm font-extrabold text-ink">
                    Level {info.level} <span className="text-[#8B90AA]">/ {MAX_LEVEL}</span>
                  </p>
                  <p className="text-xs font-bold" style={{ color: rankDef.color }}>
                    Rank {rankDef.rank} · {rankDef.title}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge tone="violet">XP earned {xp.toLocaleString()}</Badge>
                <Badge tone="electric">XP available {xpAvailable(v2).toLocaleString()}</Badge>
                <Badge tone="gold">{info.rank === "MAX" ? "Shadow Monarch" : `${info.toNextLevel} tasks to next level`}</Badge>
              </div>
            </div>
            <button
              type="button"
              onClick={openProfileCustomizer}
              className="self-start rounded-xl bg-[#BB86FC] px-4 py-2.5 text-sm font-extrabold text-[#1B1428] transition-colors hover:bg-[#D9B8FF] sm:self-end"
            >
              Customize profile
            </button>
          </div>
        </section>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <section className="hunter-card p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold tracking-[0.16em] text-[#45E8F2] uppercase">Current rank</p>
                <h2 className="mt-1 text-[24px] font-extrabold text-ink">{rankDef.title}</h2>
              </div>
              <Badge tone="violet">Rank {rankDef.rank}</Badge>
            </div>
            <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center">
              <HunterRankBadge level={info.level} size={104} />
              <div className="min-w-0 flex-1">
                <div className="mb-2 flex items-center justify-between text-xs font-bold text-[#B9BDD4]">
                  <span>Level {info.level}</span>
                  <span>{rankNext.next ? `Next: Rank ${rankNext.next.rank} at Level ${rankNext.next.minLevel}` : "Highest rank reached"}</span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-[#0D101E]" role="progressbar" aria-valuemin={0} aria-valuemax={LEVEL_SIZE} aria-valuenow={info.intoLevel} aria-label={`Level ${info.level} progress`}>
                  <div className="h-full rounded-full bg-gradient-to-r from-[#9B6DFF] to-[#D9B8FF] transition-[width] duration-500" style={{ width: `${Math.max(2, Math.min(100, (info.intoLevel / LEVEL_SIZE) * 100))}%` }} />
                </div>
                <p className="mt-2 text-xs font-medium text-[#B9BDD4]">
                  {info.intoLevel}/{LEVEL_SIZE} Learn tasks in this level · {info.toNextLevel} remaining · {xp.toLocaleString()} lifetime XP
                </p>
              </div>
              {info.level >= 50 && info.level <= 64 ? (
                <img src={ZORA_ASSETS.rankACrystal.webp} alt="Rank A celebration crystal" className="hidden h-24 w-24 object-contain lg:block" />
              ) : null}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Learn tasks", `${wins.core} / ${REQUIRED_CORE_TOTAL}`],
                ["Practice labs", `${wins.labs} / ${REQUIRED_LAB_TOTAL}`],
                ["Mastered", `${mastered.length} / ${ALL_TRACKS.length}`],
                ["Lifetime XP", xp.toLocaleString()],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-[#2D314A] bg-[#101321] p-3">
                  <p className="text-[11px] font-semibold text-[#8B90AA]">{label}</p>
                  <p className="mt-1 text-base font-extrabold text-ink">{value}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="hunter-card p-5">
            <p className="text-[11px] font-bold tracking-[0.16em] text-[#45E8F2] uppercase">Next rank</p>
            {rankNext.next ? (
              <>
                <div className="mt-4 flex items-center gap-4">
                  <HunterRankBadge level={rankNext.next.minLevel} size={90} />
                  <div>
                    <h2 className="text-[22px] font-extrabold text-ink">Rank {rankNext.next.rank}</h2>
                    <p className="text-sm font-bold" style={{ color: rankNext.next.color }}>{rankNext.next.title}</p>
                    <p className="mt-1 text-xs text-[#B9BDD4]">Unlocks automatically at Level {rankNext.next.minLevel}.</p>
                  </div>
                </div>
                <dl className="mt-4 space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#B9BDD4]">Levels remaining</dt>
                    <dd className="font-bold text-ink">{rankNext.levelsRemaining}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#B9BDD4]">Required tasks for Level {rankNext.next.minLevel}</dt>
                    <dd className="font-bold text-ink">{Math.max(0, LEVEL_SIZE * rankNext.next.minLevel - 2 - (wins.core + Math.max(0, wins.core - wins.core)))}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#B9BDD4]">XP needed</dt>
                    <dd className="font-bold text-ink">{Math.max(0, 150 * rankNext.next.minLevel - xp).toLocaleString()}</dd>
                  </div>
                </dl>
                <p className="mt-3 text-xs leading-5 text-[#8B90AA]">
                  Rank comes only from your verified Hunter level. Badges cannot be uploaded or chosen manually.
                </p>
              </>
            ) : (
              <>
                <div className="mt-4 flex items-center gap-4">
                  <HunterRankBadge level={100} size={92} />
                  <div>
                    <h2 className="text-[22px] font-extrabold text-ink">Shadow Monarch</h2>
                    <p className="text-sm font-bold text-[#FFE68D]">The highest Hunter rank.</p>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-5 text-[#8B90AA]">You reached Level 100. Final Dungeon eligibility still needs all 1,500 Learn tasks and 500 verified labs.</p>
              </>
            )}
          </section>
        </div>

        <section aria-labelledby="all-ranks-heading">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="all-ranks-heading" className="text-[24px] font-extrabold text-ink">All nine Hunter ranks</h2>
              <p className="mt-1 text-sm text-[#B9BDD4]">Earned automatically when your verified level crosses each threshold.</p>
            </div>
            <span className="text-xs font-semibold text-[#8B90AA]">Current rank: {rankDef.rank}</span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {RANKS.map((rank) => {
              const earned = info.level >= rank.minLevel;
              const current = info.level >= rank.minLevel && info.level <= rank.maxLevel;
              return (
                <article
                  key={rank.rank}
                  className={`hunter-card relative flex flex-col items-center p-4 text-center transition ${
                    current ? "border-[#BB86FC] shadow-[0_0_34px_-14px_rgba(187,134,252,0.8)]" : ""
                  } ${earned ? "" : "opacity-65"}`}
                  aria-label={`Rank ${rank.rank}, ${rank.title}, levels ${rank.minLevel} to ${rank.maxLevel}${current ? ", current rank" : earned ? ", earned" : ", locked"}`}
                >
                  <div className="relative">
                    <img
                      src={rank.badgeWebp}
                      alt={`Rank ${rank.rank} badge: ${rank.title}`}
                      className={`h-24 w-24 object-contain ${earned ? "" : "grayscale"}`}
                      loading="lazy"
                      decoding="async"
                    />
                    {!earned ? (
                      <span className="absolute right-0 bottom-0 grid h-7 w-7 place-items-center rounded-full border border-[#454961] bg-[#101321] text-[#8B90AA]">
                        <Lock size={13} aria-hidden="true" />
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-base font-extrabold" style={{ color: rank.color }}>Rank {rank.rank}</p>
                  <p className="text-xs font-bold text-ink">{rank.title}</p>
                  <p className="mt-1 text-[11px] font-medium text-[#8B90AA]">
                    {rank.minLevel === rank.maxLevel ? `Level ${rank.minLevel}` : `Levels ${rank.minLevel}–${rank.maxLevel}`}
                  </p>
                  <span className={`mt-2 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${current ? "bg-[#BB86FC] text-[#1B1428]" : earned ? "bg-[#50E5A8]/15 text-[#50E5A8]" : "bg-[#22263C] text-[#8B90AA]"}`}>
                    {current ? "Current" : earned ? "Earned" : "Locked"}
                  </span>
                </article>
              );
            })}
          </div>
        </section>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <section className="hunter-card p-5">
            <h2 className="text-[22px] font-extrabold text-ink">Rank progression timeline</h2>
            <ol className="mt-4 space-y-0">
              {RANKS.map((rank, index) => {
                const reached = info.level >= rank.minLevel;
                const current = info.level >= rank.minLevel && info.level <= rank.maxLevel;
                return (
                  <li key={rank.rank} className="relative flex gap-3 pb-4 last:pb-0">
                    {index < RANKS.length - 1 ? (
                      <span className={`absolute top-9 left-[19px] h-[calc(100%-24px)] w-0.5 ${reached ? "bg-[#BB86FC]/60" : "bg-[#2D314A]"}`} aria-hidden="true" />
                    ) : null}
                    <span className={`relative z-10 grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${current ? "border-[#BB86FC] bg-[#463462]" : reached ? "border-[#50E5A8]/40 bg-[#50E5A8]/10" : "border-[#2D314A] bg-[#101321]"}`}>
                      {reached ? <CheckCircle size={18} weight="fill" className={current ? "text-[#D9B8FF]" : "text-[#50E5A8]"} aria-hidden="true" /> : <Lock size={16} className="text-[#8B90AA]" aria-hidden="true" />}
                    </span>
                    <span className="min-w-0 flex-1 pt-0.5">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-ink">Rank {rank.rank} · {rank.title}</span>
                        {current ? <Badge tone="violet">Current</Badge> : reached ? <Badge tone="mint">Earned</Badge> : null}
                      </span>
                      <span className="mt-0.5 block text-xs text-[#B9BDD4]">
                        {rank.minLevel === rank.maxLevel ? "Level 100" : `Levels ${rank.minLevel}–${rank.maxLevel}`}
                        {!reached ? ` · ${Math.max(0, rank.minLevel - info.level)} level(s) away` : ""}
                      </span>
                    </span>
                    <img src={rank.badgeWebp} alt="" className={`h-9 w-9 shrink-0 object-contain ${reached ? "" : "opacity-40 grayscale"}`} loading="lazy" aria-hidden="true" />
                  </li>
                );
              })}
            </ol>
          </section>

          <div className="space-y-4">
            <section className="hunter-card p-5">
              <h2 className="text-[22px] font-extrabold text-ink">Real earned progress</h2>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {topTracks.map(({ track, wins: trackDone }) => (
                  <div key={track} className="flex items-center gap-2.5 rounded-xl border border-[#2D314A] bg-[#101321] p-2.5">
                    <LanguageIcon track={track} size={34} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-ink">{TRACK_LABELS[track]}</p>
                      <p className="text-[11px] text-[#8B90AA]">{trackDone}/{TASKS_PER_TRACK} complete</p>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs leading-5 text-[#8B90AA]">
                These numbers come from verified completions only. Your archived PL/SQL and T-SQL history stays saved separately and does not block progression.
              </p>
            </section>

            <section className="hunter-card p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[18px] font-extrabold text-ink">Account rewards</h2>
                <Badge tone="mint"><Trophy size={12} aria-hidden="true" /> Verified only</Badge>
              </div>
              <p className="mt-1 text-xs leading-5 text-[#B9BDD4]">
                Duplicate quest rewards are refused by the server. XP cannot be granted from the interface.
              </p>
              <Button className="mt-3" size="sm" variant="secondary" onClick={claim} disabled={busy}>
                <ShieldStar size={14} aria-hidden="true" /> {busy ? "Checking server…" : "Sync rewards to server"}
              </Button>
              {sync ? <p className="mt-2 text-xs text-[#8B90AA]">{sync}</p> : null}
            </section>

            <section className="hunter-card p-5">
              <h2 className="text-[18px] font-extrabold text-ink">Hunter paths</h2>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {[
                  { href: "/quests", label: "Quest log", detail: "Daily and weekly quests" },
                  { href: "/arena", label: "Arena", detail: "Real matches" },
                  { href: "/story", label: "Story", detail: "Campaign chapters" },
                  { href: "/boss", label: "Boss battles", detail: "Chapter trials" },
                ].map((item) => (
                  <Link key={item.href} href={item.href} className="rounded-xl border border-[#2D314A] bg-[#101321] p-3 transition-colors hover:border-[#BB86FC]/60 hover:bg-[#22263C]">
                    <p className="flex items-center justify-between gap-2 text-sm font-bold text-ink">
                      {item.label} <ArrowRight size={13} className="text-[#BB86FC]" aria-hidden="true" />
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#8B90AA]">{item.detail}</p>
                  </Link>
                ))}
              </div>
            </section>
          </div>
        </div>

        <Panel className="flex flex-wrap items-center justify-between gap-3 border-[#2D314A] p-4">
          <div className="flex items-center gap-2 text-sm text-[#B9BDD4]">
            <Sparkle size={16} className="text-[#45E8F2]" aria-hidden="true" /> Profile pictures and banners are free to customize at any level. Rank badges stay automatic.
          </div>
          <button type="button" onClick={openProfileCustomizer} className="text-sm font-bold text-[#BB86FC] hover:text-[#D9B8FF]">
            Edit appearance
          </button>
        </Panel>
      </div>
    </AppShell>
  );
}
