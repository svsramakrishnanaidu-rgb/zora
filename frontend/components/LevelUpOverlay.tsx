"use client";

import { useEffect, useState } from "react";
import { HunterRankBadge } from "@/frontend/components/hunter/HunterRankBadge";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { rankDefinitionForLevel } from "@/packages/curriculum/v2/ranks";
import { ZORA_ASSETS } from "@/packages/shared/assets";

type HunterUpDetail = { previousLevel: number; previousRank: string; level: number; rank: string };

export function LevelUpOverlay() {
  const { progress } = useProgress();
  const [detail, setDetail] = useState<HunterUpDetail | null>(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let timer = 0;
    const onUp = (event: Event) => {
      const data = (event as CustomEvent<HunterUpDetail>).detail;
      if (!data) return;
      if (progress.settings.reducedMotion) return;
      setLeaving(false);
      setDetail(data);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => dismiss(), 2700);
    };
    const dismiss = () => {
      setLeaving(true);
      window.setTimeout(() => setDetail(null), 260);
    };
    window.addEventListener("zora:hunter-up", onUp);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("zora:hunter-up", onUp);
    };
  }, [progress.settings.reducedMotion]);

  if (!detail) return null;
  const promoted = detail.previousRank !== detail.rank;
  const rank = rankDefinitionForLevel(detail.level);
  return (
    <div className={`fixed inset-0 z-[90] grid place-items-center bg-[#0D101E]/80 p-4 backdrop-blur-sm transition-opacity duration-200 ${leaving ? "opacity-0" : "opacity-100"}`} role="status" aria-live="polite">
      <div className="relative w-full max-w-md overflow-hidden rounded-[24px] border border-[#BB86FC]/50 bg-[#191D30] px-6 py-8 text-center shadow-[0_0_80px_-20px_rgba(187,134,252,0.8)]">
        {promoted ? (
          <img src={ZORA_ASSETS.rankACrystal.webp} alt="" className="pointer-events-none absolute -right-8 -bottom-8 h-40 w-40 object-contain opacity-25" aria-hidden="true" />
        ) : null}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#BB86FC]/25 to-transparent" aria-hidden="true" />
        <div className="relative">
          {promoted ? <HunterRankBadge level={detail.level} size={120} className="justify-center" /> : null}
          <p className="text-[11px] font-bold tracking-[0.24em] text-[#45E8F2] uppercase">{promoted ? "Rank up" : "Level up"}</p>
          <h2 className="mt-1 font-display text-4xl font-extrabold text-ink">{promoted ? `Rank ${detail.rank}` : "LEVEL UP"}</h2>
          <p className="mt-2 text-sm font-semibold text-[#D9B8FF]">
            {promoted ? rank.title : `Level ${detail.previousLevel} → Level ${detail.level}`}
          </p>
          {promoted ? <p className="mt-1 text-xs text-[#B9BDD4]">Level {detail.level} · Rank {detail.rank} · {rank.title}</p> : null}
          <button
            type="button"
            onClick={() => setDetail(null)}
            className="mt-5 rounded-xl border border-[#454961] bg-[#22263C] px-4 py-2 text-xs font-bold text-[#B9BDD4] hover:text-ink"
          >
            Skip animation
          </button>
        </div>
      </div>
    </div>
  );
}
