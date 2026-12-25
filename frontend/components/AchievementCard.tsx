"use client";

import { Trophy } from "@phosphor-icons/react";

export function AchievementCard({
  title,
  detail,
  unlocked,
  date,
  rarity = "Common",
}: {
  title: string;
  detail: string;
  unlocked: boolean;
  date?: string;
  rarity?: "Common" | "Rare" | "Epic" | "Legendary";
}) {
  const rarityColor = {
    Common: "#A3B5CA",
    Rare: "#56BCFF",
    Epic: "#BE83FF",
    Legendary: "#FFD24D",
  }[rarity];
  return (
    <article className={`hunter-card flex items-start gap-3 p-4 ${unlocked ? "" : "opacity-65"}`}>
      <span
        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl"
        style={{ background: `${rarityColor}1c`, color: unlocked ? rarityColor : "#8B90AA" }}
      >
        <Trophy size={22} weight={unlocked ? "fill" : "regular"} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-bold text-ink">{title}</h3>
          <span className="text-[10px] font-bold tracking-wider uppercase" style={{ color: rarityColor }}>
            {rarity}
          </span>
        </div>
        <p className="mt-1 text-xs leading-5 text-[#B9BDD4]">{detail}</p>
        <p className="mt-1 text-[11px] font-medium text-[#8B90AA]">
          {unlocked ? (date ? `Unlocked ${new Date(date).toLocaleDateString()}` : "Unlocked") : "Locked"}
        </p>
      </div>
    </article>
  );
}
