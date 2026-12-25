"use client";

import { rankDefinitionForLevel } from "@/packages/curriculum/v2/ranks";
import { ZORA_ASSETS } from "@/packages/shared/assets";

export function HunterRankBadge({
  level,
  rank,
  size = 88,
  showTitle = false,
  className,
}: {
  level?: number;
  rank?: string;
  size?: number;
  showTitle?: boolean;
  className?: string;
}) {
  const def = level !== undefined ? rankDefinitionForLevel(level) : rankDefinitionForLevel(0);
  const selected = rank && rank !== def.rank ? { ...def, rank: rank as typeof def.rank } : def;
  return (
    <span className={`inline-flex items-center gap-3 ${className ?? ""}`}>
      <span
        className="relative inline-grid shrink-0 place-items-center rounded-2xl"
        style={{
          width: size,
          height: size,
          filter: `drop-shadow(0 8px 18px ${selected.color}55)`,
        }}
      >
        <img
          src={selected.badgeWebp}
          alt={`Rank ${selected.rank} badge: ${selected.title}`}
          width={size}
          height={size}
          className="h-full w-full object-contain"
          loading="eager"
          fetchPriority="low"
          decoding="async"
        />
      </span>
      {showTitle ? (
        <span className="min-w-0">
          <span className="block text-sm font-bold text-ink">Rank {selected.rank}</span>
          <span className="block text-xs font-medium" style={{ color: selected.color }}>
            {selected.title}
          </span>
        </span>
      ) : null}
    </span>
  );
}

export function RankACelebration({ className }: { className?: string }) {
  return (
    <img
      src={ZORA_ASSETS.rankACrystal.webp}
      alt="Rank A crystal celebration artwork"
      className={className}
      loading="lazy"
      decoding="async"
    />
  );
}
