"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowClockwise,
  ArrowRight,
  CheckCircle,
  Clock,
  Flask,
  LockSimple,
  Play,
  Trophy,
} from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { Breadcrumbs } from "@/frontend/components/Breadcrumbs";
import { Badge, Button, Panel } from "@/frontend/components/ui";
import { LanguageIcon } from "@/frontend/components/LanguageIcon";
import { useProgress } from "@/frontend/components/ProgressProvider";
import {
  ALL_TRACKS,
  DSA_TRACKS,
  FULLSTACK_TRACKS,
  REQUIRED_CORE_TOTAL,
  REQUIRED_LAB_TOTAL,
  TASKS_PER_TRACK,
  TOTAL_LEARN_TASKS,
  TRACK_LABELS,
  badgeLabel,
  currentLabNumber,
  currentTaskNumber,
  finalDungeonUnlocked,
  levelInfo,
  nextStep,
  practiceUnlocked,
  rankTitleForLevel,
  taskIdFor,
  trackWins,
  xpAvailable,
  xpEarned,
} from "@/packages/curriculum/v2/engine";

type PathFilter = "all" | "dsa" | "fullstack";
type MilestoneStatus = "completed" | "in-progress" | "locked";

const FILTERS: { id: PathFilter; label: string }[] = [
  { id: "all", label: "All languages" },
  { id: "dsa", label: "DSA" },
  { id: "fullstack", label: "Full stack" },
];

const TRACK_FOCUS: Record<string, string> = {
  C: "Own the memory behind an algorithm.",
  CPP: "Build fast programs with the C++ library.",
  JAVA: "Grow with a typed language and its tools.",
  PY: "Learn DSA and backend logic in Python.",
  HTML: "Structure web pages with real semantics.",
  CSS: "Control layout, spacing and responsive design.",
  JS: "Add browser interaction and logic.",
  TS: "Add types to JavaScript programs.",
  PHP: "Build dynamic server pages.",
  CS: "Write typed programs for the .NET platform.",
  RB: "Build with a clear, friendly scripting language.",
  GO: "Write simple, fast services.",
  RS: "Build safe, fast systems code.",
  KT: "Create modern JVM and Android apps.",
  SQL: "Query and shape data in relational tables.",
};

const TRACK_PATH: Record<string, "DSA" | "Full stack"> = Object.fromEntries(
  ALL_TRACKS.map((track) => [
    track,
    (DSA_TRACKS as readonly string[]).includes(track) ? "DSA" : "Full stack",
  ]),
);

const PROGRESS_TONES = {
  violet: "bg-gradient-to-r from-[#7021B8] to-[#C026FF]",
  sky: "bg-gradient-to-r from-[#0EA5E9] to-[#38BDF8]",
  burgundy: "bg-gradient-to-r from-[#800020] to-[#C20838]",
} as const;

function StatusBadge({ status }: { status: MilestoneStatus }) {
  if (status === "completed") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#9333EA]/70 bg-[#2A1640] px-2.5 py-1 text-xs font-bold text-[#E9D5FF]">
        <CheckCircle size={13} weight="fill" aria-hidden="true" />
        Completed
      </span>
    );
  }
  if (status === "in-progress") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#38BDF8]/70 bg-[#082839] px-2.5 py-1 text-xs font-bold text-[#BAE6FD]">
        <Clock size={13} weight="bold" aria-hidden="true" />
        In Progress
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#800020] bg-[#3A0712] px-2.5 py-1 text-xs font-bold text-[#FFD1DA]">
      <LockSimple size={13} weight="bold" aria-hidden="true" />
      Locked
    </span>
  );
}

function MilestoneNode({ status, children }: { status: MilestoneStatus; children: ReactNode }) {
  const tone =
    status === "completed"
      ? "border-[#9333EA] bg-[#2A1640] text-[#E9D5FF]"
      : status === "in-progress"
        ? "border-[#38BDF8] bg-[#082839] text-[#BAE6FD]"
        : "border-[#800020] bg-[#3A0712] text-[#FFD1DA]";
  return (
    <span
      aria-hidden="true"
      className={`absolute top-5 left-0 z-10 grid h-9 w-9 place-items-center rounded-full border-2 ${tone}`}
    >
      {children}
    </span>
  );
}

function ProgressRow({
  label,
  percent,
  tone,
}: {
  label: string;
  percent: number;
  tone: keyof typeof PROGRESS_TONES;
}) {
  const safePercent = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className="mt-2 max-w-xl">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs font-semibold text-[#D8D2E8]">
        <span>{label}</span>
        <span>{safePercent}%</span>
      </div>
      <div
        className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#0B0710] ring-1 ring-[#3D2548]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={safePercent}
        aria-label={`${label} (${safePercent}%)`}
      >
        <div className={`h-full rounded-full ${PROGRESS_TONES[tone]}`} style={{ width: `${safePercent}%` }} />
      </div>
    </div>
  );
}

function MilestoneCard({
  id,
  status,
  title,
  tag,
  current = false,
  description,
  progress,
  unlockText,
  action,
}: {
  id: string;
  status: MilestoneStatus;
  title: string;
  tag?: string;
  current?: boolean;
  description?: string;
  progress?: { label: string; percent: number; tone: keyof typeof PROGRESS_TONES }[];
  unlockText?: string;
  action?: ReactNode;
}) {
  const cardTone =
    status === "completed"
      ? "border-[#9333EA]/55 bg-[#1C1128]"
      : status === "in-progress"
        ? "border-[#38BDF8]/45 bg-[#17101F]"
        : "border-[#800020]/70 bg-[#190D14]";
  return (
    <article
      aria-labelledby={id}
      className={`rounded-2xl border ${cardTone} p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] sm:p-5`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id={id} className="text-lg font-extrabold break-words text-white">
              {title}
            </h3>
            {tag ? (
              <span className="rounded-full border border-[#74428C]/70 bg-[#24132D] px-2 py-0.5 text-[11px] font-semibold text-[#D9B8FF]">
                {tag}
              </span>
            ) : null}
            <StatusBadge status={status} />
            {current ? <Badge tone="electric">Current stage</Badge> : null}
          </div>
          {description ? (
            <p className="mt-1.5 text-sm leading-6 break-words text-[#C9C3D9]">{description}</p>
          ) : null}
          {progress?.map((row) => (
            <ProgressRow key={row.label} label={row.label} percent={row.percent} tone={row.tone} />
          ))}
          {unlockText ? (
            <p className="mt-3 flex items-start gap-1.5 text-xs leading-5 text-[#FFD1DA]">
              <LockSimple size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{unlockText}</span>
            </p>
          ) : null}
        </div>
        {action ? (
          <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:items-end">{action}</div>
        ) : null}
      </div>
    </article>
  );
}

const ACTION_LINK =
  "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#38BDF8]/60 bg-[#082839] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#0B3A52] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] sm:w-auto";
const REVIEW_LINK =
  "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#9333EA]/70 bg-[#2A1640] px-4 py-2 text-sm font-bold text-[#F3E8FF] transition-colors hover:bg-[#3A1F5C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C026FF] sm:w-auto";
const CONTINUE_LINK =
  "inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-[#C20838] bg-[#800020] px-6 py-3 text-sm font-extrabold text-white shadow-[0_10px_28px_-14px_rgba(128,0,32,0.95)] transition-colors hover:bg-[#9C0628] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] sm:w-auto";

function PageHeading() {
  return (
    <>
      <Breadcrumbs items={[{ label: "Roadmap" }]} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold tracking-[0.2em] text-[#38BDF8] uppercase">Your learning path</p>
          <h1 className="heading-4 mt-1">Roadmap</h1>
          <p className="body-6 mt-1 max-w-[680px] text-muted">
            Follow the active curriculum from your next task to your final project. Task 001 is open in every
            language, and the next task opens after the previous one is complete.
          </p>
        </div>
      </div>
    </>
  );
}

function LoadingState() {
  return (
    <AppShell wide>
      <PageHeading />
      <Panel className="mt-5 p-5" aria-busy="true" role="status">
        <p className="text-sm font-semibold text-white">Loading your learning path…</p>
        <p className="mt-1 text-xs text-[#C9C3D9]">Waiting for your saved progress before showing any progress.</p>
        <div className="mt-4 space-y-3" aria-hidden="true">
          <div className="h-24 w-full animate-pulse rounded-xl bg-[#24132D]" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="h-20 animate-pulse rounded-xl bg-[#24132D]" />
            ))}
          </div>
          <div className="h-32 w-full animate-pulse rounded-xl bg-[#24132D]" />
        </div>
      </Panel>
    </AppShell>
  );
}

export default function RoadmapPage() {
  const { progress, ready, accountSync, accountSyncError } = useProgress();
  const v2 = progress.v2;
  const [filter, setFilter] = useState<PathFilter>("all");
  const [nextTask, setNextTask] = useState<{
    taskId: string;
    title: string | null;
    unit: string | null;
  } | null>(null);

  const info = useMemo(() => levelInfo(v2), [v2]);
  const next = useMemo(() => nextStep(v2), [v2]);
  const currentTrack = next.kind === "task" && next.track ? next.track : null;
  const currentTaskId =
    next.kind === "task" && next.track && next.n ? taskIdFor(next.track, next.n) : null;

  useEffect(() => {
    if (!ready || accountSyncError || next.kind !== "task" || !next.track || !next.n) {
      setNextTask(null);
      return;
    }
    const taskId = taskIdFor(next.track, next.n);
    let alive = true;
    setNextTask(null);
    fetch(`/api/curriculum/task?track=${encodeURIComponent(next.track)}&n=${next.n}`, {
      cache: "no-store",
    })
      .then((response) => (response.ok ? response.json() : null))
      .then(
        (data: { task?: { title?: string }; unit?: { number?: number; title?: string } } | null) => {
          if (!alive) return;
          setNextTask({
            taskId,
            title: data?.task?.title ?? null,
            unit:
              data?.unit?.number && data.unit.title
                ? `Unit ${data.unit.number}: ${data.unit.title}`
                : null,
          });
        },
      )
      .catch(() => {
        if (alive) setNextTask({ taskId, title: null, unit: null });
      });
    return () => {
      alive = false;
    };
  }, [ready, accountSyncError, next.kind, next.track, next.n]);

  if (!ready || accountSync === "idle") return <LoadingState />;

  if (accountSyncError) {
    return (
      <AppShell wide>
        <PageHeading />
        <Panel className="mt-5 border-[#800020] bg-[#190D14] p-5" role="alert">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#800020] bg-[#3A0712] text-[#FFD1DA]">
              <LockSimple size={20} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-extrabold text-white">Your saved progress could not load</h2>
              <p className="mt-1 text-sm leading-6 text-[#FFD1DA]">
                Nothing was changed. Roadmap is hidden until your progress loads, so it cannot show wrong
                numbers. Check your connection and try again.
              </p>
              <Button
                type="button"
                className="mt-3"
                onClick={() => window.dispatchEvent(new Event("zora:account-changed"))}
              >
                <ArrowClockwise size={15} aria-hidden="true" /> Try again
              </Button>
            </div>
          </div>
        </Panel>
      </AppShell>
    );
  }

  const tracks = ALL_TRACKS.filter((track) => {
    if (filter === "dsa") return (DSA_TRACKS as readonly string[]).includes(track);
    if (filter === "fullstack") return (FULLSTACK_TRACKS as readonly string[]).includes(track);
    return true;
  });
  const badges = v2.badges.map((badge) => badgeLabel(badge));
  const masteredTracks = ALL_TRACKS.filter((track) => trackWins(v2, track) === TASKS_PER_TRACK).length;
  const noProgress = info.core === 0 && info.labs === 0 && v2.badges.length === 0;

  const nextTitle = nextTask && nextTask.taskId === currentTaskId ? nextTask.title : null;
  const nextUnit = nextTask && nextTask.taskId === currentTaskId ? nextTask.unit : null;
  const nextStageName =
    next.kind === "task" && next.track
      ? `${TRACK_LABELS[next.track] ?? next.track} · Task ${String(next.n).padStart(3, "0")}`
      : next.kind === "lab" && next.n
        ? `Practice lab ${String(next.n).padStart(3, "0")}`
        : next.kind === "final-dungeon"
          ? "Final Dungeon"
          : "All required tasks complete";
  const nextHref =
    next.kind === "task" && next.track && next.n
      ? `/learn/${next.track}/${next.n}`
      : next.kind === "lab" && next.n
        ? `/practice/${next.n}`
        : next.kind === "final-dungeon"
          ? "/final-dungeon"
          : "/learn";
  const currentTrackWins = currentTrack ? trackWins(v2, currentTrack) : 0;
  const practiceIsLocked = !practiceUnlocked(v2);
  const practiceComplete = info.labs >= REQUIRED_LAB_TOTAL;
  const practiceStatus: MilestoneStatus = practiceComplete
    ? "completed"
    : practiceIsLocked
      ? "locked"
      : "in-progress";
  const finalUnlocked = finalDungeonUnlocked(v2);
  const finalComplete = Boolean(v2.finalDungeon.passedAt);
  const finalStatus: MilestoneStatus = finalComplete
    ? "completed"
    : finalUnlocked
      ? "in-progress"
      : "locked";
  const currentLab = currentLabNumber(v2);

  return (
    <AppShell wide>
      <PageHeading />

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter learning stages">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
              className={`rounded-xl border px-3.5 py-2 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] ${
                filter === item.id
                  ? "border-[#9333EA] bg-[#3A1F5C] text-white"
                  : "border-[#5C1D38] bg-[#1B0F24] text-[#D8D2E8] hover:border-[#38BDF8]/60 hover:text-white"
              }`}
            >
              {item.label}
              <span className="ml-1.5 text-[11px] font-semibold text-[#D9B8FF]">
                {item.id === "all" ? ALL_TRACKS.length : item.id === "dsa" ? DSA_TRACKS.length : FULLSTACK_TRACKS.length}
              </span>
            </button>
          ))}
        </div>
        <p className="text-xs font-semibold text-[#C9C3D9]">
          {accountSync === "enabled"
            ? "Progress synced to your account."
            : "Progress is saved in this browser. Sign in to sync."}
        </p>
      </div>

      <section
        aria-labelledby="current-stage-heading"
        className="relative mt-4 overflow-hidden rounded-2xl border border-[#38BDF8]/60 bg-[#1B0F24] p-5 shadow-[0_18px_45px_-28px_rgba(56,189,248,0.8)] sm:p-6"
      >
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-[#800020] via-[#9333EA] to-[#38BDF8]"
          aria-hidden="true"
        />
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-bold tracking-[0.2em] text-[#38BDF8] uppercase">Current stage</p>
              {currentTrackWins > 0 || info.labs > 0 ? (
                <StatusBadge status="in-progress" />
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#38BDF8]/70 bg-[#082839] px-2.5 py-1 text-xs font-bold text-[#BAE6FD]">
                  <Play size={12} weight="fill" aria-hidden="true" /> Next up
                </span>
              )}
            </div>
            <h2 id="current-stage-heading" className="mt-2 text-2xl leading-tight font-extrabold break-words text-white sm:text-[30px]">
              {nextStageName}
            </h2>
            {next.kind === "task" ? (
              <p className="mt-1 text-base font-semibold text-[#E9D5FF]">
                {nextTitle ?? "Open the task to see the next step."}
                {nextUnit ? <span className="ml-2 text-xs font-medium text-[#C9C3D9]">· {nextUnit}</span> : null}
              </p>
            ) : next.kind === "lab" && next.n ? (
              <p className="mt-1 text-base font-semibold text-[#E9D5FF]">
                Continue the practical path with lab {String(next.n).padStart(3, "0")}.
              </p>
            ) : next.kind === "final-dungeon" ? (
              <p className="mt-1 text-base font-semibold text-[#E9D5FF]">
                All Learn tasks and labs are complete. Build the final project.
              </p>
            ) : (
              <p className="mt-1 text-base font-semibold text-[#E9D5FF]">There is no required task left.</p>
            )}
            <p className="mt-2 flex items-start gap-1.5 text-sm leading-6 text-[#D8D2E8]">
              <Play size={15} weight="fill" className="mt-1 shrink-0 text-[#38BDF8]" aria-hidden="true" />
              <span>
                <span className="font-bold text-white">Next action:</span> {next.reason}
              </span>
            </p>
            {currentTrack ? (
              <ProgressRow
                label={`${TRACK_LABELS[currentTrack] ?? currentTrack}: ${currentTrackWins} of ${TASKS_PER_TRACK} tasks complete`}
                percent={(currentTrackWins / TASKS_PER_TRACK) * 100}
                tone={currentTrackWins > 0 ? "sky" : "violet"}
              />
            ) : next.kind === "lab" ? (
              <ProgressRow
                label={`Practice labs: ${info.labs} of ${REQUIRED_LAB_TOTAL} complete`}
                percent={(info.labs / REQUIRED_LAB_TOTAL) * 100}
                tone="sky"
              />
            ) : (
              <ProgressRow
                label={`Learn tasks: ${info.core} of ${REQUIRED_CORE_TOTAL} complete`}
                percent={(info.core / REQUIRED_CORE_TOTAL) * 100}
                tone="violet"
              />
            )}
          </div>
          <Link href={nextHref} className={CONTINUE_LINK}>
            Continue Learning <ArrowRight size={17} weight="bold" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Panel className="min-w-0 p-4">
          <p className="text-xs font-semibold text-[#C9C3D9]">Learn tasks</p>
          <p className="mt-1 text-2xl font-extrabold text-white">
            {info.core.toLocaleString()}
            <span className="text-sm font-semibold text-[#C9C3D9]"> / {REQUIRED_CORE_TOTAL.toLocaleString()}</span>
          </p>
          <p className="mt-1 text-xs text-[#D9B8FF]">{masteredTracks} of {ALL_TRACKS.length} languages complete</p>
        </Panel>
        <Panel className="min-w-0 p-4">
          <p className="text-xs font-semibold text-[#C9C3D9]">Hunter level</p>
          <p className="mt-1 text-2xl font-extrabold text-white">
            {info.level}
            <span className="text-sm font-semibold text-[#C9C3D9]"> / 100</span>
          </p>
          <p className="mt-1 text-xs text-[#BAE6FD]">Rank {info.rank} · {rankTitleForLevel(info.level)}</p>
        </Panel>
        <Panel className="min-w-0 p-4">
          <p className="text-xs font-semibold text-[#C9C3D9]">XP earned</p>
          <p className="mt-1 text-2xl font-extrabold text-white">{xpEarned(v2).toLocaleString()}</p>
          <p className="mt-1 text-xs text-[#D9B8FF]">{xpAvailable(v2).toLocaleString()} XP available</p>
        </Panel>
        <Panel className="min-w-0 p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[#C9C3D9]">
            <Trophy size={14} className="text-[#38BDF8]" aria-hidden="true" /> Badges
          </p>
          <p className="mt-1 text-2xl font-extrabold text-white">{badges.length}</p>
          <p className="mt-1 text-xs leading-5 break-words text-[#D9B8FF]">
            {badges.length > 0
              ? badges.slice(0, 3).join(" · ") + (badges.length > 3 ? ` · +${badges.length - 3} more` : "")
              : "No badges yet"}
          </p>
        </Panel>
      </div>

      <section aria-labelledby="path-heading" className="mt-8">
        <div className="max-w-3xl">
          <h2 id="path-heading" className="heading-5">
            Full learning path
          </h2>
          <p className="body-6 mt-1 text-muted">
            {ALL_TRACKS.length} language stages, then {REQUIRED_LAB_TOTAL} practice labs and the Final Dungeon.
            Every milestone shows saved progress and its status. An open stage shows In Progress until all 100
            tasks are complete. Completed stages stay open for review.
          </p>
        </div>

        {noProgress ? (
          <Panel className="mt-4 border-[#38BDF8]/50 bg-[#17101F] p-4" role="status">
            <p className="text-sm font-semibold text-white">Your path is ready. No tasks are complete yet.</p>
            <p className="mt-1 text-xs leading-5 text-[#C9C3D9]">
              Start with the Current stage card above. Every language opens at task 001, and each task gives 10 XP.
            </p>
          </Panel>
        ) : null}

        {tracks.length === 0 ? (
          <Panel className="mt-4 p-4 text-sm text-[#C9C3D9]">No language stages match this filter.</Panel>
        ) : (
          <div className="relative mt-5">
            <div
              className="absolute top-6 bottom-6 left-[17px] w-0.5 bg-gradient-to-b from-[#38BDF8] via-[#9333EA] to-[#800020]"
              aria-hidden="true"
            />
            <ol className="relative space-y-3 sm:space-y-4">
              {tracks.map((track) => {
                const wins = trackWins(v2, track);
                const completed = wins === TASKS_PER_TRACK;
                const active = currentTrack === track && !completed;
                const status: MilestoneStatus = completed ? "completed" : "in-progress";
                const label = TRACK_LABELS[track] ?? track;
                const nextN = currentTaskNumber(v2, track);
                return (
                  <li key={track} className="relative pl-11 sm:pl-12">
                    <MilestoneNode status={status}>
                      {completed ? (
                        <CheckCircle size={18} weight="fill" aria-hidden="true" />
                      ) : active ? (
                        <Play size={16} weight="fill" aria-hidden="true" />
                      ) : (
                        <Clock size={16} weight="bold" aria-hidden="true" />
                      )}
                    </MilestoneNode>
                    <MilestoneCard
                      id={`stage-${track}`}
                      status={status}
                      title={label}
                      tag={TRACK_PATH[track]}
                      current={active}
                      description={TRACK_FOCUS[track]}
                      progress={[
                        {
                          label: `${wins} of ${TASKS_PER_TRACK} tasks complete${completed ? " · Track complete" : ` · Next: ${taskIdFor(track, nextN)}`}`,
                          percent: (wins / TASKS_PER_TRACK) * 100,
                          tone: completed ? "violet" : wins > 0 ? "sky" : "violet",
                        },
                      ]}
                      action={
                        completed ? (
                          <Link href={`/learn/${track}/1`} className={REVIEW_LINK}>
                            Review {label} <ArrowRight size={15} aria-hidden="true" />
                          </Link>
                        ) : (
                          <Link href={`/learn/${track}/${nextN}`} className={ACTION_LINK}>
                            {wins === 0 ? `Start ${label}` : `Continue ${label}`}{" "}
                            <ArrowRight size={15} aria-hidden="true" />
                          </Link>
                        )
                      }
                    />
                  </li>
                );
              })}

              <li className="relative pl-11 sm:pl-12">
                <MilestoneNode status={practiceStatus}>
                  {practiceStatus === "completed" ? (
                    <CheckCircle size={18} weight="fill" aria-hidden="true" />
                  ) : practiceStatus === "locked" ? (
                    <LockSimple size={17} weight="bold" aria-hidden="true" />
                  ) : (
                    <Clock size={16} weight="bold" aria-hidden="true" />
                  )}
                </MilestoneNode>
                <MilestoneCard
                  id="stage-practice"
                  status={practiceStatus}
                  title="Practice labs"
                  tag="Practical path"
                  description="500 practical labs across ten projects. Labs open in order after the Learn stage."
                  progress={[
                    {
                      label: `${info.labs} of ${REQUIRED_LAB_TOTAL} verified labs complete`,
                      percent: (info.labs / REQUIRED_LAB_TOTAL) * 100,
                      tone: practiceComplete ? "violet" : "sky",
                    },
                  ]}
                  unlockText={
                    practiceIsLocked
                      ? `Unlocks after all ${TOTAL_LEARN_TASKS.toLocaleString()} Learn tasks are complete. You have ${info.core.toLocaleString()} of ${REQUIRED_CORE_TOTAL.toLocaleString()} done (${info.remainingLearn.toLocaleString()} left).`
                      : undefined
                  }
                  action={
                    practiceStatus === "completed" ? (
                      <Link href="/practice" className={REVIEW_LINK}>
                        Review practice labs <ArrowRight size={15} aria-hidden="true" />
                      </Link>
                    ) : practiceStatus === "in-progress" ? (
                      <Link href={`/practice/${currentLab}`} className={ACTION_LINK}>
                        {info.labs === 0 ? "Start practice" : "Continue practice"}{" "}
                        <ArrowRight size={15} aria-hidden="true" />
                      </Link>
                    ) : undefined
                  }
                />
              </li>

              <li className="relative pl-11 sm:pl-12">
                <MilestoneNode status={finalStatus}>
                  {finalStatus === "completed" ? (
                    <CheckCircle size={18} weight="fill" aria-hidden="true" />
                  ) : finalStatus === "locked" ? (
                    <LockSimple size={17} weight="bold" aria-hidden="true" />
                  ) : (
                    <Flask size={17} weight="bold" aria-hidden="true" />
                  )}
                </MilestoneNode>
                <MilestoneCard
                  id="stage-final-dungeon"
                  status={finalStatus}
                  title="Final Dungeon"
                  tag="Final project"
                  description="Build one real application on your own. Ultimate Developer is awarded only after the project passes."
                  progress={[
                    {
                      label: `Hunter level: ${info.level} of 100`,
                      percent: info.level,
                      tone: finalComplete ? "violet" : "sky",
                    },
                    {
                      label: `Verified labs: ${info.labs} of ${REQUIRED_LAB_TOTAL}`,
                      percent: (info.labs / REQUIRED_LAB_TOTAL) * 100,
                      tone: "violet",
                    },
                  ]}
                  unlockText={
                    finalStatus === "locked"
                      ? `Unlocks at Level 100 and ${REQUIRED_LAB_TOTAL} verified labs. You have Level ${info.level}, ${info.labs} labs, and ${info.core.toLocaleString()} of ${REQUIRED_CORE_TOTAL.toLocaleString()} Learn tasks.`
                      : undefined
                  }
                  action={
                    finalStatus === "in-progress" ? (
                      <Link href="/final-dungeon" className={ACTION_LINK}>
                        Open Final Dungeon <ArrowRight size={15} aria-hidden="true" />
                      </Link>
                    ) : finalStatus === "completed" ? (
                      <Link href="/final-dungeon" className={REVIEW_LINK}>
                        Review Final Dungeon <ArrowRight size={15} aria-hidden="true" />
                      </Link>
                    ) : undefined
                  }
                />
              </li>
            </ol>
          </div>
        )}
      </section>
    </AppShell>
  );
}
