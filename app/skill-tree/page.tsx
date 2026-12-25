"use client";

import Link from "next/link";
import { useMemo } from "react";
import { BookOpen, LockSimple, Sword } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { Breadcrumbs } from "@/frontend/components/Breadcrumbs";
import { Badge, Panel } from "@/frontend/components/ui";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { bandsForMode, levelsForMode, questCodesForLevel } from "@/packages/curriculum/index";
import { lessonForLevel } from "@/packages/curriculum/lessons/index";
import { questByCode } from "@/packages/curriculum/quests/index";

export default function SkillTreePage() {
  const { progress, ready } = useProgress();
  const mode = progress.onboarding.mode;

  const bands = useMemo(() => bandsForMode(mode), [mode]);
  const levels = useMemo(() => levelsForMode(mode), [mode]);

  const done = useMemo(() => {
    const set = new Set<number>();
    for (const level of levels) {
      const codes = questCodesForLevel(level.level);
      if ((codes.length > 0 && codes.every((code) => progress.wins[questByCode(code)?.id ?? code])) || progress.lessonsCompleted?.[String(level.level)]) {
        set.add(level.level);
      }
    }
    return set;
  }, [levels, progress.wins, progress.lessonsCompleted]);

  if (!ready) return <AppShell><div className="min-h-[90vh]" aria-busy="true" /></AppShell>;

  return (
    <AppShell wide>
      <Breadcrumbs items={[{ label: "Skill tree" }]} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="heading-4">Skill tree</h1>
          <p className="body-6 mt-1 max-w-[620px] text-muted">
            Every branch starts at level 5 (functions). Finish a node to open the next one. A node with no written content stays
            dark, even when its prerequisites are done.
          </p>
        </div>
        <Badge tone="violet">{mode === "ultimate" ? "Ultimate mode" : mode === "dsa" ? "DSA mode" : "Full stack mode"}</Badge>
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {bands.map((band) => {
          const bandLevels = levels.filter((level) => level.band === band.id);
          return (
            <div key={band.id} className="min-w-0">
              <div className="mb-2 rounded-lg border border-line-soft bg-abyss px-3 py-2">
                <p className="caption-5 text-dim">Levels {band.from}-{band.to}</p>
                <p className="title-3 leading-tight">{band.name}</p>
              </div>
              <ol className="relative space-y-1.5 border-l border-line-soft pl-3">
                {bandLevels.map((level) => {
                  const lesson = lessonForLevel(level.level);
                  const codes = questCodesForLevel(level.level);
                  const isDone = done.has(level.level);
                  const unlocked = level.level === 0 || level.prereqs.every((prereq) => done.has(prereq));
                  const hasContent = Boolean(lesson) || codes.length > 0;
                  const first = codes[0] ? questByCode(codes[0]) : undefined;
                  return (
                    <li key={level.level} className="relative">
                      <span
                        aria-hidden="true"
                        className={`absolute top-3 -left-[19px] h-2 w-2 rounded-full ${
                          isDone ? "bg-mint" : unlocked && hasContent ? "bg-cyan" : "bg-[#33415c]"
                        }`}
                      />
                      <Panel className={`p-2.5 ${isDone ? "border-[#1c5c38]" : ""}`}>
                        <div className="flex items-start gap-2">
                          <span className="caption-5 mt-0.5 w-6 shrink-0 text-dim">{level.level}</span>
                          <div className="min-w-0 flex-1">
                            <p className={`body-6 ${unlocked ? "text-ink" : "text-dim"}`}>{level.title}</p>
                            <p className="caption-5 mt-0.5 text-dim">
                              {level.prereqs.length > 0 ? `needs ${level.prereqs.map((p) => `L${p}`).join(", ")}` : "start"}
                              {level.topics.length > 0 ? ` · ${level.topics.slice(0, 2).join(", ")}` : ""}
                            </p>
                          </div>
                          {isDone ? (
                            <Badge tone="mint">done</Badge>
                          ) : !hasContent ? (
                            <LockSimple size={13} className="mt-1 shrink-0 text-dim" aria-hidden="true" />
                          ) : null}
                        </div>
                        {hasContent && unlocked ? (
                          <div className="mt-1.5 flex gap-2 pl-8">
                            {lesson ? (
                              <Link href={`/lesson/${level.level}`} className="caption-5 inline-flex items-center gap-1 text-cyan hover:underline">
                                <BookOpen size={10} aria-hidden="true" /> lesson
                              </Link>
                            ) : null}
                            {first ? (
                              <Link href={`/quest/${first.id}`} className="caption-5 inline-flex items-center gap-1 text-muted hover:text-ink">
                                <Sword size={10} aria-hidden="true" /> {first.code}
                              </Link>
                            ) : null}
                          </div>
                        ) : null}
                      </Panel>
                    </li>
                  );
                })}
              </ol>
            </div>
          );
        })}
      </div>
    </AppShell>
  );
}
