/** Lightweight level math shared by the progress provider and the RPG. */
export function rpgLevel(xp: number): number {
  return Math.max(1, 1 + Math.floor(Math.max(0, xp) / 250));
}

export function xpForLevel(level: number): number {
  return Math.max(0, level - 1) * 250;
}
