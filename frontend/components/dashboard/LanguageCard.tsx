"use client";

import Link from "next/link";
import { LanguageIcon } from "@/frontend/components/LanguageIcon";
import { TASKS_PER_TRACK, TRACK_LABELS } from "@/packages/curriculum/v2/engine";

export function LanguageCard({
  track,
  wins,
  percent,
}: {
  track: string;
  wins: number;
  percent: number;
}) {
  const mastered = wins >= TASKS_PER_TRACK;
  return (
    <Link
      href={`/learn/${track}`}
      className="hunter-card group flex min-w-0 w-full items-center gap-2.5 px-3 py-4 hover:-translate-y-0.5 sm:gap-3 sm:px-4"
      aria-label={`${TRACK_LABELS[track] ?? track}: ${wins} of ${TASKS_PER_TRACK} tasks complete, ${percent}%`}
    >
      <LanguageIcon track={track} size={42} />
      <span className="min-w-0">
        <span className="block truncate text-[15px] font-bold text-ink">{TRACK_LABELS[track] ?? track}</span>
        <span className="mt-0.5 block text-xs font-medium text-[#B9BDD4]">
          {mastered ? "Mastered" : wins === 0 ? "Not started" : `${percent}% complete`}
        </span>
      </span>
    </Link>
  );
}
