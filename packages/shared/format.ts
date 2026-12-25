/** Shared percent formatter. Ratios are 0 to 1, so 0.5555 shows as 56%. */
export function formatPercent(ratio: number, digits = 0): string {
  if (!Number.isFinite(ratio)) return `${(0).toFixed(digits)}%`;
  const clamped = Math.max(0, Math.min(1, ratio));
  return `${(clamped * 100).toFixed(digits)}%`;
}
