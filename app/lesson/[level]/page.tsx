"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bug,
  Check,
  CheckCircle,
  Clock,
  Code,
  ListChecks,
  Medal,
  Target,
  X,
} from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { Breadcrumbs } from "@/frontend/components/Breadcrumbs";
import { Badge, Button, Panel } from "@/frontend/components/ui";
import { levelStatus, useProgress } from "@/frontend/components/ProgressProvider";
import { toast } from "@/frontend/components/Toaster";
import { LESSONS, lessonForLevel } from "@/packages/curriculum/lessons/index";
import { levelById, questCodesForLevel } from "@/packages/curriculum/index";
import { questByCode } from "@/packages/curriculum/quests/index";
import { supplementForLevel } from "@/packages/curriculum/supplement-data";
import { SupplementLessonView } from "@/frontend/components/SupplementLesson";

export default function LessonPage() {
  const params = useParams<{ level: string }>();
  const levelNumber = Number(params.level);
  const lesson = lessonForLevel(levelNumber);
  const supplement = lesson ? undefined : supplementForLevel(levelNumber);
  const level = levelById(levelNumber);
  const { progress, ready, markLevelDone, unmarkLevelDone, completeLevel } = useProgress();

  const [mcqAnswers, setMcqAnswers] = useState<number[]>([]);
  const [predictAnswers, setPredictAnswers] = useState<number[]>([]);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [challengeTab, setChallengeTab] = useState(0);
  const [frame, setFrame] = useState(0);
  const [timer, setTimer] = useState<number | null>(null);

  const status = levelStatus(progress, levelNumber);
  const studied = Boolean(progress.lessonsDone[String(levelNumber)]);
  // A level opens only when every prerequisite is completed or its quests are won.
  const prereqsDone = (level?.prereqs ?? []).every((pre) => {
    const codes = questCodesForLevel(pre);
    return Boolean(progress.lessonsCompleted?.[String(pre)]) || (codes.length > 0 && codes.every((code) => progress.wins[questByCode(code)?.id ?? code]));
  });

  useEffect(() => {
    if (timer === null) return;
    if (timer === 0) return;
    const id = window.setTimeout(() => setTimer((value) => (value === null ? null : Math.max(0, value - 1))), 1000);
    return () => window.clearTimeout(id);
  }, [timer]);

  const mcqScore = useMemo(() => {
    if (!lesson) return 0;
    return lesson.mcq.filter((item, index) => mcqAnswers[index] === item.answer).length;
  }, [lesson, mcqAnswers]);

  if (prereqsDone === false) {
    return (
      <AppShell>
        <Breadcrumbs items={[{ label: "Roadmap", href: "/roadmap" }, { label: `Level ${levelNumber}` }]} />
        <Panel className="p-6 text-center">
          <h1 className="heading-5">This level is locked</h1>
          <p className="body-6 mx-auto mt-1 max-w-[520px] text-muted">
            Complete the earlier levels first. Studied lessons do not unlock the next level. Only completed levels and won quests do.
          </p>
          <Link href="/roadmap" className="mt-3 inline-block">
            <Button size="sm">Back to the roadmap</Button>
          </Link>
        </Panel>
      </AppShell>
    );
  }

  if (!lesson && supplement) {
    return (
      <AppShell wide>
        <Breadcrumbs items={[{ label: "Roadmap", href: "/roadmap" }, { label: `Level ${supplement.level}` }]} />
        <SupplementLessonView lesson={supplement} />
      </AppShell>
    );
  }

  if (!lesson) {
    return (
      <AppShell>
        <Breadcrumbs items={[{ label: "Roadmap", href: "/roadmap" }, { label: `Level ${levelNumber}` }]} />
        <Panel className="p-6 text-center">
          <BookOpen size={26} className="mx-auto text-dim" aria-hidden="true" />
          <h1 className="heading-5 mt-2">This lesson is not written yet</h1>
          <p className="body-6 mx-auto mt-1 max-w-[520px] text-muted">
            Level {levelNumber}
            {level ? ` · ${level.title}` : ""} has no published lesson. I do not publish empty lessons or placeholder text.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link href="/roadmap">
              <Button size="sm">Back to the roadmap</Button>
            </Link>
            <Link href="/quests">
              <Button size="sm" variant="secondary">
                Open the quest log
              </Button>
            </Link>
          </div>
        </Panel>
      </AppShell>
    );
  }

  const passed = lesson.mcq.length > 0 ? mcqScore >= Math.ceil(lesson.mcq.length * 0.75) : true;
  const predictScore = lesson.predict.filter((item, index) => predictAnswers[index] === item.answer).length;
  const predictPassed = predictScore === lesson.predict.length;
  const canComplete = passed && predictPassed;
  const next = lesson.next !== null ? lessonForLevel(lesson.next) : undefined;

  const sections = [
    ["intro", "Introduction"],
    ["objectives", "Objectives"],
    ["explain", "Explanation"],
    ["visual", "Visualisation"],
    ["syntax", "Syntax"],
    ["dry-run", "Dry run"],
    ["complexity", "Complexity"],
    ["mistakes", "Mistakes"],
    ["debug", "Debugging"],
    ["quiz", "Questions"],
    ["predict", "Predict"],
    ["challenges", "Challenges"],
    ["implementation", "Implementation"],
    ["projects", "Projects"],
    ["interview", "Interview"],
    ["revision", "Revision"],
    ["assessment", "Timed test"],
    ["boss", "Boss"],
  ];

  return (
    <AppShell wide>
      <Breadcrumbs items={[{ label: "Roadmap", href: "/roadmap" }, { label: `Level ${lesson.level}` }]} />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="violet">Level {lesson.level}</Badge>
            <Badge tone="neutral">{lesson.path}</Badge>
            <Badge tone="gold">{lesson.xp} XP</Badge>
            {status === "studied" ? <Badge tone="neutral">Studied</Badge> : null}
            {status === "completed" ? <Badge tone="mint">Completed</Badge> : null}
            {status === "mastered" ? <Badge tone="gold">Mastered</Badge> : null}
          </div>
          <h1 className="heading-4 mt-2">{lesson.title}</h1>
          <p className="body-6 mt-1 max-w-[720px] text-muted">{lesson.intro}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={studied ? "secondary" : "primary"}
            onClick={() => {
              if (studied) {
                unmarkLevelDone(lesson.level);
                toast("Level removed from studied.", "info");
              } else {
                markLevelDone(lesson.level);
                toast(`Level ${lesson.level} saved as studied. Practice only.`, "ok");
              }
            }}
          >
            {studied ? "Undo studied" : "Mark as studied"}
          </Button>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[210px_1fr]">
        <nav aria-label="Lesson sections" className="order-1 lg:sticky lg:top-24 lg:self-start">
          <p className="caption-5 mb-1 px-2 tracking-[0.14em] text-dim uppercase">Sections</p>
          <ol className="scrollbar-slim flex gap-1 overflow-x-auto pb-1 lg:block lg:space-y-0.5 lg:overflow-visible">
            {sections.map(([id, label]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className="block rounded-md px-2 py-1.5 text-xs text-muted hover:bg-panel hover:text-ink lg:text-sm"
                >
                  {label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="order-2 min-w-0 space-y-3">
          <Panel className="p-4" id="intro">
            <h2 className="title-1">Prerequisites</h2>
            <ul className="mt-2 space-y-1 text-sm text-muted">
              {lesson.prereqs.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check size={13} className="mt-1 shrink-0 text-mint" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </Panel>

          <Panel className="p-4" id="objectives">
            <div className="flex items-center gap-2">
              <Target size={16} className="text-cyan" aria-hidden="true" />
              <h2 className="title-1">Learning objectives</h2>
            </div>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted">
              {lesson.objectives.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ol>
          </Panel>

          <div className="grid gap-3 md:grid-cols-2" id="explain">
            <Panel className="p-4">
              <h2 className="title-1">In plain words</h2>
              <p className="body-6 mt-2 text-muted">{lesson.beginner}</p>
            </Panel>
            <Panel className="p-4">
              <h2 className="title-1">Under the hood</h2>
              <p className="body-6 mt-2 text-muted">{lesson.technical}</p>
            </Panel>
          </div>

          <Panel className="p-4">
            <h2 className="title-1">Real world</h2>
            <ul className="mt-2 space-y-1.5 text-sm text-muted">
              {lesson.realWorld.map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-cyan" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </Panel>

          <Panel className="p-4" id="visual">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="title-1">Interactive visualisation</h2>
              <span className="caption-5 text-dim">
                Frame {frame + 1} of {lesson.visualization.frames.length}
              </span>
            </div>
            <p className="caption-2 mt-1 text-muted">{lesson.visualization.caption}</p>
            <div className="mt-3 rounded-xl border border-line-soft bg-abyss p-4">
              <p className="font-mono text-sm text-ink">{lesson.visualization.frames[frame]}</p>
              <div className="mt-3 flex gap-1" aria-hidden="true">
                {lesson.visualization.frames.map((item, index) => (
                  <span
                    key={item}
                    className={`h-1.5 flex-1 rounded-full ${index <= frame ? "bg-cyan" : "bg-[#223052]"}`}
                  />
                ))}
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setFrame((value) => Math.max(0, value - 1))} disabled={frame === 0}>
                <ArrowLeft size={13} aria-hidden="true" /> Back
              </Button>
              <Button
                size="sm"
                onClick={() => setFrame((value) => Math.min(lesson.visualization.frames.length - 1, value + 1))}
                disabled={frame === lesson.visualization.frames.length - 1}
              >
                Next <ArrowRight size={13} aria-hidden="true" />
              </Button>
            </div>
          </Panel>

          <Panel className="p-4" id="syntax">
            <h2 className="title-1">Syntax</h2>
            <pre className="mt-2 overflow-x-auto rounded-lg border border-line bg-abyss p-3 font-mono text-xs leading-relaxed text-[#c8d6ec]">
              {lesson.syntax}
            </pre>
            <h3 className="title-3 mt-4">Working principles</h3>
            <ul className="mt-2 space-y-1 text-sm text-muted">
              {lesson.principles.map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-violet" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </Panel>

          <Panel className="p-4" id="dry-run">
            <h2 className="title-1">Step-by-step dry run</h2>
            <ol className="mt-2 space-y-2">
              {lesson.dryRun.map((item, index) => (
                <li key={item.step} className="flex flex-wrap items-baseline gap-2 rounded-lg border border-line-soft bg-abyss px-3 py-2 text-sm">
                  <span className="caption-5 text-dim">{index + 1}</span>
                  <span className="flex-1 text-ink">{item.step}</span>
                  <span className="font-mono text-xs text-cyan">{item.state}</span>
                </li>
              ))}
            </ol>
          </Panel>

          <div className="grid gap-3 sm:grid-cols-2" id="complexity">
            <Panel className="p-4">
              <h2 className="title-1">Time complexity</h2>
              <p className="heading-5 mt-1 font-mono text-cyan">{lesson.timeComplexity.value}</p>
              <p className="caption-2 mt-1 text-muted">{lesson.timeComplexity.note}</p>
            </Panel>
            <Panel className="p-4">
              <h2 className="title-1">Space complexity</h2>
              <p className="heading-5 mt-1 font-mono text-violet">{lesson.spaceComplexity.value}</p>
              <p className="caption-2 mt-1 text-muted">{lesson.spaceComplexity.note}</p>
            </Panel>
          </div>

          <div className="grid gap-3 md:grid-cols-2" id="mistakes">
            <Panel className="p-4">
              <h2 className="title-1">Common mistakes</h2>
              <ul className="mt-2 space-y-1 text-sm text-muted">
                {lesson.mistakes.map((item) => (
                  <li key={item} className="flex gap-2">
                    <X size={12} className="mt-1 shrink-0 text-[#ef4444]" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel className="p-4">
              <h2 className="title-1">Edge cases</h2>
              <ul className="mt-2 space-y-1 text-sm text-muted">
                {lesson.edgeCases.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-gold" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </Panel>
          </div>

          <Panel className="p-4" id="debug">
            <div className="flex items-center gap-2">
              <Bug size={16} className="text-gold" aria-hidden="true" />
              <h2 className="title-1">Debugging exercises</h2>
            </div>
            <div className="mt-2 space-y-2">
              {lesson.debugging.map((item, index) => (
                <div key={item.prompt} className="rounded-xl border border-line-soft bg-abyss p-3">
                  <p className="title-4">{item.prompt}</p>
                  <pre className="mt-2 overflow-x-auto rounded-lg border border-[#6a2530] bg-[#2a0d12] p-2 font-mono text-xs text-[#ffb3b3]">
                    {item.broken}
                  </pre>
                  {revealed[`debug-${index}`] ? (
                    <div className="mt-2 space-y-1">
                      <pre className="overflow-x-auto rounded-lg border border-[#1c5c38] bg-[#082417] p-2 font-mono text-xs text-[#9fe0bd]">
                        {item.fix}
                      </pre>
                      <p className="caption-2 text-muted">{item.explain}</p>
                    </div>
                  ) : (
                    <Button size="sm" variant="secondary" className="mt-2" onClick={() => setRevealed((r) => ({ ...r, [`debug-${index}`]: true }))}>
                      Show the fix
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="p-4" id="quiz">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="title-1">Multiple choice</h2>
              <Badge tone={passed ? "mint" : "neutral"}>
                {mcqScore}/{lesson.mcq.length} correct
              </Badge>
            </div>
            <ol className="mt-2 space-y-3">
              {lesson.mcq.map((item, qIndex) => (
                <li key={item.question}>
                  <p className="title-4">
                    {qIndex + 1}. {item.question}
                  </p>
                  <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                    {item.options.map((option, oIndex) => {
                      const chosen = mcqAnswers[qIndex] === oIndex;
                      const correct = item.answer === oIndex;
                      return (
                        <button
                          key={option}
                          type="button"
                          onClick={() => setMcqAnswers((current) => current.map((value, index) => (index === qIndex ? oIndex : value)))}
                          aria-pressed={chosen}
                          className={`rounded-lg border px-2.5 py-1.5 text-left text-sm ${
                            chosen
                              ? correct
                                ? "border-[#1c5c38] bg-[#082417] text-[#9fe0bd]"
                                : "border-[#6a2530] bg-[#2a0d12] text-[#ffb3b3]"
                              : "border-line-soft text-muted hover:text-ink"
                          }`}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                  {mcqAnswers[qIndex] !== undefined ? <p className="caption-2 mt-1 text-muted">{item.explain}</p> : null}
                </li>
              ))}
            </ol>
          </Panel>

          <Panel className="p-4" id="predict">
            <h2 className="title-1">Output prediction</h2>
            <ol className="mt-2 space-y-3">
              {lesson.predict.map((item, index) => (
                <li key={item.code}>
                  <pre className="overflow-x-auto rounded-lg border border-line bg-abyss p-2 font-mono text-xs text-[#c8d6ec]">{item.code}</pre>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {item.options.map((option, oIndex) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setPredictAnswers((current) => current.map((value, i) => (i === index ? oIndex : value)))}
                        aria-pressed={predictAnswers[index] === oIndex}
                        className={`rounded-lg border px-2.5 py-1 text-xs ${
                          predictAnswers[index] === oIndex
                            ? item.answer === oIndex
                              ? "border-[#1c5c38] bg-[#082417] text-[#9fe0bd]"
                              : "border-[#6a2530] bg-[#2a0d12] text-[#ffb3b3]"
                            : "border-line-soft text-muted hover:text-ink"
                        }`}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                  {predictAnswers[index] !== undefined ? <p className="caption-2 mt-1 text-muted">{item.explain}</p> : null}
                </li>
              ))}
            </ol>
          </Panel>

          <Panel className="p-4" id="challenges">
            <h2 className="title-1">Challenges</h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {lesson.challenges.map((item, index) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => setChallengeTab(index)}
                  aria-pressed={challengeTab === index}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                    challengeTab === index ? "border-electric bg-panel-2 text-cyan" : "border-line text-muted hover:text-ink"
                  }`}
                >
                  {item.difficulty} · {index + 1}
                </button>
              ))}
            </div>
            {lesson.challenges[challengeTab] ? (
              <div className="mt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="title-2">{lesson.challenges[challengeTab].title}</h3>
                  <Badge tone={lesson.challenges[challengeTab].difficulty === "expert" ? "gold" : "neutral"}>
                    {lesson.challenges[challengeTab].difficulty}
                  </Badge>
                </div>
                <p className="body-6 mt-1 text-muted">{lesson.challenges[challengeTab].prompt}</p>
                <pre className="mt-2 overflow-x-auto rounded-lg border border-line bg-abyss p-2 font-mono text-xs text-[#c8d6ec]">
                  {lesson.challenges[challengeTab].starter}
                </pre>
                <div className="mt-2">
                  {revealed[`challenge-${challengeTab}`] ? (
                    <>
                      <pre className="overflow-x-auto rounded-lg border border-[#1c5c38] bg-[#082417] p-2 font-mono text-xs text-[#9fe0bd]">
                        {lesson.challenges[challengeTab].solution}
                      </pre>
                      <ul className="caption-2 mt-2 space-y-0.5 text-muted">
                        {lesson.challenges[challengeTab].tests.map((test) => (
                          <li key={test.input} className="font-mono">
                            {test.input} → {test.expected}
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => setRevealed((r) => ({ ...r, [`challenge-${challengeTab}`]: true }))}>
                      Show the reference solution
                    </Button>
                  )}
                </div>
              </div>
            ) : null}
          </Panel>

          <Panel className="p-4" id="implementation">
            <div className="flex items-center gap-2">
              <Code size={16} className="text-cyan" aria-hidden="true" />
              <h2 className="title-1">{lesson.implementation.title}</h2>
            </div>
            <pre className="mt-2 overflow-x-auto rounded-lg border border-line bg-abyss p-3 font-mono text-xs leading-relaxed text-[#c8d6ec]">
              {lesson.implementation.code}
            </pre>
            <p className="caption-2 mt-2 text-muted">{lesson.implementation.explain}</p>
          </Panel>

          <Panel className="p-4" id="projects">
            <h2 className="title-1">Mini projects</h2>
            <div className="mt-2 grid gap-2 md:grid-cols-2">
              {lesson.miniProjects.map((item) => (
                <div key={item.title} className="rounded-xl border border-line-soft bg-abyss p-3">
                  <p className="title-3">{item.title}</p>
                  <p className="caption-2 mt-1 text-muted">{item.brief}</p>
                  <ul className="mt-2 space-y-0.5 text-xs text-muted">
                    {item.done.map((line) => (
                      <li key={line} className="flex gap-1.5">
                        <Check size={11} className="mt-1 shrink-0 text-mint" aria-hidden="true" />
                        {line}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="p-4" id="interview">
            <h2 className="title-1">Interview questions</h2>
            <div className="mt-2 space-y-1.5">
              {lesson.interview.map((item, index) => (
                <details key={item.question} className="rounded-lg border border-line-soft bg-abyss p-3">
                  <summary className="title-4 cursor-pointer list-none marker:content-none">{item.question}</summary>
                  <p className="body-6 mt-1.5 text-muted">{item.answer}</p>
                  <span className="sr-only">Answer {index + 1}</span>
                </details>
              ))}
            </div>
          </Panel>

          <Panel className="p-4" id="revision">
            <div className="flex items-center gap-2">
              <ListChecks size={16} className="text-violet" aria-hidden="true" />
              <h2 className="title-1">Revision checklist</h2>
            </div>
            <ul className="mt-2 space-y-1 text-sm text-muted">
              {lesson.revision.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check size={13} className="mt-1 shrink-0 text-mint" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </Panel>

          <Panel className="p-4" id="assessment">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock size={16} className="text-gold" aria-hidden="true" />
                <h2 className="title-1">Timed assessment · {lesson.timedAssessment.minutes} minutes</h2>
              </div>
              {timer === null ? (
                <Button size="sm" onClick={() => setTimer(lesson.timedAssessment.minutes * 60)}>
                  Start timer
                </Button>
              ) : (
                <Badge tone={timer === 0 ? "neutral" : "gold"}>
                  {String(Math.floor(timer / 60)).padStart(2, "0")}:{String(timer % 60).padStart(2, "0")}
                </Badge>
              )}
            </div>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted">
              {lesson.timedAssessment.tasks.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ol>
            <p className="caption-5 mt-2 text-dim">The timer runs in this tab only. It is a study aid, not a server record.</p>
          </Panel>

          <Panel className="p-4" id="boss">
            <div className="flex items-center gap-2">
              <Medal size={16} className="text-gold" aria-hidden="true" />
              <h2 className="title-1">Boss challenge</h2>
            </div>
            <p className="title-3 mt-1">{lesson.bossChallenge.title}</p>
            <p className="body-6 mt-1 text-muted">{lesson.bossChallenge.prompt}</p>
            <p className="caption-2 mt-2 rounded-lg border border-[#1c5c38] bg-[#082417] p-2 text-[#9fe0bd]">
              Pass mark: {lesson.bossChallenge.pass}
            </p>
          </Panel>

          <Panel className="p-4">
            <h2 className="title-1">Mastery</h2>
            <p className="body-6 mt-1 text-muted">
              Pass mark {lesson.mastery.passMark}%. Evidence: {lesson.mastery.evidence.join("; ")}.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                disabled={!canComplete || status === "completed" || status === "mastered"}
                onClick={() => {
                  if (!canComplete) return;
                  const added = completeLevel(lesson.level, {
                    testsPassed: (passed ? 1 : 0) + (predictPassed ? 1 : 0),
                    testsTotal: 2,
                    quizCorrect: canComplete,
                    firstTry: true,
                  });
                  toast(added ? `Level ${lesson.level} completed.` : `Level ${lesson.level} was already completed.`, "ok");
                }}
              >
                <CheckCircle size={14} aria-hidden="true" /> {status === "mastered" ? "Mastered" : status === "completed" ? "Completed" : "Mark completed"}
              </Button>
              {!canComplete ? (
                <span className="caption-2 text-muted">
                  Pass the multiple choice quiz{passed ? "" : ` (${mcqScore}/${lesson.mcq.length} now)`} and all output predictions to complete. Until then your work is saved as studied.
                </span>
              ) : null}
              {next ? (
                <Link href={`/lesson/${next.level}`}>
                  <Button size="sm" variant="secondary">
                    Next: {next.title} <ArrowRight size={13} aria-hidden="true" />
                  </Button>
                </Link>
              ) : (
                <Link href="/roadmap">
                  <Button size="sm" variant="secondary">
                    Back to the roadmap
                  </Button>
                </Link>
              )}
            </div>
          </Panel>

          <p className="caption-5 text-center text-dim">
            Lesson {LESSONS.findIndex((item) => item.level === lesson.level) + 1} of {LESSONS.length} published lessons.
          </p>
        </div>
      </div>
    </AppShell>
  );
}
