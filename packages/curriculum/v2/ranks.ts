import { RANK_BADGES } from "@/packages/shared/assets";

export type RankId = "E" | "D" | "C" | "B" | "A" | "S" | "SS" | "SSS" | "MAX";

export type RankDefinition = {
  rank: RankId;
  minLevel: number;
  maxLevel: number;
  title: string;
  color: string;
  badgeFile: string;
  badgePng: string;
  badgeWebp: string;
};

export const RANKS: RankDefinition[] = [
  { rank: "E", minLevel: 1, maxLevel: 9, title: "Beginner Hunter", color: "#A3B5CA", badgeFile: RANK_BADGES.E.file, badgePng: RANK_BADGES.E.png, badgeWebp: RANK_BADGES.E.webp },
  { rank: "D", minLevel: 10, maxLevel: 19, title: "Rising Hunter", color: "#EF965C", badgeFile: RANK_BADGES.D.file, badgePng: RANK_BADGES.D.png, badgeWebp: RANK_BADGES.D.webp },
  { rank: "C", minLevel: 20, maxLevel: 34, title: "Skilled Hunter", color: "#4EEAB1", badgeFile: RANK_BADGES.C.file, badgePng: RANK_BADGES.C.png, badgeWebp: RANK_BADGES.C.webp },
  { rank: "B", minLevel: 35, maxLevel: 49, title: "Elite Hunter", color: "#56BCFF", badgeFile: RANK_BADGES.B.file, badgePng: RANK_BADGES.B.png, badgeWebp: RANK_BADGES.B.webp },
  { rank: "A", minLevel: 50, maxLevel: 64, title: "Master Hunter", color: "#BE83FF", badgeFile: RANK_BADGES.A.file, badgePng: RANK_BADGES.A.png, badgeWebp: RANK_BADGES.A.webp },
  { rank: "S", minLevel: 65, maxLevel: 79, title: "Legendary Hunter", color: "#FFD24D", badgeFile: RANK_BADGES.S.file, badgePng: RANK_BADGES.S.png, badgeWebp: RANK_BADGES.S.webp },
  { rank: "SS", minLevel: 80, maxLevel: 89, title: "Supreme Hunter", color: "#FF556E", badgeFile: RANK_BADGES.SS.file, badgePng: RANK_BADGES.SS.png, badgeWebp: RANK_BADGES.SS.webp },
  { rank: "SSS", minLevel: 90, maxLevel: 99, title: "Mythic Hunter", color: "#69F4FF", badgeFile: RANK_BADGES.SSS.file, badgePng: RANK_BADGES.SSS.png, badgeWebp: RANK_BADGES.SSS.webp },
  { rank: "MAX", minLevel: 100, maxLevel: 100, title: "Shadow Monarch", color: "#FFE68D", badgeFile: RANK_BADGES.MAX.file, badgePng: RANK_BADGES.MAX.png, badgeWebp: RANK_BADGES.MAX.webp },
];

export type RankBand = RankId;

export function rankDefinitionForLevel(level: number): RankDefinition {
  if (level >= 100) return RANKS[RANKS.length - 1];
  if (level <= 0) return RANKS[0];
  return RANKS.find((item) => level >= item.minLevel && level <= item.maxLevel) ?? RANKS[0];
}

export function rankForLevel(level: number): RankBand {
  return rankDefinitionForLevel(level).rank;
}

export function rankTitleForLevel(level: number): string {
  return rankDefinitionForLevel(level).title;
}

export function nextRankForLevel(level: number): { current: RankDefinition; next: RankDefinition | null; levelsRemaining: number } {
  const current = rankDefinitionForLevel(level);
  const index = RANKS.findIndex((item) => item.rank === current.rank);
  const next = RANKS[index + 1] ?? null;
  return { current, next, levelsRemaining: next ? Math.max(0, next.minLevel - Math.max(0, level)) : 0 };
}
