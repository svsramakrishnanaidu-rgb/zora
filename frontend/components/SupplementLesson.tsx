"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle, Code, Lightbulb, Play, Question, X } from "@phosphor-icons/react";
import { Badge, Button, Panel, Textarea } from "@/frontend/components/ui";
import { levelStatus, useProgress } from "@/frontend/components/ProgressProvider";
import { toast } from "@/frontend/components/Toaster";
import { runInSandbox } from "@/frontend/lib/runner";
import type { SupplementLesson as SupplementLessonData } from "@/packages/curriculum/supplement-data";

const CodeEditor = dynamic(() => import("@/frontend/components/CodeEditor").then((mod) => mod.CodeEditor), {
  ssr: false,
  loading: () => <div className="min-h-[240px] animate-pulse rounded-xl border border-line bg-abyss" aria-busy="true" aria-label="Loading the editor" />,
});

const UNDEFINED_MESSAGE = "Your function calculated a value but returned nothing. What will the caller receive?";

function canonical(value: unknown): string {
  if (value === "__zora_undefined__" || value === undefined) return "__undefined__";
  if (typeof value === "number" && !Number.isFinite(value)) return `__number__${String(value)}`;
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "__undefined__";
}

function show(value: unknown): string {
  if (value === undefined || value === "__zora_undefined__") return "undefined";
  try {
    return typeof value === "string" ? value : JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function fnName(code: string | undefined, fallback = "solve"): string {
  const match = code?.match(/function\s+([A-Za-z_$][\w$]*)/);
  return match?.[1] ?? fallback;
}

type RunRow = { input: string; expected: string; actual: string; pass: boolean };

export function SupplementLessonView({ lesson }: { lesson: SupplementLessonData }) {
  const { progress, markLevelDone, unmarkLevelDone, completeLevel } = useProgress();
  const status = levelStatus(progress, lesson.level);
  const done = status !== "none";
  const studied = Boolean(progress.lessonsDone[String(lesson.level)]);
  const [hadFailure, setHadFailure] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  const [code, setCode] = useState(lesson.challenge.starterCode ?? "");
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<RunRow[] | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [choice, setChoice] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [verdict, setVerdict] = useState<{ correct: boolean; rationale: string } | null>(null);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [notes, setNotes] = useState(() => {
    if (typeof window === "undefined") return "";
    return window.localStorage.getItem(`zora.supplement.notes.${lesson.level}`) ?? "";
  });

  const callable = useMemo(() => fnName(lesson.walkthrough?.javascript, "solve"), [lesson.walkthrough?.javascript]);
  const isLab = lesson.challenge.type === "javascript" && Boolean(lesson.challenge.starterCode);

  const run = async () => {
    if (busy || !isLab) return;
    setBusy(true);
    setRunError(null);
    setRows(null);
    try {
      const tests = lesson.challenge.tests;
      const result = await runInSandbox(code, "solve", tests.map((test) => test.args), 3000);
      if (result.error) {
        setRunError(result.error === "timeout" ? "Your code took too long. Check for a loop that never ends." : result.error);
      }
      const nextRows = tests.map((test, index) => {
          const actual = result.results[index];
          const raw = actual?.value;
          let actualText: string;
          if (actual?.error) actualText = `Error: ${actual.error}`;
          else if (raw === "__zora_undefined__") actualText = UNDEFINED_MESSAGE;
          else {
            try {
              actualText = show(JSON.parse(raw ?? "null"));
            } catch {
              actualText = show(raw);
            }
          }
          const expectedKey = canonical(test.expected);
          const actualKey = actual && !actual.error ? canonical(JSON.parse(raw ?? "null")) : "";
          return {
            input: `solve(${test.args.map((arg) => show(arg)).join(", ")})`,
            expected: show(test.expected),
            actual: actual ? actualText : "No result",
            pass: Boolean(actual) && !actual.error && actualKey === expectedKey,
          };
      });
      if (result.error || nextRows.some((row) => !row.pass)) setHadFailure(true);
      setRows(nextRows);
    } catch (error) {
      setHadFailure(true);
      setRunError(error instanceof Error && error.message === "timeout" ? "Your code took too long. Check for a loop that never ends." : error instanceof Error ? error.message : "The code did not run.");
    } finally {
      setBusy(false);
    }
  };

  const checkQuiz = async () => {
    if (!choice || checking) return;
    setChecking(true);
    setQuizError(null);
    setVerdict(null);
    try {
      const response = await fetch("/api/lessons/check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ lessonId: lesson.lessonId, choiceId: choice }),
      });
      const data = (await response.json()) as { correct?: boolean; rationale?: string; error?: string };
      if (!response.ok || typeof data.correct !== "boolean") {
        setQuizError(data.error ?? "The answer could not be checked. Try again when you are online.");
      } else {
        if (!data.correct) setHadFailure(true);
        setVerdict({ correct: data.correct, rationale: data.rationale ?? "" });
      }
    } catch {
      setQuizError("You seem to be offline. The practice check needs a connection.");
    } finally {
      setChecking(false);
    }
  };

  const saveNotes = (value: string) => {
    setNotes(value);
    try {
      window.localStorage.setItem(`zora.supplement.notes.${lesson.level}`, value);
    } catch {
      // Storage can be full or blocked; the notes stay in this tab.
    }
  };

  const toggleDone = () => {
    if (studied) {
      unmarkLevelDone(lesson.level);
      toast("Level removed from studied.", "info");
    } else {
      markLevelDone(lesson.level);
      toast(`Level ${lesson.level} saved as studied. Practice only.`, "ok");
    }
  };

  const tests = lesson.challenge.tests;
  const testsPassed = rows !== null && rows.length === tests.length && rows.every((row) => row.pass);
  const quizCorrect = verdict?.correct === true;
  const canComplete = quizCorrect && (!isLab || testsPassed);

  const complete = () => {
    if (!canComplete) return;
    const firstTry = !hadFailure;
    const added = completeLevel(lesson.level, {
      testsPassed: isLab ? rows?.filter((row) => row.pass).length ?? 0 : 0,
      testsTotal: isLab ? tests.length : 0,
      quizCorrect,
      firstTry,
    });
    toast(added ? `Level ${lesson.level} completed.` : `Level ${lesson.level} was already completed.`, "ok");
    if (isLab && tests.length > 0) {
      // Keep the evidence on the lesson after marking it complete.
      return;
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="violet">Level {lesson.level}</Badge>
            <Badge tone="neutral">{lesson.module}</Badge>
            {status === "studied" ? <Badge tone="neutral">Studied</Badge> : null}
            {status === "completed" ? <Badge tone="mint">Completed</Badge> : null}
            {status === "mastered" ? <Badge tone="gold">Mastered</Badge> : null}
          </div>
          <h1 className="heading-4 mt-2">{lesson.title}</h1>
          <p className="caption-2 mt-1 text-muted">
            Requires {lesson.prereqs.length > 0 ? lesson.prereqs.map((id) => `Level ${id}`).join(", ") : "no earlier level"} · Lesson {lesson.lessonId}
          </p>
        </div>
        <Button size="sm" variant={done ? "secondary" : "primary"} onClick={toggleDone}>
          {studied ? "Undo studied" : "Mark as studied"}
        </Button>
      </div>

      <div className="mt-4 space-y-3">
        <Panel className="p-4">
          <h2 className="title-1">Beginner view</h2>
          <p className="body-6 mt-2 text-ink">{lesson.beginnerView}</p>
        </Panel>

        <Panel className="p-4">
          <h2 className="title-1">Concept</h2>
          <p className="body-6 mt-2 text-muted">{lesson.concept}</p>
        </Panel>

        {lesson.commonMistakes.length > 0 ? (
          <Panel className="p-4">
            <h2 className="title-1">Common mistakes</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
              {lesson.commonMistakes.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </Panel>
        ) : null}

        <Panel className="p-4">
          <h2 className="title-1">Worked example</h2>
          <p className="body-6 mt-2 text-muted">{lesson.workedExample}</p>
        </Panel>

        {lesson.walkthrough ? (
          <Panel className="p-4">
            <div className="flex items-center gap-2">
              <Code size={16} className="text-cyan" aria-hidden="true" />
              <h2 className="title-1">{lesson.walkthrough.heading}</h2>
            </div>
            <p className="body-6 mt-2 text-muted">{lesson.walkthrough.explanation}</p>
            <pre className="mt-2 overflow-x-auto rounded-lg border border-line bg-abyss p-3 font-mono text-xs leading-relaxed text-[#c8d6ec]">
              {lesson.walkthrough.javascript}
            </pre>
            <ul className="mt-2 space-y-0.5 font-mono text-xs text-muted">
              {lesson.walkthrough.examples.map((example, index) => (
                <li key={index}>
                  {callable}({example.args.map((arg) => show(arg)).join(", ")}) → {show(example.expected)}
                </li>
              ))}
            </ul>
          </Panel>
        ) : null}

        <Panel className="p-4" id="challenge">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="title-1">Your challenge</h2>
            <Badge tone="neutral">{lesson.challenge.type === "javascript" ? "JavaScript lab" : lesson.challenge.type === "project" ? "Project" : "Guided practice"}</Badge>
          </div>
          <p className="body-6 mt-2 text-muted">{lesson.challenge.instructions}</p>

          {isLab ? (
            <>
              <div className="mt-3 overflow-hidden rounded-xl border border-line">
                <CodeEditor
                  value={code}
                  language="javascript"
                  fontSize={14}
                  onChange={setCode}
                  onRunShortcut={() => void run()}
                  ariaLabel={`${lesson.title} JavaScript editor`}
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={() => void run()} disabled={busy}>
                  <Play size={13} weight="fill" aria-hidden="true" /> {busy ? "Running…" : "Run tests"}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => { setCode(lesson.challenge.starterCode ?? ""); setRows(null); setRunError(null); }}>
                  Reset code
                </Button>
              </div>
              {runError ? <p className="caption-2 mt-2 rounded border border-[#6a2530] bg-[#2a0d12] p-2 text-[#ffb3b3]">{runError}</p> : null}
              {rows ? (
                <div className="mt-3 space-y-1.5">
                  <p className="caption-3 text-muted">
                    {rows.filter((row) => row.pass).length} of {rows.length} checks pass.
                  </p>
                  {rows.map((row, index) => (
                    <div key={index} className={`rounded-lg border p-2 font-mono text-xs ${row.pass ? "border-[#1c5c38] bg-[#082417] text-[#9fe0bd]" : "border-[#6a2530] bg-[#2a0d12] text-[#ffb3b3]"}`}>
                      <p>{row.input}</p>
                      <p>expected: {row.expected}</p>
                      <p>got: {row.actual}</p>
                    </div>
                  ))}
                </div>
              ) : null}
            </>
          ) : (
            <div className="mt-3">
              <label htmlFor={`supplement-notes-${lesson.level}`} className="caption-4 text-dim">
                Your plan or answer (saved on this device)
              </label>
              <Textarea
                id={`supplement-notes-${lesson.level}`}
                className="mt-1"
                rows={5}
                value={notes}
                onChange={(event) => saveNotes(event.target.value)}
                placeholder="Write your plan, proof or pseudocode here."
              />
            </div>
          )}

          <div className="mt-3">
            <Button size="sm" variant="secondary" onClick={() => setHintOpen((value) => !value)} aria-expanded={hintOpen}>
              <Lightbulb size={13} aria-hidden="true" /> {hintOpen ? "Hide hint" : "Need a hint?"}
            </Button>
            {hintOpen ? <p className="caption-2 mt-2 rounded-lg border border-line-soft bg-abyss p-2 text-muted">{lesson.challenge.hint}</p> : null}
          </div>

          {isLab && tests.length > 0 ? (
            <p className="caption-5 mt-2 text-dim">
              The checker runs {tests.length} case{tests.length === 1 ? "" : "s"} in a sandbox, including extra cases beyond the examples.
            </p>
          ) : null}
        </Panel>

        <Panel className="p-4" id="quiz">
          <div className="flex items-center gap-2">
            <Question size={16} className="text-violet" aria-hidden="true" />
            <h2 className="title-1">Check your understanding</h2>
          </div>
          <p className="title-4 mt-2">{lesson.quiz.question}</p>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {lesson.quiz.options.map((option) => {
              const picked = choice === option.id;
              const state = verdict && picked ? (verdict.correct ? "border-[#1c5c38] bg-[#082417] text-[#9fe0bd]" : "border-[#6a2530] bg-[#2a0d12] text-[#ffb3b3]") : picked ? "border-electric bg-panel-2 text-ink" : "border-line-soft text-muted hover:text-ink";
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => { setChoice(option.id); setVerdict(null); setQuizError(null); }}
                  aria-pressed={picked}
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-left text-sm ${state}`}
                >
                  <span className="font-semibold text-dim">{option.id}</span>
                  <span>{option.text}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => void checkQuiz()} disabled={!choice || checking}>
              {checking ? "Checking…" : "Check answer"}
            </Button>
            {verdict ? (
              <span className={`caption-2 flex items-start gap-1.5 ${verdict.correct ? "text-mint" : "text-[#ffb3b3]"}`}>
                {verdict.correct ? <Check size={13} className="mt-0.5" aria-hidden="true" /> : <X size={13} className="mt-0.5" aria-hidden="true" />}
                {verdict.correct ? "Correct. " : "Not quite. "}
                {verdict.rationale}
              </span>
            ) : null}
            {quizError ? <span className="caption-2 text-[#ffb3b3]">{quizError}</span> : null}
          </div>
        </Panel>

        {lesson.furtherReading.length > 0 ? (
          <Panel className="p-4">
            <h2 className="title-1">Further reading</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {lesson.furtherReading.map((url) => (
                <li key={url}>
                  <a href={url} target="_blank" rel="noopener noreferrer" className="text-cyan hover:underline">
                    {url.replace("https://", "")}
                  </a>
                </li>
              ))}
            </ul>
          </Panel>
        ) : null}

        <Panel className="p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={complete} disabled={!canComplete || status === "completed" || status === "mastered"}>
              <CheckCircle size={14} aria-hidden="true" /> {status === "mastered" ? "Mastered" : status === "completed" ? "Completed" : "Mark completed"}
            </Button>
            {!canComplete && status !== "completed" && status !== "mastered" ? (
              <span className="caption-2 text-muted">
                {isLab && !testsPassed ? `Pass all ${tests.length} tests` : ""}
                {isLab && !testsPassed && !quizCorrect ? " and " : ""}
                {!quizCorrect ? "answer the quiz correctly" : ""} to complete this level. Until then your work is saved as practice.
              </span>
            ) : null}
            {lesson.level > 0 ? (
              <Link href={`/lesson/${lesson.level - 1}`}>
                <Button size="sm" variant="secondary">
                  <ArrowLeft size={13} aria-hidden="true" /> Previous level
                </Button>
              </Link>
            ) : null}
            {lesson.level < 125 ? (
              <Link href={`/lesson/${lesson.level + 1}`}>
                <Button size="sm" variant="secondary">
                  Next level <ArrowRight size={13} aria-hidden="true" />
                </Button>
              </Link>
            ) : (
              <Link href="/roadmap">
                <Button size="sm" variant="secondary">
                  <BookOpen size={13} aria-hidden="true" /> Back to the roadmap
                </Button>
              </Link>
            )}
          </div>
        </Panel>
      </div>
    </>
  );
}
