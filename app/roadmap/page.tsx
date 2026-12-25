"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, BookOpen, CheckCircle, LockSimple, Sword } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { RoadmapGroup, roadmapLearnerKey } from "@/frontend/components/RoadmapGroup";
import { Breadcrumbs } from "@/frontend/components/Breadcrumbs";
import { Badge, Button, Meter, Panel } from "@/frontend/components/ui";
import { useProgress } from "@/frontend/components/ProgressProvider";
import {
  bandById,
  bandsForMode,
  levelMastery,
  levelsForMode,
  questCodesForLevel,
  type LearningMode,
} from "@/packages/curriculum/index";
import { lessonForLevel } from "@/packages/curriculum/lessons/index";
import { supplementForLevel } from "@/packages/curriculum/supplement-data";
import { questByCode } from "@/packages/curriculum/quests/index";

const MODES: { id: LearningMode; label: string; detail: string }[] = [
  { id: "dsa", label: "DSA", detail: "Levels 0-49" },
  { id: "fullstack", label: "Full stack", detail: "Levels 0-9 and 50-79" },
  { id: "ultimate", label: "Ultimate", detail: "Levels 0-125" },
];

export default function RoadmapPage() {
  const { progress, ready, setLearningMode } = useProgress();
  const mode = progress.onboarding.mode;
  const learnerKey = useMemo(() => roadmapLearnerKey(progress.createdAt || "local"), [progress.createdAt]);

  const levels = useMemo(() => levelsForMode(mode), [mode]);
  const bands = useMemo(() => bandsForMode(mode), [mode]);

  const done = useMemo(() => {
    const set = new Set<number>();
    for (const level of levels) {
      const codes = questCodesForLevel(level.level);
      const questsWon = codes.length > 0 && codes.every((code) => progress.wins[questByCode(code)?.id ?? code]);
      if (questsWon || progress.lessonsCompleted?.[String(level.level)]) set.add(level.level);
    }
    return set;
  }, [levels, progress.wins, progress.lessonsCompleted]);

  if (!ready) return <AppShell><div className="min-h-[90vh]" aria-busy="true" /></AppShell>;

  const total = levels.length;
  const mastered = levels.filter((level) => levelMastery(level.level, progress).score >= 80).length;
  const next = levels.find((level) => {
    if (done.has(level.level)) return false;
    if (!level.prereqs.every((prereq) => done.has(prereq))) return false;
    return Boolean(lessonForLevel(level.level) || supplementForLevel(level.level) || questCodesForLevel(level.level).length > 0);
  });

  return (
    <AppShell wide>
      <Breadcrumbs items={[{ label: "Roadmap" }]} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="heading-4">Learning roadmap</h1>
          <p className="body-6 mt-1 max-w-[620px] text-muted">
            {total} levels in this mode. A level opens when its prerequisites are done. Content appears only when it is written.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLearningMode(item.id)}
              aria-pressed={mode === item.id}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                mode === item.id ? "border-electric bg-panel-2 text-cyan" : "border-line bg-panel text-muted hover:text-ink"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Panel className="p-4">
          <p className="caption-5 text-dim">Levels done</p>
          <p className="heading-5 mt-1">
            {done.size}
            <span className="body-6 text-dim"> / {total}</span>
          </p>
          <Meter value={done.size} max={total} />
        </Panel>
        <Panel className="p-4">
          <p className="caption-5 text-dim">Mastered (80+)</p>
          <p className="heading-5 mt-1">{mastered}</p>
          <p className="caption-2 mt-1 text-muted">Mastery uses wins, attempts and hints. It is not a guess.</p>
        </Panel>
        <Panel className="p-4">
          <p className="caption-5 text-dim">Next level</p>
          {next ? (
            <>
              <p className="heading-5 mt-1">
                {next.level} · {next.title}
              </p>
              <p className="caption-2 mt-1 text-muted">{bandById(next.band)?.name}</p>
            </>
          ) : (
            <p className="body-6 mt-1 text-muted">Nothing open in this mode.</p>
          )}
        </Panel>
      </div>

      {progress.onboarding.done ? null : (
        <Panel className="mt-3 flex flex-wrap items-center justify-between gap-2 border-[#6b5620] bg-[#2a2208] p-3">
          <p className="body-6 text-[#e8c98a]">You have not finished onboarding. Pick a class and language to shape this plan.</p>
          <Link href="/start">
            <Button size="sm" variant="secondary">
              Start setup
            </Button>
          </Link>
        </Panel>
      )}

      <div className="mt-5 space-y-3">
        {bands.map((band) => {
          const bandLevels = levels.filter((level) => level.band === band.id);
          const bandDone = bandLevels.filter((level) => done.has(level.level)).length;
          return (
            <RoadmapGroup
              key={JSON.stringify([learnerKey, mode, "all", band.id])}
              learnerKey={learnerKey}
              pathId={mode}
              languageId="all"
              groupId={band.id}
              initiallyOpen={bandDone < bandLevels.length}
              summaryClassName="flex cursor-pointer list-none flex-wrap items-center gap-2 rounded-xl border border-line bg-panel p-3 marker:content-none"
              heading={
                <>
                  <span className="grid h-8 w-8 place-items-center rounded-lg border border-line-soft bg-abyss text-xs font-semibold text-dim">
                    {band.from}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="title-3 block">{band.name}</span>
                    <span className="caption-2 block text-muted">{band.summary}</span>
                  </span>
                  <Badge tone={bandDone === bandLevels.length ? "mint" : "neutral"}>
                    {bandDone}/{bandLevels.length}
                  </Badge>
                </>
              }
            >
              <ol className="mt-2 space-y-1.5">
                {bandLevels.map((level) => {
                  const lesson = lessonForLevel(level.level);
                  const hasLesson = Boolean(lesson || supplementForLevel(level.level));
                  const codes = questCodesForLevel(level.level);
                  const isDone = done.has(level.level);
                  const unlocked = level.level === 0 || level.prereqs.every((prereq) => done.has(prereq));
                  const mastery = levelMastery(level.level, progress);
                  return (
                    <li key={level.level}>
                      <Panel className={`p-3 ${isDone ? "border-[#1c5c38]" : ""}`}>
                        <div className="flex flex-wrap items-start gap-3">
                          <span
                            className={`grid h-8 w-10 shrink-0 place-items-center rounded-lg border text-xs font-semibold ${
                              isDone
                                ? "border-[#1c5c38] bg-[#082417] text-mint"
                                : unlocked
                                  ? "border-[#0b5f79] bg-[#072839] text-cyan"
                                  : "border-line bg-abyss text-dim"
                            }`}
                          >
                            {level.level}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="title-4">{level.title}</h3>
                              {isDone ? (
                                <Badge tone="mint">
                                  <CheckCircle size={11} weight="fill" aria-hidden="true" /> Done
                                </Badge>
                              ) : hasLesson || codes.length > 0 ? (
                                unlocked ? (
                                  <Badge tone="electric">Open</Badge>
                                ) : (
                                  <Badge tone="neutral">
                                    <LockSimple size={11} aria-hidden="true" /> Locked
                                  </Badge>
                                )
                              ) : (
                                <Badge tone="neutral">Lesson not written</Badge>
                              )}
                              {mastery.evidence > 0 ? <Badge tone={mastery.score >= 80 ? "gold" : "neutral"}>Mastery {mastery.score}</Badge> : null}
                            </div>
                            <p className="caption-2 mt-0.5 text-muted">{level.topics.join(" · ")}</p>
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              {level.prereqs.length > 0 ? (
                                <span className="caption-5 mr-1 text-dim">
                                  Needs{" "}
                                  {level.prereqs.map((prereq, index) => (
                                    <span key={prereq}>
                                      {index > 0 ? ", " : ""}
                                      <Link href="#main" className={done.has(prereq) ? "text-mint" : "text-dim"}>
                                        L{prereq}
                                      </Link>
                                    </span>
                                  ))}
                                </span>
                              ) : null}
                              {hasLesson ? (
                                unlocked ? (
                                  <Link href={`/lesson/${level.level}`}>
                                    <Button size="sm">
                                      <BookOpen size={13} aria-hidden="true" /> Lesson
                                    </Button>
                                  </Link>
                                ) : null
                              ) : null}
                              {codes.map((code) => {
                                const quest = questByCode(code);
                                if (!quest) return null;
                                const won = Boolean(progress.wins[quest.id]);
                                return (
                                  <Link
                                    key={code}
                                    href={unlocked || won ? `/quest/${quest.id}` : "/quests"}
                                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs ${
                                      won ? "border-[#1c5c38] text-mint" : "border-line text-muted hover:text-ink"
                                    }`}
                                  >
                                    <Sword size={11} aria-hidden="true" /> {code}
                                  </Link>
                                );
                              })}
                              {!isDone && progress.lessonsDone[String(level.level)] ? (
                                <span className="caption-5 text-dim">Studied · complete the tests and quiz in the lesson</span>
                              ) : null}
                            </div>
                          </div>
                          <Link href="/skill-tree" className="caption-5 mt-1 inline-flex items-center gap-1 text-dim hover:text-muted">
                            Prereqs <ArrowRight size={10} aria-hidden="true" />
                          </Link>
                        </div>
                      </Panel>
                    </li>
                  );
                })}
              </ol>
            </RoadmapGroup>
          );
        })}
      </div>
    </AppShell>
  );
}
