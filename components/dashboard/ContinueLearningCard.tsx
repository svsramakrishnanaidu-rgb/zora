"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, BookOpen } from "@phosphor-icons/react";
import { useProgress } from "@/components/ProgressProvider";
import { LanguageIcon } from "@/components/LanguageIcon";
import {
  ALL_TRACKS,
  RECOMMENDED_TRACKS,
  TASKS_PER_TRACK,
  TRACK_LABELS,
  currentTaskNumber,
  labIdFor,
  labIdFor as makeLabId,
  nextStep,
  taskNumber,
  taskTrack,
  trackWins,
} from "@/lib/curriculum/v2/engine";

export function ContinueLearningCard() {
  const { progress, ready } = useProgress();
  const v2 = progress.v2;
  const [title, setTitle] = useState<string | null>(null);

  const target = useMemo(() => {
    const last = v2.lastTask;
    if (last && !v2.completions[last]) {
      if (last.startsWith("LAB-")) {
        const n = Number(last.slice(4)) || 1;
        return { kind: "lab" as const, track: "LAB", n, href: `/practice/${n}`, label: labIdFor(n), wins: 0 };
      }
      const track = taskTrack(last);
      const n = taskNumber(last) || currentTaskNumber(v2, track);
      if (ALL_TRACKS.includes(track as (typeof ALL_TRACKS)[number])) {
        return {
          kind: "task" as const,
          track,
          n,
          href: `/learn/${track}/${n}`,
          label: last,
          wins: trackWins(v2, track),
        };
      }
    }
    const lastTrack = last && !last.startsWith("LAB-") ? taskTrack(last) : v2.activeTrack;
    if (lastTrack && ALL_TRACKS.includes(lastTrack as (typeof ALL_TRACKS)[number]) && trackWins(v2, lastTrack) < TASKS_PER_TRACK) {
      const n = currentTaskNumber(v2, lastTrack);
      return {
        kind: "task" as const,
        track: lastTrack,
        n,
        href: `/learn/${lastTrack}/${n}`,
        label: `${lastTrack}-${String(n).padStart(3, "0")}`,
        wins: trackWins(v2, lastTrack),
      };
    }
    const next = nextStep(v2);
    if (next.kind === "task" && next.track) {
      return {
        kind: "task" as const,
        track: next.track,
        n: next.n,
        href: `/learn/${next.track}/${next.n}`,
        label: `${next.track}-${String(next.n).padStart(3, "0")}`,
        wins: trackWins(v2, next.track),
      };
    }
    if (next.kind === "lab" && next.n) {
      return { kind: "lab" as const, track: "LAB", n: next.n, href: `/practice/${next.n}`, label: makeLabId(next.n), wins: 0 };
    }
    const fallbackTrack =
      v2.goal === "website"
        ? "HTML"
        : ALL_TRACKS.find((track) => trackWins(v2, track) < TASKS_PER_TRACK) ?? RECOMMENDED_TRACKS[0].track;
    const n = currentTaskNumber(v2, fallbackTrack) || 1;
    return {
      kind: "task" as const,
      track: fallbackTrack,
      n,
      href: `/learn/${fallbackTrack}/${n}`,
      label: `${fallbackTrack}-${String(n).padStart(3, "0")}`,
      wins: trackWins(v2, fallbackTrack),
    };
  }, [v2]);

  useEffect(() => {
    if (!ready || target.kind === "lab") {
      setTitle(target.kind === "lab" ? labIdFor(target.n) : null);
      return;
    }
    let alive = true;
    setTitle(null);
    fetch(`/api/curriculum/task?track=${encodeURIComponent(target.track)}&n=${target.n}`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { task?: { title?: string } } | null) => {
        if (alive) setTitle(data?.task?.title ?? null);
      })
      .catch(() => {
        if (alive) setTitle(null);
      });
    return () => {
      alive = false;
    };
  }, [ready, target]);

  if (!ready) return <div className="hunter-card h-[230px] animate-pulse" aria-busy="true" />;

  const hasProgress = Object.keys(v2.completions).length > 0;
  const pct = target.kind === "lab" ? 0 : Math.round((target.wins / TASKS_PER_TRACK) * 100);
  const displayTitle = title ?? (target.kind === "lab" ? `Practical lab ${target.n}` : "Your next task is ready");
  return (
    <section className="hunter-card flex flex-col justify-between p-5 sm:p-6" aria-labelledby="continue-learning-title">
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="continue-learning-title" className="text-[24px] leading-tight font-extrabold text-ink">
            Continue learning
          </h2>
          <span className="rounded-lg bg-[#463462] px-2.5 py-1 text-xs font-bold text-[#D9B8FF]">
            {target.kind === "lab" ? "Practice" : TRACK_LABELS[target.track] ?? target.track}
          </span>
        </div>
        <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-center">
          {target.kind === "lab" ? (
            <span className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl bg-[#463462] text-[#D9B8FF]">
              <BookOpen size={38} weight="duotone" aria-hidden="true" />
            </span>
          ) : (
            <LanguageIcon track={target.track} size={76} className="rounded-2xl" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold tracking-[0.16em] text-[#B9BDD4] uppercase">
              {target.kind === "lab"
                ? `LAB / ${target.n} OF 500`
                : `${String(TRACK_LABELS[target.track] ?? target.track).toUpperCase()} / TASK ${target.n} OF ${TASKS_PER_TRACK}`}
            </p>
            <h3 className="mt-1 truncate text-[21px] leading-snug font-extrabold text-ink">{displayTitle}</h3>
            {target.kind !== "lab" ? (
              <div className="mt-3 max-w-[360px]">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0D101E]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${TRACK_LABELS[target.track]} ${pct}% complete`}>
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#FF914D] to-[#FFC59C] transition-[width] duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="mt-2 text-xs font-medium text-[#B9BDD4]">{pct}% complete</p>
              </div>
            ) : (
              <p className="mt-2 text-xs font-medium text-[#B9BDD4]">Finish the lab and continue your practical path.</p>
            )}
          </div>
          <Link
            href={target.href}
            className="inline-flex h-12 shrink-0 items-center justify-center gap-2 self-start rounded-xl bg-[#BB86FC] px-6 text-sm font-extrabold text-[#17101F] transition-colors hover:bg-[#D9B8FF] sm:self-center"
          >
            {hasProgress ? "Resume task" : "Start learning"} <ArrowRight size={17} weight="bold" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
