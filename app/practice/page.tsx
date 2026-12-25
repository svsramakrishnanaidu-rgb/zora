"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CheckCircle, Flask, Lock } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Button, Panel } from "@/frontend/components/ui";
import {
  REQUIRED_CORE_TOTAL,
  REQUIRED_LAB_TOTAL,
  REQUIRED_TRACKS,
  TOTAL_LEARN_TASKS,
  TRACK_LABELS,
  TASKS_PER_TRACK,
  currentLabNumber,
  currentTaskNumber,
  isLabComplete,
  isLabUnlocked,
  labIdFor,
  nextStep,
  practiceUnlocked,
  taskIdFor,
  trackWins,
} from "@/packages/curriculum/v2/engine";
import { LanguageIcon } from "@/frontend/components/LanguageIcon";

type Summary = {
  projects: {
    id: string;
    slug: string;
    title: string;
    goal: string;
    order: number;
    features: {
      id: string;
      feature: string;
      route: string;
      rule: string;
      inputs: { name: string; min: number; max: number }[];
      cases: { input: string; expected: string | number }[];
      labIds: string[];
    }[];
  }[];
};

type LevelFilter = "all" | "beginner" | "intermediate" | "advanced";

const LEVELS: Record<Exclude<LevelFilter, "all">, { label: string; min: number; max: number }> = {
  beginner: { label: "Beginner", min: 1, max: 4 },
  intermediate: { label: "Intermediate", min: 5, max: 7 },
  advanced: { label: "Advanced", min: 8, max: 10 },
};

function levelForOrder(order: number): Exclude<LevelFilter, "all"> {
  if (order <= 4) return "beginner";
  if (order <= 7) return "intermediate";
  return "advanced";
}

export default function PracticePage() {
  const { progress, ready } = useProgress();
  const v2 = progress.v2;
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<LevelFilter>("all");

  useEffect(() => {
    let alive = true;
    fetch("/api/curriculum/summary", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("The practice catalog could not be loaded."))))
      .then((data: Summary) => {
        if (alive) setSummary(data);
      })
      .catch((err: Error) => {
        if (alive) setError(err.message);
      });
    return () => {
      alive = false;
    };
  }, []);

  const unlocked = practiceUnlocked(v2);
  const next = nextStep(v2);
  const currentLab = currentLabNumber(v2);
  const coreDone = REQUIRED_TRACKS.reduce((sum, t) => sum + trackWins(v2, t), 0);
  const labsDone = Array.from({ length: REQUIRED_LAB_TOTAL }, (_, i) => i + 1).filter((n) => isLabComplete(v2, n)).length;
  const labPct = Math.round((labsDone / REQUIRED_LAB_TOTAL) * 100);
  const corePct = Math.round((coreDone / REQUIRED_CORE_TOTAL) * 100);

  const projects = useMemo(
    () => (summary?.projects ?? []).filter((project) => filter === "all" || levelForOrder(project.order) === filter),
    [summary, filter],
  );

  return (
    <AppShell wide>
      <div className="space-y-5">
        <section className="hunter-card relative overflow-hidden p-5 sm:p-6">
          <div className="pointer-events-none absolute -top-20 -right-12 h-56 w-56 rounded-full bg-[#BB86FC]/10 blur-3xl" aria-hidden="true" />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-[11px] font-bold tracking-[0.2em] text-[#45E8F2] uppercase">Practical labs</p>
              <h1 className="mt-1 font-display text-[32px] leading-tight font-extrabold text-ink sm:text-[38px]">Build real projects</h1>
              <p className="mt-1 text-sm leading-6 text-[#B9BDD4]">
                Ten projects, five features each, ten verified steps per feature. Each lab gives 15 XP and runs real tests against your code.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="text-2xl font-extrabold text-ink">{labsDone}<span className="text-sm font-semibold text-[#8B90AA]"> / {REQUIRED_LAB_TOTAL}</span></p>
                <p className="text-xs font-semibold text-[#B9BDD4]">labs verified</p>
              </div>
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#BB86FC]/12 text-[#D9B8FF]">
                <Flask size={28} aria-hidden="true" />
              </span>
            </div>
          </div>

          <div className="relative mt-5 grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#2D314A] bg-[#101321] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-ink">Practice path</p>
                <Badge tone={unlocked ? "mint" : "neutral"}>{unlocked ? "Open" : "Locked"}</Badge>
              </div>
              <p className="mt-1 text-xs leading-5 text-[#B9BDD4]">
                {unlocked
                  ? `Open. ${labsDone} of ${REQUIRED_LAB_TOTAL} labs complete.`
                  : `Opens after all ${TOTAL_LEARN_TASKS.toLocaleString()} Learn tasks are complete. ${coreDone.toLocaleString()} of ${REQUIRED_CORE_TOTAL.toLocaleString()} done (${corePct}%).`}
              </p>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[#0D101E]">
                <div className="h-full rounded-full bg-gradient-to-r from-[#45E8F2] to-[#62F4D4] transition-[width] duration-500" style={{ width: `${unlocked ? labPct : corePct}%` }} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {unlocked ? (
                  <Link href={`/practice/${currentLab}`}>
                    <Button size="sm">
                      {isLabComplete(v2, currentLab) ? "Review labs" : `Continue at ${labIdFor(currentLab)}`} <ArrowRight size={14} aria-hidden="true" />
                    </Button>
                  </Link>
                ) : next.kind === "task" && next.track ? (
                  <Link href={`/learn/${next.track}`}>
                    <Button size="sm">Next missing step: {next.label}</Button>
                  </Link>
                ) : null}
                <span className="text-xs font-semibold text-[#8B90AA]">{labsDone} of {REQUIRED_LAB_TOTAL} labs won</span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#2D314A] bg-[#101321] p-4">
              <p className="text-sm font-bold text-ink">Language prerequisites</p>
              <p className="mt-1 text-xs text-[#B9BDD4]">All {REQUIRED_TRACKS.length} active languages must reach 100/100 Learn tasks.</p>
              <ul className="hunter-scroll mt-2 grid max-h-[150px] grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
                {REQUIRED_TRACKS.map((track) => {
                  const wins = trackWins(v2, track);
                  const done = wins === TASKS_PER_TRACK;
                  const missing = currentTaskNumber(v2, track);
                  return (
                    <li key={track}>
                      <Link
                        href={`/learn/${track}/${done ? 1 : missing}`}
                        className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-xs transition-colors ${
                          done ? "border-[#50E5A8]/25 bg-[#50E5A8]/5 text-[#7FF0C5]" : "border-[#2D314A] text-[#B9BDD4] hover:border-[#454961] hover:text-ink"
                        }`}
                        title={done ? `${TRACK_LABELS[track]} complete` : `${TRACK_LABELS[track]} next: ${taskIdFor(track, missing)}`}
                      >
                        <LanguageIcon track={track} size={22} />
                        <span className="min-w-0 flex-1 truncate font-semibold">{TRACK_LABELS[track]}</span>
                        <span className="font-mono text-[10px]">{wins}/100</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Lab difficulty filter">
            {(["all", "beginner", "intermediate", "advanced"] as const).map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={filter === item}
                onClick={() => setFilter(item)}
                className={`rounded-xl px-3.5 py-2 text-sm font-bold capitalize transition-colors ${
                  filter === item ? "bg-[#463462] text-ink" : "border border-[#454961] bg-[#191D30] text-[#B9BDD4] hover:text-ink"
                }`}
              >
                {item === "all" ? "All projects" : LEVELS[item].label}
              </button>
            ))}
          </div>
          <p className="text-xs font-semibold text-[#8B90AA]">
            {projects.length} project{projects.length === 1 ? "" : "s"} · {labsDone}/{REQUIRED_LAB_TOTAL} labs complete
          </p>
        </div>

        {error ? <Panel className="p-4 text-sm text-[#FF9AA9]">{error}</Panel> : null}
        {!ready || (!summary && !error) ? <Panel className="h-48 animate-pulse" aria-busy="true" /> : null}

        <div className="grid gap-4 xl:grid-cols-2">
          {ready &&
            projects.map((project) => {
              const level = levelForOrder(project.order);
              const allLabs = project.features.flatMap((feature) => feature.labIds);
              const doneCount = allLabs.filter((id) => isLabComplete(v2, Number(id.slice(4)))).length;
              const pct = allLabs.length ? Math.round((doneCount / allLabs.length) * 100) : 0;
              return (
                <section key={project.id} className="hunter-card flex flex-col p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-bold tracking-wider text-[#8B90AA]">{project.id}</p>
                      <h2 className="mt-0.5 text-xl font-extrabold text-ink">{project.title}</h2>
                      <p className="mt-0.5 text-xs leading-5 text-[#B9BDD4]">{project.goal}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={level === "beginner" ? "mint" : level === "intermediate" ? "electric" : "violet"}>{LEVELS[level].label}</Badge>
                      <Badge tone={doneCount === allLabs.length ? "mint" : "neutral"}>{doneCount}/{allLabs.length}</Badge>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#0D101E]">
                      <div className="h-full rounded-full bg-gradient-to-r from-[#9B6DFF] to-[#D9B8FF]" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-9 text-right text-xs font-bold text-[#D9B8FF]">{pct}%</span>
                  </div>

                  <div className="mt-4 grid gap-2.5">
                    {project.features.map((feature, index) => (
                      <div key={feature.id} className="rounded-xl border border-[#2D314A] bg-[#101321] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-bold text-ink">
                            <span className="mr-1 font-mono text-[11px] text-[#8B90AA]">{feature.id}</span>
                            {feature.feature}
                          </span>
                          {feature.route ? <span className="font-mono text-[10px] text-[#8B90AA]">{feature.route}</span> : null}
                        </div>
                        <p className="mt-1 text-xs leading-5 text-[#B9BDD4]">{feature.rule}</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {feature.labIds.map((id, index) => {
                            const labN = Number(id.slice(4));
                            const open = isLabUnlocked(v2, labN);
                            const done = isLabComplete(v2, labN);
                            return open ? (
                              <Link
                                key={id}
                                href={`/practice/${labN}`}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                                  done ? "border-[#50E5A8]/35 bg-[#50E5A8]/5 text-[#7FF0C5]" : "border-[#454961] text-[#B9BDD4] hover:border-[#BB86FC] hover:text-ink"
                                }`}
                                aria-label={`${done ? "Review" : "Open"} ${id}`}
                              >
                                {done ? <CheckCircle size={11} weight="fill" aria-hidden="true" /> : null}
                                {String(labN).padStart(3, "0")}
                              </Link>
                            ) : (
                              <span key={id} className="inline-flex items-center gap-1 rounded-lg border border-[#2D314A] px-2 py-1 font-mono text-[11px] text-[#6E7390]" title={unlocked ? "Finish the previous lab first" : "Finish all Learn tasks first"}>
                                <Lock size={10} aria-hidden="true" /> {String(labN).padStart(3, "0")}
                              </span>
                            );
                          })}
                          <span className="ml-auto text-[10px] font-semibold text-[#8B90AA]">Feature {index + 1} of {project.features.length}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
        </div>
      </div>
    </AppShell>
  );
}
