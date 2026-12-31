"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowClockwise,
  ArrowLeft,
  ArrowsOut,
  BookmarkSimple,
  CornersIn,
  CheckCircle,
  Clock,
  Flask,
  Lightbulb,
  LockSimple,
  Play,
  Sparkle,
  Terminal,
  TextAa,
  XCircle,
} from "@phosphor-icons/react";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { ModerationNoticeBanner, useModerationStanding } from "@/frontend/components/moderation/ModerationNotice";

const CodeEditor = dynamic(() => import("@/frontend/components/CodeEditor").then((mod) => mod.CodeEditor), {
  ssr: false,
  loading: () => <div className="h-full min-h-[240px] animate-pulse rounded-xl bg-[#0a1120]" aria-hidden="true" />,
});
import { toast } from "@/frontend/components/Toaster";
import { Badge, Button, Panel } from "@/frontend/components/ui";
import { gradeTask, hasGrader } from "@/packages/curriculum/v2/grading";
import {
  ALL_TRACKS,
  DEDUCTION_CAP,
  FAILURES_PER_CHARGE,
  FREE_HINTS,
  HINT_COST,
  MAX_ATTEMPT_MINUTES,
  OVERTIME_COST_PER_MINUTE,
  attemptActiveMs,
  attemptRemainingMs,
  hintsUsed,
  nextStep,
  suggestedMinutes,
  xpAvailable,
  type Attempt,
  type XpEntry,
} from "@/packages/curriculum/v2/engine";
import { editorLanguageFor, starterFor } from "@/packages/curriculum/v2/starters";
import { useBookmarks } from "@/frontend/lib/bookmarks";
import { useZeoActiveTask } from "@/frontend/lib/zeo/activeTask";

export type TrackPayload = {
  kind: "track";
  track: {
    id: string;
    language: string;
    path: string;
    focus: string;
    setup: { tools: string; run: string; sample: string; explanation: string; tip: string; reference: string };
    units: { number: number; title: string; focus: string }[];
  };
  unit: { number: number; title: string; focus: string } | null;
  total: number;
  task: {
    id: string;
    n: number;
    unit?: number;
    page?: number;
    minutes: number;
    kind?: string;
    title: string;
    concept: string;
    question: string;
    hint: string;
    checks: { input: string; expected: string | number }[];
    syntax?: string;
    difficulty?: string;
    learningObjective?: string;
    example?: string;
    expectedOutput?: string;
    starterCode?: string;
    previewMarkup?: string;
    curriculumVersion?: number;
    exerciseVersion?: string;
    xpReward?: number;
    freeHints?: number;
    sqlMode?: string;
  };
};

export type LabPayload = {
  kind: "lab";
  total: number;
  lab: {
    id: string;
    n: number;
    minutes: number;
    primaryTrack: string;
    title: string;
    concept: string;
    question: string;
    hint: string;
    checks: { input: string; expected: string | number }[];
    projectId: string;
    projectTitle: string;
    projectGoal: string;
    featureId: string;
    featureName: string;
    featureRule: string;
    featureRoute: string;
    featureInputs: { name: string; min: number; max: number }[];
    featureCases: { input: string; expected: string | number }[];
  };
};

export type TaskPayload = TrackPayload | LabPayload;

type Tab = "output" | "tests" | "hints" | "zeo";

type RunOutput = {
  lines: string[];
  error: string | null;
  ms: number;
  compileError?: string;
  runError?: string;
  runner?: string;
  sqlFields?: string[];
  sqlRows?: Record<string, unknown>[];
  kind?: string;
  executedInput?: string;
  inputSource?: "custom" | "first-sample";
  actual?: string;
  validationError?: string;
};

type CheckRow = { label: string; pass: boolean; expected?: string; actual?: string };

type TaskLogItem = { id: string; n: number; unit: number; title: string; minutes: number; kind: string };
type TaskLogUnit = { number: number; title: string; focus: string };

const TRACK_NAMES: Record<string, string> = {
  C: "C",
  CPP: "C++",
  JAVA: "Java",
  PY: "Python",
  HTML: "HTML",
  CSS: "CSS",
  JS: "JavaScript",
  TS: "TypeScript",
  PHP: "PHP",
  CS: "C#",
  RB: "Ruby",
  GO: "Go",
  RS: "Rust",
  KT: "Kotlin",
  SQL: "SQL",
};

const FILENAMES: Record<string, string> = {
  C: "main.c",
  CPP: "main.cpp",
  JAVA: "Main.java",
  PY: "main.py",
  HTML: "index.html",
  CSS: "styles.css",
  JS: "main.js",
  TS: "main.ts",
  PHP: "main.php",
  CS: "Program.cs",
  RB: "main.rb",
  GO: "main.go",
  RS: "main.rs",
  KT: "Main.kt",
  SQL: "query.sql",
  LAB: "feature.js",
};

function categoryOf(track: string): { label: string; href: string } {
  if ((ALL_TRACKS as readonly string[]).includes(track)) {
    const dsa = ["C", "CPP", "JAVA", "PY"].includes(track);
    return dsa ? { label: "DSA", href: "/learn?category=dsa" } : { label: "Full Stack", href: "/learn?category=fullstack" };
  }
  return { label: "Practice", href: "/practice" };
}

function fmtMs(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function difficultyOf(n: number): { label: string; tone: "mint" | "gold" | "violet" } {
  if (n <= 33) return { label: "Easy", tone: "mint" };
  if (n <= 66) return { label: "Medium", tone: "gold" };
  return { label: "Hard", tone: "violet" };
}

/**
 * Shared learning workspace for all active languages and the practical labs.
 * Desktop: left task brief 25%, center editor 48%, right output 27%.
 * Mobile: stacked tabs and panels.
 */
export function TaskWorkspace({
  payload,
  review = false,
  locked = false,
  lockedReason,
}: {
  payload: TaskPayload;
  review?: boolean;
  locked?: boolean;
  lockedReason?: string;
}) {
  const {
    progress,
    ready,
    v2SaveDraft,
    v2UseHint,
    v2RefundHint,
    v2ApplyCheckOutcome,
    v2StartAttempt,
    v2PauseAttempt,
    v2ResumeAttempt,
    v2SettleAttempt,
    v2SetLastTask,
  } = useProgress();
  const editorFontSize = progress.settings.editorFontSize;
  const v2 = progress.v2;
  const router = useRouter();
  const pathname = usePathname();
  const { ids: bookmarks, toggle: toggleBookmark } = useBookmarks();

  const isTrack = payload.kind === "track";
  const task = isTrack ? payload.task : payload.lab;
  const taskId = task.id;
  const track = isTrack ? payload.track.id : payload.lab.primaryTrack;
  const minutes = suggestedMinutes(task.minutes);
  const editorLang = editorLanguageFor(isTrack ? track : "JS");
  const runKey = isTrack ? track : "LAB";
  const filename = FILENAMES[runKey] ?? "main.txt";
  const difficulty = difficultyOf(task.n);

  const completed = Boolean(v2.completions[taskId]);
  const attempt = v2.attempts[taskId];
  const attemptRunning = Boolean(attempt && !attempt.frozen && attempt.lastTickAt !== null && !review && !completed && !locked);
  const [code, setCode] = useState("");
  const [stdinInput, setStdinInput] = useState("");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [runOutput, setRunOutput] = useState<RunOutput | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<{ status: string; message: string; results: CheckRow[] } | null>(null);
  const isProject = payload.kind === "track" && payload.task.kind === "project";
  const [capstoneRepo, setCapstoneRepo] = useState("");
  const [capstoneNotes, setCapstoneNotes] = useState("");
  const [capstoneBusy, setCapstoneBusy] = useState(false);
  const [capstoneMessage, setCapstoneMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isProject) return;
    let alive = true;
    fetch(`/api/curriculum/evidence?taskId=${encodeURIComponent(taskId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { submissions?: { status?: string; repoUrl?: string }[] } | null) => {
        if (!alive || !data?.submissions?.length) return;
        const latest = data.submissions[0];
        setCapstoneMessage(`Current review status: ${latest.status ?? "pending"}.`);
        if (latest.repoUrl) setCapstoneRepo(latest.repoUrl);
      })
      .catch(() => {
        /* account storage may not be configured; submission still explains */
      });
    return () => {
      alive = false;
    };
  }, [isProject, taskId]);

  const submitCapstone = async () => {
    if (capstoneBusy) return;
    if (capstoneNotes.trim().length < 20) {
      setCapstoneMessage("Describe your project and verification in at least 20 characters.");
      return;
    }
    setCapstoneBusy(true);
    try {
      const res = await fetch("/api/curriculum/evidence", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          taskId,
          repoUrl: capstoneRepo.trim() || undefined,
          notes: capstoneNotes.trim(),
          evidence: { notes: capstoneNotes.trim(), source: code.slice(0, 20000) },
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string; status?: string };
      if (!res.ok) {
        setCapstoneMessage(data.message ?? data.error ?? "Submission failed. Sign in and try again.");
      } else {
        setCapstoneMessage(data.message ?? `Submitted. Status: ${data.status ?? "pending"}.`);
        toast("Project evidence saved for review.", "info");
      }
    } catch {
      setCapstoneMessage("The submission could not be sent. Your draft is kept.");
    } finally {
      setCapstoneBusy(false);
    }
  };
  const [shownHints, setShownHints] = useState(0);
  const [confirmHint, setConfirmHint] = useState(false);
  const [reward, setReward] = useState<{ awarded: number; leveledUp: boolean; mastery: string | null } | null>(null);
  const [advanceHref, setAdvanceHref] = useState<string | null>(null);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [retryNotice, setRetryNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("output");
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenTab, setFullscreenTab] = useState<"input" | "output" | "tests">("input");
  const moderationStanding = useModerationStanding(fullscreen);
  const [logTasks, setLogTasks] = useState<TaskLogItem[]>([]);
  const [logUnits, setLogUnits] = useState<TaskLogUnit[]>([]);
  const [logSearch, setLogSearch] = useState("");
  const [logFilter, setLogFilter] = useState<"all" | "done" | "open" | "bookmarked">("all");
  const [logOpen, setLogOpen] = useState(false);
  const [leftWidth, setLeftWidth] = useState(25);
  const [rightWidth, setRightWidth] = useState(27);
  const advanceTimer = useRef<number | null>(null);
  const activeTaskRef = useRef(taskId);
  const checkSeq = useRef(0);
  const runSeq = useRef(0);
  const checkingRef = useRef(false);
  const runningRef = useRef(false);
  const runControllerRef = useRef<AbortController | null>(null);
  const pausedByRunRef = useRef(false);
  activeTaskRef.current = taskId;
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const tabIdRef = useRef<string>(crypto.randomUUID());
  const infraPausedRef = useRef(false);
  const saveTimer = useRef<number | null>(null);
  const latestCode = useRef(code);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const fullscreenReturnScrollRef = useRef(0);
  latestCode.current = code;

  const exitFullscreen = useCallback(() => {
    const returnScroll = fullscreenReturnScrollRef.current;
    setFullscreen(false);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLButtonElement>('[data-testid="learn-fullscreen-toggle"]')?.focus({ preventScroll: true });
        window.scrollTo(0, returnScroll);
      });
    });
  }, []);

  const toggleFullscreen = () => {
    if (fullscreen) {
      exitFullscreen();
      return;
    }
    fullscreenReturnScrollRef.current = window.scrollY;
    setFullscreenTab(tab === "tests" ? "tests" : tab === "output" && (runOutput !== null || checkResult !== null) ? "output" : "input");
    setFullscreen(true);
  };

  /* Fullscreen owns the viewport: lock page scroll and close on Esc. */
  useEffect(() => {
    if (!fullscreen) return;
    document.documentElement.classList.add("learn-editor-fullscreen-active");
    document.body.classList.add("learn-editor-fullscreen-active");
    document.body.dataset.learnFullscreen = "true";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      exitFullscreen();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.documentElement.classList.remove("learn-editor-fullscreen-active");
      document.body.classList.remove("learn-editor-fullscreen-active");
      delete document.body.dataset.learnFullscreen;
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [fullscreen, exitFullscreen]);

  const firstSampleInput = useMemo(() => {
    if (isTrack) return String(task.checks[0]?.input ?? "");
    return String(payload.lab.featureCases[0]?.input ?? "");
  }, [isTrack, task, payload]);

  /* Professor Zora receives the active task, current code and latest error. */
  const lastCheck = checkResult
    ? `${checkResult.status}: ${checkResult.message} ${
        checkResult.results
          .filter((row) => !row.pass)
          .slice(0, 3)
          .map((row) => `${row.label}: expected ${row.expected ?? "?"}, got ${row.actual ?? "?"}`)
          .join("; ")
      }`.trim().slice(0, 800)
    : runOutput?.error
      ? `Run error: ${runOutput.error}`.slice(0, 800)
      : undefined;
  const zeoContext = useMemo(
    () => ({
      page: pathname,
      questCode: taskId,
      questTitle: `${taskId} · ${task.title}`,
      goal: task.question,
      concept: task.concept,
      hint: task.hint,
      code: code.slice(0, 12000),
      lastCheck,
    }),
    [pathname, taskId, task, code, lastCheck],
  );
  useZeoActiveTask(locked ? null : zeoContext);

  /* Draft load: one task, one saved draft or its starter scaffold. */
  useEffect(() => {
    const initialCode = isTrack && "starterCode" in task && typeof task.starterCode === "string" ? task.starterCode : starterFor(taskId);
    setCode(v2.drafts[taskId] ?? initialCode);
    // TypeScript Run Code starts empty: the server uses the first sample only
    // when no custom input exists, or when the learner presses Use first sample.
    setStdinInput(runKey === "TS" ? "" : firstSampleInput);
    setSaveStatus("idle");
    setRunOutput(null);
    setPreviewHtml(null);
    setCheckResult(null);
    setReward(null);
    setConfirmHint(false);
    setResetConfirm(false);
    setRetryNotice(null);
    setAdvanceHref(null);
    setTab("output");
    setFullscreen(false);
    setFullscreenTab("input");
    setChecking(false);
    setRunning(false);
    checkingRef.current = false;
    runningRef.current = false;
    pausedByRunRef.current = false;
    runControllerRef.current?.abort();
    runControllerRef.current = null;
    runSeq.current += 1;
    checkSeq.current += 1;
    if (advanceTimer.current) {
      window.clearTimeout(advanceTimer.current);
      advanceTimer.current = null;
    }
    const focusTimer = window.setTimeout(() => headingRef.current?.focus(), 60);
    return () => {
      window.clearTimeout(focusTimer);
      if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
      runControllerRef.current?.abort();
      runControllerRef.current = null;
      pausedByRunRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);

  /* Task log metadata for the current language. */
  useEffect(() => {
    if (!isTrack) {
      setLogTasks([]);
      setLogUnits([]);
      return;
    }
    let alive = true;
    fetch(`/api/curriculum/track?track=${encodeURIComponent(track)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { tasks?: TaskLogItem[]; units?: TaskLogUnit[] } | null) => {
        if (!alive || !data) return;
        setLogTasks(data.tasks ?? []);
        setLogUnits(data.units ?? []);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [isTrack, track]);

  /* Previously purchased or viewed hints stay visible after refresh and login. */
  useEffect(() => {
    setShownHints(Math.min(5, hintsUsed(v2, taskId)));
  }, [taskId, v2.hints[taskId]]);

  useEffect(() => {
    if (shownHints >= 5) setConfirmHint(false);
  }, [shownHints]);

  /* Remember the last open selection for the Resume card. Reviewing a finished
   * task must not change the active track or send Continue Learning elsewhere. */
  useEffect(() => {
    if (!ready || locked || review || completed) return;
    v2SetLastTask(taskId, isTrack ? track : null);
  }, [ready, locked, review, completed, taskId, isTrack, track, v2SetLastTask]);

  /*
   * Automatic attempt lifecycle:
   *  - A new eligible task starts its timer without a manual Start click.
   *  - A paused attempt resumes when the task is visible and not being graded.
   *  - A short localStorage claim stops duplicate starts when two tabs open
   *    the same task at the same moment.
   *  - Locked, review and completed tasks never start a timer.
   */
  useEffect(() => {
    if (!ready || locked || review || completed || attempt?.frozen) return;
    if (checking || running || infraPausedRef.current) return;
    if (document.visibilityState === "hidden") return;
    if (!attempt) {
      const claimKey = `zora.attempt.auto:${taskId}`;
      try {
        const raw = window.localStorage.getItem(claimKey);
        const [owner, at] = raw ? raw.split(":") : ["", "0"];
        if (owner && owner !== tabIdRef.current && Date.now() - Number(at) < 2000) return;
        window.localStorage.setItem(claimKey, `${tabIdRef.current}:${Date.now()}`);
      } catch {
        /* If storage is blocked, the timer still starts for this tab. */
      }
      v2StartAttempt(taskId, minutes);
    } else if (attempt.lastTickAt === null) {
      v2ResumeAttempt(taskId);
    }
  }, [ready, taskId, locked, review, completed, attempt, checking, running, minutes, v2StartAttempt, v2ResumeAttempt]);

  /* Overtime settles once every 20 seconds while the clock runs. */
  useEffect(() => {
    if (!attemptRunning) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const result = v2SettleAttempt(taskId);
      if (result.charged > 0) toast(`Overtime: -${result.charged} XP`, "warn");
      if (result.frozen) toast("Attempt frozen at 60 minutes. Your code is kept.", "warn");
    }, 20_000);
    return () => window.clearInterval(id);
  }, [attemptRunning, taskId, v2SettleAttempt]);

  /* Hidden tab, page hide and task switch pause the clock and settle charges. */
  useEffect(() => {
    if (!attemptRunning) return;
    const pause = () => {
      const result = v2SettleAttempt(taskId);
      v2PauseAttempt(taskId);
      if (result.frozen) toast("Attempt frozen at 60 minutes. Your code is kept.", "warn");
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") pause();
      else v2ResumeAttempt(taskId);
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", pause);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", pause);
    };
  }, [attemptRunning, taskId, v2PauseAttempt, v2ResumeAttempt, v2SettleAttempt]);

  const saveNow = useCallback(
    (value: string) => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      setSaveStatus("saving");
      v2SaveDraft(taskId, value);
      saveTimer.current = window.setTimeout(() => setSaveStatus("saved"), 350);
    },
    [taskId, v2SaveDraft],
  );

  const onCodeChange = useCallback(
    (value: string) => {
      setCode(value);
      setSaveStatus("saving");
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => {
        v2SaveDraft(taskId, value);
        setTimeout(() => setSaveStatus("saved"), 250);
      }, 900);
    },
    [taskId, v2SaveDraft],
  );

  useEffect(() => {
    return () => {
      if (saveTimer.current) {
        window.clearTimeout(saveTimer.current);
        if (latestCode.current) v2SaveDraft(taskId, latestCode.current);
      }
      // Leaving a task pauses its clock so wall time away is never billed.
      v2PauseAttempt(taskId);
    };
  }, [taskId, v2SaveDraft, v2PauseAttempt]);

  const hintPrompts = useMemo(() => {
    const first = task.checks[0];
    return [
      task.hint,
      `Read the goal again and name the input and the output. Connect them to this idea: ${task.concept}`,
      first
        ? `Work the first public example by hand: input "${first.input}" should give "${first.expected}". Write the steps before you code.`
        : "Work one small example by hand before you code.",
      `Compare your last error or wrong result with this idea: ${task.concept}`,
      "Test the smallest public example first, then run Check Answer again.",
    ];
  }, [task]);

  const budgetMs = minutes * 60_000;
  const overtimeMinutes = attempt ? Math.max(0, Math.min(MAX_ATTEMPT_MINUTES, Math.floor(attempt.activeMs / 60_000)) - attempt.minutes) : 0;

  const next = nextStep(v2, isTrack ? track : null);

  const retryFresh = () => {
    setRetryNotice(null);
    infraPausedRef.current = false;
    v2StartAttempt(taskId, minutes);
  };

  const restartAttempt = () => {
    if (locked || review) return;
    // Keep the learner's code and draft. Only the timer and its overtime
    // ledger prefix reset, so no minute can be charged twice.
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    v2SaveDraft(taskId, latestCode.current || code);
    infraPausedRef.current = false;
    v2StartAttempt(taskId, minutes);
    setRetryNotice(null);
    setCheckResult(null);
    setTab("output");
    toast("Attempt restarted. Your code is kept and the timer is reset.", "info");
  };

  const buildPreview = (source: string) => {
    if (runKey === "HTML") return source;
    const fixtureMarkup = isTrack && "previewMarkup" in task && typeof task.previewMarkup === "string"
      ? task.previewMarkup
      : `<article><h2>Preview heading</h2><p class="note">Sample paragraph to test your styles.</p><p>Second paragraph.</p><button>Button</button></article>`;
    return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0}</style><style>${source.replace(/<\/style/gi, "<\\/style")}</style></head><body>${fixtureMarkup}</body></html>`;
  };

  const runCode = async () => {
    if (runningRef.current || checkingRef.current) return;
    runningRef.current = true;
    setRunning(true);
    setRunOutput(null);
    setPreviewHtml(null);
    setTab("output");
    setFullscreenTab("output");
    const seq = ++runSeq.current;
    const requestTask = taskId;
    const wasRunning = attemptRunning;
    if (attemptRunning) {
      pausedByRunRef.current = true;
      v2PauseAttempt(taskId);
    }
    runControllerRef.current?.abort();
    const controller = new AbortController();
    runControllerRef.current = controller;
    try {
      if (runKey === "HTML" || runKey === "CSS") {
        setPreviewHtml(buildPreview(code));
        setRunOutput({ lines: ["Live preview updated."], error: null, ms: 0, runner: "browser-preview", kind: "preview" });
        return;
      }
      const response = await fetch("/api/curriculum/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ taskId, code, stdin: stdinInput }),
        signal: controller.signal,
      });
      const data = (await response.json()) as {
        ok?: boolean;
        kind?: string;
        stdout?: string;
        stderr?: string;
        compileError?: string;
        runError?: string;
        exitCode?: number | null;
        timedOut?: boolean;
        ms?: number;
        runner?: string;
        message?: string;
        error?: string;
        fields?: string[];
        rows?: Record<string, unknown>[];
        actual?: string;
        executedInput?: string;
        inputSource?: "custom" | "first-sample";
        validationError?: string;
      };
      // A slow reply from another request or task must never replace newer output.
      if (seq !== runSeq.current || activeTaskRef.current !== requestTask) return;
      if (!response.ok && !data.message) {
        setRunOutput({ lines: [], error: data.error ?? "Run failed.", ms: data.ms ?? 0 });
        return;
      }
      if (data.kind === "sql") {
        setRunOutput({
          lines: data.ok ? [data.actual ?? "[]"] : [],
          error: data.ok ? null : data.message ?? data.error ?? "SQL error.",
          ms: data.ms ?? 0,
          sqlFields: data.fields ?? [],
          sqlRows: data.rows ?? [],
          runner: data.runner ?? "pglite",
          kind: "sql",
        });
        return;
      }
      const hasTypeScriptResult = data.executedInput !== undefined || data.actual !== undefined;
      const lines = hasTypeScriptResult ? [] : [data.stdout ?? ""].filter((line) => line.length > 0);
      const error = data.message ?? (data.timedOut ? "The program timed out." : null);
      setRunOutput({
        lines,
        error,
        ms: data.ms ?? 0,
        compileError: data.compileError ?? "",
        runError: data.runError ?? "",
        runner: data.runner,
        kind: data.kind,
        executedInput: data.executedInput,
        inputSource: data.inputSource,
        actual: data.actual,
        validationError: data.validationError,
      });
    } catch (error) {
      if (controller.signal.aborted || seq !== runSeq.current) return;
      if (seq === runSeq.current) setRunOutput({ lines: [], error: error instanceof Error ? error.message : "Run failed.", ms: 0 });
    } finally {
      if (seq === runSeq.current) {
        runningRef.current = false;
        setRunning(false);
        if (runControllerRef.current === controller) runControllerRef.current = null;
        if (pausedByRunRef.current) {
          pausedByRunRef.current = false;
          if (wasRunning) v2ResumeAttempt(requestTask);
        }
      }
    }
  };

  const cancelRun = () => {
    if (!runningRef.current) return;
    runSeq.current += 1;
    runControllerRef.current?.abort();
    runControllerRef.current = null;
    runningRef.current = false;
    setRunning(false);
    setRunOutput({ lines: [], error: "Run cancelled.", ms: 0 });
    if (pausedByRunRef.current) {
      pausedByRunRef.current = false;
      if (!completed && !locked && !attempt?.frozen) v2ResumeAttempt(taskId);
    }
  };

  const checkAnswer = async () => {
    if (checkingRef.current || runningRef.current || locked || review || completed) return;
    if (!code.trim()) {
      setCheckResult({ status: "unavailable", message: "Write some code before you check. Blank input is not a failed check.", results: [] });
      setTab("tests");
      setFullscreenTab("tests");
      return;
    }
    checkingRef.current = true;
    const seq = ++checkSeq.current;
    const requestTask = taskId;
    const snapshot = code;
    const wasRunning = attemptRunning;
    let resultStatus: "passed" | "failed" | "unavailable" = "unavailable";
    setChecking(true);
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    v2SaveDraft(requestTask, snapshot);
    if (wasRunning) v2PauseAttempt(requestTask);
    setCheckResult(null);
    try {
      const result = await gradeTask({ taskId: requestTask, code: snapshot, language: editorLang });
      // A slow reply from another task must never change this task's result,
      // reward, timer or navigation.
      if (seq !== checkSeq.current || activeTaskRef.current !== requestTask) return;
      resultStatus = result.status;
      if (result.status === "unavailable") infraPausedRef.current = true;
      else infraPausedRef.current = false;
      setCheckResult(result);
      setTab(result.status === "passed" ? "output" : "tests");
      setFullscreenTab(result.status === "passed" ? "output" : "tests");
      const outcome = v2ApplyCheckOutcome(requestTask, result.status);
      if (result.status === "passed") {
        // Stop the timer immediately when the task is complete. The next task
        // starts its own timer after the automatic advance.
        v2PauseAttempt(requestTask);
        const award = outcome.award;
        const mastery = award?.newBadges.find((badge) => badge.startsWith("mastery:"))?.split(":")[1] ?? null;
        setReward({ awarded: award?.awarded ?? 0, leveledUp: award?.leveledUp ?? false, mastery });
        if (award && award.awarded > 0) toast(`+${award.awarded} XP`, "ok");
        if (award?.leveledUp) toast("Level up!", "ok");
        if (outcome.advanced && outcome.nextUnlocked) toast("All test cases passed. Next task unlocked.", "ok");
        let target: string | null = null;
        if (isTrack) {
          const step = nextStep(outcome.state, track);
          if (step.kind === "task" && step.track && step.n) target = `/learn/${step.track}/${step.n}`;
          else if (step.kind === "lab" && step.n) target = `/practice/${step.n}`;
          else if (step.kind === "final-dungeon") target = "/final-dungeon";
        } else {
          const labN = payload.kind === "lab" ? payload.lab.n : 0;
          target = labN < payload.total ? `/practice/${labN + 1}` : "/final-dungeon";
        }
        if (target) {
          setAdvanceHref(target);
          if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
          advanceTimer.current = window.setTimeout(() => {
            v2SaveDraft(requestTask, snapshot);
            router.push(target);
          }, 1500);
        }
      } else if (result.status === "failed") {
        const failure = outcome.failure;
        if (failure && failure.charged > 0) toast(`Failed check ${failure.count}: -${failure.charged} XP`, "warn");
        else if (failure?.warnNext) toast(`Next failed check is number ${failure.count + 1} and costs 5 XP.`, "warn");
      }
    } finally {
      if (seq === checkSeq.current) {
        checkingRef.current = false;
        setChecking(false);
        // A failed check resumes the timer. A pass keeps it stopped and an
        // infrastructure failure stays paused until the learner retries.
        if (resultStatus === "failed" && wasRunning) v2ResumeAttempt(requestTask);
      }
    }
  };

  const paidHintsBlocked = shownHints >= FREE_HINTS && xpAvailable(v2) < HINT_COST;

  const requestHint = () => {
    const current = shownHints;
    if (current >= hintPrompts.length) return;
    const number = current + 1;
    const hintText = hintPrompts[number - 1];
    if (!hintText || !String(hintText).trim()) {
      toast("This hint is not available right now. No XP was charged.", "warn");
      return;
    }
    const cost = number <= FREE_HINTS ? 0 : HINT_COST;
    if (cost > 0) {
      if (xpAvailable(v2) < HINT_COST) {
        toast("Not enough XP for another hint. Run, retry and the public checks stay free.", "warn");
        return;
      }
      setConfirmHint(true);
      setTab("hints");
      return;
    }
    const result = v2UseHint(taskId, number);
    if (result.ok) {
      setShownHints(number);
      setTab("hints");
    } else {
      toast("Not enough XP for another hint. Run, retry and the public checks stay free.", "warn");
    }
  };

  const confirmPaidHint = () => {
    setConfirmHint(false);
    const number = shownHints + 1;
    const hintText = hintPrompts[number - 1];
    if (!hintText || !String(hintText).trim()) {
      toast("This hint is not available. No XP was charged.", "warn");
      return;
    }
    const result = v2UseHint(taskId, number);
    if (result.ok) {
      if (result.charged > 0) toast(`Hint ${result.hintNumber}: -${result.charged} XP`, "info");
      // If the hint panel cannot receive the hint text, refund the charge once.
      if (!hintPrompts[result.hintNumber - 1]) {
        const refund = v2RefundHint(taskId, result.hintNumber);
        if (refund.refunded > 0) toast(`Hint delivery failed. Refunded ${refund.refunded} XP.`, "warn");
        return;
      }
      setShownHints((n) => Math.max(n, result.hintNumber));
      setTab("hints");
    } else {
      toast("Not enough XP for another hint. Run, retry and the public checks stay free.", "warn");
    }
  };

  const resetCode = () => {
    const fresh = isTrack && "starterCode" in task && typeof task.starterCode === "string" ? task.starterCode : starterFor(taskId);
    setCode(fresh);
    saveNow(fresh);
    setResetConfirm(false);
    toast("Editor reset to the starter scaffold.", "info");
  };

  const formatCode = () => {
    const tidy = code
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((line) => line.replace(/[ \t]+$/g, ""))
      .join("\n");
    setCode(tidy);
    saveNow(tidy);
    toast("Trailing spaces and line endings cleaned.", "info");
  };

  const openZeo = () => {
    setTab("zeo");
    window.dispatchEvent(new Event("zora:open-zeo"));
  };

  const startResize = (side: "left" | "right", event: React.PointerEvent) => {
    if (!gridRef.current) return;
    event.preventDefault();
    const rect = gridRef.current.getBoundingClientRect();
    const move = (e: PointerEvent) => {
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      if (side === "left") setLeftWidth(Math.min(40, Math.max(18, pct)));
      else setRightWidth(Math.min(40, Math.max(20, 100 - pct)));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const filteredLog = useMemo(() => {
    const query = logSearch.trim().toLowerCase();
    return logTasks.filter((item) => {
      if (query && !`${item.id} ${item.title}`.toLowerCase().includes(query)) return false;
      const done = Boolean(v2.completions[item.id]);
      if (logFilter === "done" && !done) return false;
      if (logFilter === "open" && done) return false;
      if (logFilter === "bookmarked" && !bookmarks.includes(item.id)) return false;
      return true;
    });
  }, [logTasks, logSearch, logFilter, v2.completions, bookmarks]);

  if (locked) {
    return (
      <Panel className="p-5">
        <Badge tone="gold">Locked</Badge>
        <h1 className="mt-2 text-xl font-semibold text-ink">{task.title}</h1>
        <p className="mt-2 text-sm text-muted">{lockedReason ?? "This task is not open yet."}</p>
        <Link href={isTrack ? `/learn/${track}` : "/practice"} className="mt-4 inline-block">
          <Button variant="secondary">Go to the next open step</Button>
        </Link>
      </Panel>
    );
  }

  const crumb = categoryOf(track);
  const categoryLabel = isTrack ? crumb.label : "Practice";
  const progressCount = isTrack ? task.n : payload.lab.n;
  const progressTotal = isTrack ? payload.total : payload.total;
  const stdinLabel = runKey === "TS" ? "Custom input (function call)" : `Standard input ${runKey === "SQL" ? "(Dataset A, B or C)" : "(custom input)"}`;

  const outputTabBody = (
    <>
      {runOutput ? (
        <>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-dim">
            <span>Run output{runOutput.ms ? ` · ${runOutput.ms} ms` : ""}</span>
            {runOutput.runner ? <span className="rounded border border-line px-1.5 py-0.5 font-mono">{runOutput.runner}</span> : null}
          </div>
          {runOutput.executedInput ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-dim">
                Executed input{runOutput.inputSource ? ` · ${runOutput.inputSource === "custom" ? "custom" : "first sample"}` : ""}
              </p>
              <pre className="mt-1 overflow-auto rounded-lg border border-line-soft bg-abyss p-2 font-mono text-xs text-ink">{runOutput.executedInput}</pre>
            </div>
          ) : null}
          {runOutput.actual !== undefined ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-mint">Returned output</p>
              <pre className="mt-1 overflow-auto rounded-lg border border-[#1f4d33] bg-[#0c1f16] p-2 font-mono text-xs text-[#b8f5cf]">{runOutput.actual}</pre>
            </div>
          ) : null}
          {runOutput.error ? (
            <p role="alert" className="rounded-lg border border-[#6a2530] bg-[#2a0d12] p-2 text-sm text-[#ffb3b3]">{runOutput.error}</p>
          ) : null}
          {runOutput.compileError ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#ffb3b3]">Compilation error</p>
              <pre className="mt-1 max-h-56 overflow-auto rounded-lg border border-[#6a2530] bg-[#2a0d12] p-2 font-mono text-xs text-[#ffb3b3]">{runOutput.compileError}</pre>
            </div>
          ) : null}
          {runOutput.runError ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#ffb3b3]">Runtime error</p>
              <pre className="mt-1 max-h-56 overflow-auto rounded-lg border border-[#6a2530] bg-[#2a0d12] p-2 font-mono text-xs text-[#ffb3b3]">{runOutput.runError}</pre>
            </div>
          ) : null}
          {runOutput.lines.length > 0 ? (
            <pre className="max-h-72 overflow-auto rounded-lg border border-line-soft bg-abyss p-2 font-mono text-xs text-ink">{runOutput.lines.join("\n")}</pre>
          ) : !runOutput.error && !runOutput.compileError && !runOutput.runError && runOutput.actual === undefined ? (
            <p className="text-sm text-dim">The program ended with no output.</p>
          ) : null}
          {runOutput.kind === "sql" && runOutput.sqlFields && runOutput.sqlFields.length > 0 ? (
            <div className="overflow-auto rounded-lg border border-line-soft">
              <table className="w-full text-left text-xs">
                <thead className="bg-abyss text-dim">
                  <tr>
                    {runOutput.sqlFields.map((field) => (
                      <th key={field} className="px-2 py-1.5 font-mono">{field}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(runOutput.sqlRows ?? []).map((row, i) => (
                    <tr key={i} className="border-t border-line-soft">
                      {runOutput.sqlFields!.map((field) => (
                        <td key={field} className="px-2 py-1 font-mono text-ink">
                          {row[field] === null || row[field] === undefined ? "NULL" : String(row[field])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      ) : (
        <p className="text-sm text-dim">Run your code to see output. Compilation errors, runtime errors and SQL rows appear here.</p>
      )}
      {previewHtml !== null ? (
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-dim">Live preview</p>
          <iframe title="Live preview" sandbox="allow-scripts" srcDoc={previewHtml} className="h-72 w-full rounded-lg border border-line-soft bg-white" />
        </div>
      ) : null}
    </>
  );

  const testsTabBody = (
    <>
      {checkResult && checkResult.status !== "passed" ? (
        <Button size="sm" variant="secondary" onClick={checkAnswer} disabled={checking || running || review || completed}>
          <ArrowClockwise size={13} aria-hidden="true" /> {checking ? "Retrying…" : "Retry Grading"}
        </Button>
      ) : null}
      {checkResult ? (
        <>
          <p className={`rounded-lg border p-2 text-sm ${
            checkResult.status === "passed"
              ? "border-[#1f4d33] bg-[#0c1f16] text-[#b8f5cf]"
              : checkResult.status === "failed"
                ? "border-[#6a2530] bg-[#2a0d12] text-[#ffb3b3]"
                : "border-[#6b5620] bg-[#2a2208] text-gold"
          }`}>
            {checkResult.message}
          </p>
          {checkResult.results.length > 0 ? (
            <ul className="space-y-1.5">
              {checkResult.results.map((row, i) => (
                <li key={i} className={`rounded-lg border p-2 text-xs ${row.pass ? "border-[#1f4d33] bg-[#0c1f16]" : "border-[#6a2530] bg-[#2a0d12]"}`}>
                  <div className="flex items-start gap-1.5">
                    {row.pass ? <CheckCircle size={14} weight="fill" className="mt-0.5 shrink-0 text-mint" aria-hidden="true" /> : <XCircle size={14} weight="fill" className="mt-0.5 shrink-0 text-[#ffb3b3]" aria-hidden="true" />}
                    <div className="min-w-0">
                      <p className="font-medium text-ink">{row.label}</p>
                      {!row.pass && (row.expected !== undefined || row.actual !== undefined) ? (
                        <div className="mt-1 space-y-0.5 font-mono text-[11px]">
                          {row.expected !== undefined ? <p className="text-muted">Expected: {row.expected}</p> : null}
                          {row.actual !== undefined ? <p className="text-[#ffb3b3]">Actual: {row.actual}</p> : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : (
        <p className="text-sm text-dim">Press Check Answer to run all public and hidden tests. Failed tests stay highlighted with expected and actual output.</p>
      )}
    </>
  );

  return (
    <div className="space-y-3">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-panel px-3 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-dim">
          <Link href={isTrack ? "/learn" : "/practice"} className="inline-flex items-center gap-1 rounded-lg border border-line bg-abyss px-2 py-1 text-ink hover:border-cyan">
            <ArrowLeft size={13} aria-hidden="true" /> Back to {isTrack ? "Languages" : "Labs"}
          </Link>
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5">
            <Link href="/learn" className="hover:text-ink">Learn</Link>
            <span aria-hidden="true">/</span>
            <Link href={crumb.href} className="hover:text-ink">{categoryLabel}</Link>
            {isTrack ? (
              <>
                <span aria-hidden="true">/</span>
                <Link href={`/learn/${track}`} className="hover:text-ink">{TRACK_NAMES[track] ?? payload.track.language}</Link>
              </>
            ) : (
              <>
                <span aria-hidden="true">/</span>
                <Link href="/practice" className="hover:text-ink">{payload.lab.projectTitle}</Link>
              </>
            )}
            <span aria-hidden="true">/</span>
            <span className="font-mono text-ink">{taskId}</span>
          </nav>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={difficulty.tone}>{difficulty.label}</Badge>
          {locked || review ? (
            <Badge tone={locked ? "neutral" : "mint"}>
              <LockSimple size={12} aria-hidden="true" /> {locked ? "Locked" : "Review"}
            </Badge>
          ) : (
            <AttemptTimerBadge attempt={attempt} minutes={minutes} running={attemptRunning} />
          )}
          <Badge tone="gold">+{isTrack ? 10 : 15} XP</Badge>
          <button
            type="button"
            onClick={() => {
              toggleBookmark(taskId);
              toast(bookmarks.includes(taskId) ? "Removed from bookmarks." : `Saved ${taskId}.`, bookmarks.includes(taskId) ? "info" : "ok");
            }}
            aria-pressed={bookmarks.includes(taskId)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs ${
              bookmarks.includes(taskId) ? "border-[#6b5620] bg-[#2a2208] text-gold" : "border-line bg-abyss text-muted hover:text-ink"
            }`}
          >
            <BookmarkSimple size={13} weight={bookmarks.includes(taskId) ? "fill" : "regular"} aria-hidden="true" />
            {bookmarks.includes(taskId) ? "Saved" : "Bookmark"}
          </button>
          <span className="rounded-lg border border-line bg-abyss px-2 py-1 text-xs text-dim">
            {progressCount}/{progressTotal}
          </span>
          {attempt ? (
            <Button size="sm" variant="secondary" onClick={restartAttempt} disabled={review || completed} title="Reset the attempt timer and keep your code">
              <ArrowClockwise size={13} aria-hidden="true" /> Restart Attempt
            </Button>
          ) : !review && !completed && !locked ? (
            <span className="text-xs text-dim">Timer starts automatically</span>
          ) : null}
          {retryNotice ? <span className="text-xs text-gold">{retryNotice}</span> : null}
        </div>
      </div>

      {completed && !review ? (
        <Panel className="border-[#1f4d33] bg-[#0c1f16] p-3 text-sm text-[#b8f5cf]">
          You completed this task. Review is open. Reward was paid once.
        </Panel>
      ) : null}

      {!locked && !review ? <AttemptWarning attempt={attempt} minutes={minutes} running={attemptRunning} /> : null}

      {/* Reward panel */}
      {reward ? (
        <Panel className="border-[#1f4d33] bg-[#0c1f16] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 text-base font-semibold text-[#b8f5cf]">
                <CheckCircle size={18} weight="fill" aria-hidden="true" /> Task Completed Successfully
              </p>
              <p className="mt-1 text-sm text-muted">
                +{reward.awarded} XP{reward.leveledUp ? " · Level up!" : ""}
                {reward.mastery ? ` · ${TRACK_NAMES[reward.mastery] ?? reward.mastery} mastery badge` : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {advanceHref ? (
                <Link href={advanceHref}>
                  <Button size="sm">Open Now</Button>
                </Link>
              ) : null}
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
                  advanceTimer.current = null;
                  setAdvanceHref(null);
                  setReward(null);
                }}
              >
                Review
              </Button>
            </div>
          </div>
          {advanceHref ? <p className="mt-2 text-xs text-dim">The next task opens automatically and its timer starts.</p> : null}
        </Panel>
      ) : null}

      {/* Three-panel workspace */}
      <div
        ref={gridRef}
        className="grid gap-3 lg:grid-cols-[var(--left)_6px_minmax(0,1fr)_6px_var(--right)]"
        style={{ ["--left" as string]: `${leftWidth}%`, ["--right" as string]: `${rightWidth}%` }}
      >
        {/* LEFT PANEL */}
        <aside className="min-w-0 space-y-3 lg:max-h-[calc(100vh-150px)] lg:overflow-y-auto lg:pr-1">
          <Panel className="p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[11px] text-dim">{taskId}</p>
                <h1 ref={headingRef} tabIndex={-1} className="mt-0.5 text-lg font-semibold leading-tight tracking-tight text-ink outline-none">
                  {task.title}
                </h1>
              </div>
              {completed ? <Badge tone="mint">Completed</Badge> : null}
            </div>
            <p className="mt-1 text-xs text-muted">
              {isTrack
                ? payload.unit
                  ? `Unit ${payload.unit.number}: ${payload.unit.title}`
                  : payload.track.focus
                : `${payload.lab.projectTitle} · ${payload.lab.featureName}`}
            </p>
          </Panel>

          <Panel className="border-electric/50 bg-[#072839] p-3">
            <h2 className="text-[11px] font-semibold tracking-[0.14em] text-cyan uppercase">Goal</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink">{task.question}</p>
            {!isTrack ? (
              <div className="mt-2 rounded-lg border border-line-soft bg-abyss p-2 text-xs">
                <p className="font-medium text-ink">{payload.lab.projectTitle}</p>
                <p className="mt-1 text-muted">{payload.lab.featureRule}</p>
                <p className="mt-1 font-mono text-[11px] text-dim">{payload.lab.featureRoute}</p>
                <ul className="mt-1 space-y-0.5 text-muted">
                  {payload.lab.featureInputs.map((inp) => (
                    <li key={inp.name}>{inp.name}: whole number {inp.min}–{inp.max}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Panel>

          <Panel className="p-3">
            <h2 className="text-[11px] font-semibold tracking-[0.14em] text-dim uppercase">Concept</h2>
                            <p className="mt-1.5 text-sm leading-relaxed text-ink">{task.concept}</p>
                {isTrack && "learningObjective" in task && task.learningObjective ? (
                  <p className="mt-1.5 text-xs text-muted"><span className="font-medium text-ink">You will learn:</span> {task.learningObjective}</p>
                ) : null}
                {isTrack ? (
              <>
                <p className="mt-2 text-xs text-muted"><span className="font-medium text-ink">Tip:</span> {payload.track.setup.tip}</p>
                {isTrack && "syntax" in task && task.syntax ? (
                  <pre className="mt-2 overflow-x-auto rounded-lg border border-line-soft bg-abyss p-2 font-mono text-[11px] text-[#b9d8ff]">{task.syntax}</pre>
                ) : null}
              </>
            ) : null}
          </Panel>

          <Panel className="p-3">
            <h2 className="text-[11px] font-semibold tracking-[0.14em] text-dim uppercase">Example</h2>
            {isTrack ? (
              <>
                <p className="mt-1.5 text-xs text-muted">{payload.track.setup.run}</p>
                <pre className="mt-1.5 overflow-x-auto rounded-lg border border-line-soft bg-abyss p-2 font-mono text-[11px] text-[#b9d8ff]">{payload.track.setup.sample}</pre>
                <p className="mt-1 text-[11px] text-dim">{payload.track.setup.explanation}</p>
                {isTrack && "example" in task && task.example ? (
                  <p className="mt-1.5 text-xs text-muted"><span className="font-medium text-ink">Task example:</span> {task.example}</p>
                ) : null}
              </>
            ) : (
              <p className="mt-1.5 text-xs text-muted">Use the feature rule and public checks. Each step adds one piece to the same project.</p>
            )}
            <h3 className="mt-3 text-[11px] font-semibold tracking-[0.14em] text-dim uppercase">Input and expected output</h3>
            <ul className="mt-1.5 space-y-1">
              {task.checks.map((check, i) => (
                <li key={i} className="flex flex-wrap items-center gap-1.5 rounded-lg border border-line-soft bg-abyss px-2 py-1 text-xs">
                  <span className="font-mono text-[10px] text-dim">In</span>
                  <span className="text-ink">{String(check.input)}</span>
                  <span className="text-dim" aria-hidden="true">→</span>
                  <span className="text-mint">{String(check.expected)}</span>
                </li>
              ))}
            </ul>
            {isTrack && hasGrader(taskId) ? (
              <p className="mt-2 text-[11px] text-dim">
                {runKey === "HTML" || runKey === "CSS"
                  ? "Run Code updates the live browser preview. Check Answer runs real browser checks against this task's fixture."
                  : runKey === "SQL"
                    ? "Run Code runs your SQL on Dataset A. Check Answer runs all public and hidden datasets."
                    : runKey === "TS"
                      ? "Export the requested TypeScript function. Run Code calls it with your custom input. Check Answer compiles strict types and runs all public and hidden tests."
                      : "Reads one input line from standard input and prints the expected output."}
              </p>
            ) : null}
          </Panel>

          <Panel className="p-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[11px] font-semibold tracking-[0.14em] text-dim uppercase">Hints</h2>
              <span className="text-[11px] text-dim">{shownHints}/{hintPrompts.length}</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" variant="gold" onClick={requestHint} disabled={shownHints >= hintPrompts.length || review || completed || paidHintsBlocked}>
                {shownHints >= hintPrompts.length
                  ? "No more hints"
                  : shownHints < FREE_HINTS
                    ? `Hint ${shownHints + 1} (free)`
                    : paidHintsBlocked
                      ? `Hint ${shownHints + 1} (need ${HINT_COST} XP)`
                      : `Hint ${shownHints + 1} (${HINT_COST} XP)`}
              </Button>
              <span className="self-center text-[11px] text-dim">
                {paidHintsBlocked ? `You need ${HINT_COST} XP for more hints.` : `${FREE_HINTS} free hints per task`}
              </span>
            </div>
            {shownHints > 0 ? (
              <ol className="mt-2 space-y-1.5">
                {hintPrompts.slice(0, shownHints).map((hint, i) => (
                  <li key={i} className="rounded-lg border border-line-soft bg-abyss p-2 text-xs text-ink">
                    <span className="mr-1 font-mono text-[10px] text-dim">Hint {i + 1}:</span>{hint}
                  </li>
                ))}
              </ol>
            ) : null}
            {confirmHint ? (
              <div className="mt-2 rounded-lg border border-[#6b5620] bg-[#2a2208] p-2 text-xs">
                <p className="text-gold">Use {HINT_COST} XP for another hint? New balance: {Math.max(0, xpAvailable(v2) - HINT_COST)} XP.</p>
                <div className="mt-2 flex gap-2">
                  <Button size="sm" variant="gold" onClick={confirmPaidHint} disabled={xpAvailable(v2) < HINT_COST}>Use {HINT_COST} XP</Button>
                  <Button size="sm" variant="secondary" onClick={() => setConfirmHint(false)}>Cancel</Button>
                </div>
              </div>
            ) : null}
          </Panel>

          {isTrack ? (
            <Panel className="p-3">
              <button type="button" onClick={() => setLogOpen((open) => !open)} className="flex w-full items-center justify-between text-left">
                <span className="text-[11px] font-semibold tracking-[0.14em] text-dim uppercase">Task log · {progressCount}/100</span>
                <span className="text-xs text-cyan">{logOpen ? "Hide" : "Show"}</span>
              </button>
              {logOpen ? (
                <div className="mt-2 space-y-2">
                  <input
                    value={logSearch}
                    onChange={(event) => setLogSearch(event.target.value)}
                    placeholder="Search tasks"
                    aria-label="Search tasks"
                    className="w-full rounded-lg border border-line bg-abyss px-2 py-1.5 text-xs text-ink outline-none focus:border-cyan"
                  />
                  <div className="flex flex-wrap gap-1">
                    {(["all", "done", "open", "bookmarked"] as const).map((filter) => (
                      <button
                        key={filter}
                        type="button"
                        onClick={() => setLogFilter(filter)}
                        className={`rounded-md border px-2 py-0.5 text-[11px] capitalize ${
                          logFilter === filter ? "border-cyan bg-[#072839] text-cyan" : "border-line bg-abyss text-muted"
                        }`}
                      >
                        {filter}
                      </button>
                    ))}
                  </div>
                  <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                    {Array.from({ length: 10 }, (_, unitIndex) => unitIndex + 1).map((unitNumber) => {
                      const items = filteredLog.filter((item) => item.unit === unitNumber);
                      if (items.length === 0) return null;
                      const unit = logUnits.find((u) => u.number === unitNumber);
                      return (
                        <div key={unitNumber}>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-dim">Unit {unitNumber}{unit ? ` · ${unit.title}` : ""}</p>
                          <div className="mt-1 grid grid-cols-5 gap-1">
                            {items.map((item) => {
                              const done = Boolean(v2.completions[item.id]);
                              const active = item.id === taskId;
                              return (
                                <Link
                                  key={item.id}
                                  href={`/learn/${track}/${item.n}`}
                                  title={`${item.id} · ${item.title}`}
                                  className={`rounded-md border px-1 py-1 text-center font-mono text-[10px] ${
                                    active
                                      ? "border-cyan bg-[#072839] text-cyan"
                                      : done
                                        ? "border-[#1f4d33] bg-[#0c1f16] text-[#b8f5cf]"
                                        : "border-line bg-abyss text-dim"
                                  }`}
                                >
                                  {String(item.n).padStart(3, "0")}
                                </Link>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                    {filteredLog.length === 0 ? <p className="text-xs text-dim">No tasks match this filter.</p> : null}
                  </div>
                </div>
              ) : null}
            </Panel>
          ) : null}
        </aside>

        {/* LEFT RESIZE HANDLE */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize task panel"
          onPointerDown={(event) => startResize("left", event)}
          className="hidden cursor-col-resize rounded-full bg-line-soft hover:bg-cyan lg:block"
        />

        {/* CENTER PANEL */}
        <section
          data-testid={fullscreen ? "learn-editor-fullscreen" : undefined}
          role={fullscreen ? "dialog" : undefined}
          aria-modal={fullscreen ? true : undefined}
          aria-label={fullscreen ? "Learn code editor fullscreen" : undefined}
          className={`min-w-0 ${
            fullscreen
              ? "learn-editor-fullscreen fixed inset-0 z-[70] flex h-dvh w-screen max-w-none flex-col overflow-hidden bg-void p-0"
              : ""
          }`}
        >
          <Panel className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${fullscreen ? "learn-editor-fullscreen__panel rounded-none border-0" : ""}`}>
            {fullscreen ? (
              <header className="learn-editor-fullscreen__toolbar flex shrink-0 items-center justify-between gap-2 border-b border-line-soft bg-panel px-2 py-1.5 sm:px-3 sm:py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 rounded-md border border-line bg-abyss px-1.5 py-1 font-mono text-[11px] text-muted">{filename}</span>
                </div>
                <div className="learn-editor-fullscreen__actions flex min-w-0 flex-wrap items-center justify-end gap-1.5">
                  <Button size="sm" variant="secondary" className="learn-fs-btn" onClick={runCode} disabled={running || checking}>
                    <Play size={13} weight="fill" aria-hidden="true" /> {running ? "Running…" : "Run Code"}
                  </Button>
                  {running ? (
                    <Button size="sm" variant="ghost" className="learn-fs-btn" onClick={cancelRun} aria-label="Cancel Run Code">
                      Cancel
                    </Button>
                  ) : null}
                  <Button size="sm" className="learn-fs-btn" onClick={checkAnswer} disabled={checking || running || review || completed}>
                    <CheckCircle size={13} weight="fill" aria-hidden="true" /> {checking ? "Checking…" : "Check Answer"}
                  </Button>
                  <Button
                    data-testid="learn-fullscreen-toggle"
                    size="sm"
                    variant="ghost"
                    className="learn-fs-btn"
                    onClick={toggleFullscreen}
                  >
                    <CornersIn size={13} aria-hidden="true" /> Exit Fullscreen
                  </Button>
                </div>
              </header>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-3 py-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-md border border-line bg-abyss px-2 py-1 font-mono text-[11px] text-muted">{filename}</span>
                  <span className="text-[11px] text-dim">Ctrl+Enter Run · Ctrl+Shift+Enter Check</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-dim">{saveStatus === "saving" ? "Saving…" : saveStatus === "saved" ? "Saved" : "Draft saved locally"}</span>
                  {resetConfirm ? (
                    <>
                      <Button size="sm" variant="danger" onClick={resetCode}>Confirm reset</Button>
                      <Button size="sm" variant="ghost" onClick={() => setResetConfirm(false)}>Cancel</Button>
                    </>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => setResetConfirm(true)}>
                      <ArrowClockwise size={13} aria-hidden="true" /> Reset
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={formatCode} title="Clean trailing spaces and line endings">
                    <TextAa size={13} aria-hidden="true" /> Format
                  </Button>
                  <Button
                    data-testid="learn-fullscreen-toggle"
                    size="sm"
                    variant="ghost"
                    onClick={toggleFullscreen}
                  >
                    <ArrowsOut size={13} aria-hidden="true" /> Fullscreen
                  </Button>
                  <Button size="sm" variant="secondary" onClick={runCode} disabled={running || checking}>
                    <Play size={13} weight="fill" aria-hidden="true" /> {running ? "Running…" : "Run Code"}
                  </Button>
                  {running ? (
                    <Button size="sm" variant="ghost" onClick={cancelRun} aria-label="Cancel Run Code">
                      Cancel
                    </Button>
                  ) : null}
                  <Button size="sm" onClick={checkAnswer} disabled={checking || running || review || completed}>
                    <CheckCircle size={13} weight="fill" aria-hidden="true" /> {checking ? "Checking…" : "Check Answer"}
                  </Button>
                </div>
              </div>
            )}

            {fullscreen ? <ModerationNoticeBanner standing={moderationStanding} variant="fullscreen" /> : null}

            <div className={`${fullscreen ? "learn-editor-fullscreen__editor min-h-0 min-w-0 flex-1 overflow-hidden" : "h-[360px] sm:h-[420px]"} w-full max-w-full`} style={{ ["--editor-size" as string]: `${editorFontSize}px` }}>
              <CodeEditor
                value={code}
                language={editorLang}
                fontSize={editorFontSize}
                onChange={onCodeChange}
                onRunShortcut={runCode}
                onCheckShortcut={checkAnswer}
                ariaLabel={`Code editor for ${taskId}`}
              />
            </div>

            {isProject && !fullscreen && (
              <div className="border-t border-line-soft p-3" aria-label="Capstone submission">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-dim">Submit project evidence</p>
                <input
                  type="url"
                  value={capstoneRepo}
                  onChange={(event) => setCapstoneRepo(event.target.value)}
                  placeholder="Project repository or file link (optional)"
                  className="mt-1 w-full rounded-lg border border-line bg-abyss px-2.5 py-1.5 text-xs text-ink outline-none focus:border-cyan"
                />
                <textarea
                  value={capstoneNotes}
                  onChange={(event) => setCapstoneNotes(event.target.value)}
                  rows={3}
                  placeholder="Describe what you built and how you verified it."
                  className="mt-1 w-full resize-y rounded-lg border border-line bg-abyss px-2.5 py-1.5 text-xs text-ink outline-none focus:border-cyan"
                />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <Button size="sm" onClick={submitCapstone} disabled={capstoneBusy || locked}>
                    {capstoneBusy ? "Submitting…" : "Submit Project"}
                  </Button>
                  {capstoneMessage && <p className="text-[11px] text-muted">{capstoneMessage}</p>}
                </div>
              </div>
            )}
            {!fullscreen ? (
              <div className="border-t border-line-soft p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="stdin-input" className="text-[11px] font-semibold uppercase tracking-[0.14em] text-dim">
                    {stdinLabel}
                  </label>
                  <button
                    type="button"
                    onClick={() => setStdinInput(firstSampleInput)}
                    className="text-[11px] text-cyan underline decoration-line underline-offset-4"
                  >
                    Use first sample
                  </button>
                </div>
                <textarea
                  id="stdin-input"
                  value={stdinInput}
                  onChange={(event) => setStdinInput(event.target.value)}
                  rows={2}
                  spellCheck={false}
                  placeholder={firstSampleInput || (runKey === "TS" ? "formatTicket(Dev)" : "Type input for your program")}
                  className="mt-1 w-full resize-y rounded-lg border border-line bg-abyss px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-cyan"
                />
                <p className="mt-1 text-[11px] text-dim">
                  {runKey === "TS"
                    ? "Run calls your exported function with this input, such as formatTicket(Dev) or areaRectangle(5.5, 2). Leave it empty to use the first sample. Run is unlimited and costs no XP."
                    : "Run uses this input. It starts with the first sample input. Run is unlimited and costs no XP. Check Answer grades the current snapshot."}
                </p>
              </div>
            ) : (
              <div className="learn-editor-fullscreen__bottom flex min-h-0 shrink-0 flex-col border-t border-line-soft bg-panel" data-testid="learn-fullscreen-panel">
                <div className="flex shrink-0 items-center gap-1 border-b border-line-soft px-2 py-1.5" role="tablist" aria-label="Editor input and results">
                  {([
                    { id: "input", label: "Input", icon: TextAa },
                    { id: "output", label: "Output", icon: Terminal },
                    { id: "tests", label: "Tests", icon: Flask },
                  ] as const).map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={fullscreenTab === item.id}
                        onClick={() => {
                          setFullscreenTab(item.id);
                          if (item.id === "output" || item.id === "tests") setTab(item.id);
                        }}
                        className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors ${
                          fullscreenTab === item.id ? "bg-[#072839] text-cyan" : "text-muted hover:text-ink"
                        }`}
                      >
                        <Icon size={12} aria-hidden="true" /> {item.label}
                      </button>
                    );
                  })}
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-3">
                  {fullscreenTab === "input" ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor="stdin-input-fullscreen" className="text-[11px] font-semibold uppercase tracking-[0.14em] text-dim">
                          {stdinLabel}
                        </label>
                        <button
                          type="button"
                          onClick={() => setStdinInput(firstSampleInput)}
                          className="text-[11px] text-cyan underline decoration-line underline-offset-4"
                        >
                          Use first sample
                        </button>
                      </div>
                      <textarea
                        id="stdin-input-fullscreen"
                        value={stdinInput}
                        onChange={(event) => setStdinInput(event.target.value)}
                        rows={2}
                        spellCheck={false}
                        placeholder={firstSampleInput || (runKey === "TS" ? "formatTicket(Dev)" : "Type input for your program")}
                        className="w-full resize-y rounded-lg border border-line bg-abyss px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-cyan"
                      />
                      <p className="text-[11px] text-dim">
                        {runKey === "TS"
                          ? "Run calls your exported function with this input, such as formatTicket(Dev) or areaRectangle(5.5, 2). Leave it empty to use the first sample. Run is unlimited and costs no XP."
                          : "Run uses this input. It starts with the first sample input. Run is unlimited and costs no XP. Check Answer grades the current snapshot."}
                      </p>
                    </div>
                  ) : null}
                  {fullscreenTab === "output" ? <div className="space-y-3">{outputTabBody}</div> : null}
                  {fullscreenTab === "tests" ? <div className="space-y-2">{testsTabBody}</div> : null}
                </div>
              </div>
            )}
          </Panel>
        </section>

        {/* RIGHT RESIZE HANDLE */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize output panel"
          onPointerDown={(event) => startResize("right", event)}
          className="hidden cursor-col-resize rounded-full bg-line-soft hover:bg-cyan lg:block"
        />

        {/* RIGHT PANEL */}
        <aside className="min-w-0 lg:max-h-[calc(100vh-150px)]">
          <Panel className="flex h-full min-h-[320px] flex-col overflow-hidden">
            <div className="grid grid-cols-4 gap-0.5 border-b border-line-soft p-1.5" role="tablist" aria-label="Workspace output tabs">
              {([
                { id: "output", label: "Output", icon: Terminal },
                { id: "tests", label: "Tests", icon: Flask },
                { id: "hints", label: "Hints", icon: Lightbulb },
                { id: "zeo", label: "Professor Zora", icon: Sparkle },
              ] as const).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === item.id}
                    onClick={() => setTab(item.id)}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-[10px] font-medium transition-colors sm:text-[11px] ${
                      tab === item.id ? "bg-[#072839] text-cyan" : "text-muted hover:text-ink"
                    }`}
                  >
                    <Icon size={12} className="hidden shrink-0 sm:block" aria-hidden="true" /> {item.label}
                  </button>
                );
              })}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {tab === "output" ? <div className="space-y-3">{outputTabBody}</div> : null}

              {tab === "tests" ? <div className="space-y-2">{testsTabBody}</div> : null}

              {tab === "hints" ? (
                <div className="space-y-2">
                  {shownHints === 0 ? <p className="text-sm text-dim">No hints opened yet. The first {FREE_HINTS} hints are free.</p> : null}
                  {hintPrompts.slice(0, shownHints).map((hint, i) => (
                    <div key={i} className="rounded-lg border border-line-soft bg-abyss p-2 text-sm text-ink">
                      <span className="mr-1 font-mono text-xs text-dim">Hint {i + 1}:</span>{hint}
                    </div>
                  ))}
                  {confirmHint ? (
                    <div className="rounded-lg border border-[#6b5620] bg-[#2a2208] p-3 text-sm">
                      <p className="text-gold">Use {HINT_COST} XP for another hint? New balance: {Math.max(0, xpAvailable(v2) - HINT_COST)} XP.</p>
                      <div className="mt-2 flex gap-2">
                        <Button size="sm" variant="gold" onClick={confirmPaidHint}>Use {HINT_COST} XP</Button>
                        <Button size="sm" variant="secondary" onClick={() => setConfirmHint(false)}>Cancel</Button>
                      </div>
                    </div>
                  ) : null}
                  <Button size="sm" variant="gold" onClick={requestHint} disabled={shownHints >= hintPrompts.length || review || completed || paidHintsBlocked}>
                    {shownHints >= hintPrompts.length
                      ? "No more hints"
                      : shownHints < FREE_HINTS
                        ? `Get Hint ${shownHints + 1} (free)`
                        : paidHintsBlocked
                          ? `Need ${HINT_COST} XP for Hint ${shownHints + 1}`
                          : `Get Hint ${shownHints + 1} (${HINT_COST} XP)`}
                  </Button>
                  {paidHintsBlocked ? <p className="text-xs text-gold">Not enough XP. Complete a task to earn more XP.</p> : null}
                </div>
              ) : null}

              {tab === "zeo" ? (
                <div className="space-y-3">
                  <div className="rounded-lg border border-line-soft bg-abyss p-3 text-sm">
                    <p className="flex items-center gap-2 font-medium text-ink"><Sparkle size={15} className="text-cyan" aria-hidden="true" /> Professor Zora sees this task</p>
                    <p className="mt-1 text-xs text-muted">{taskId} · {task.title}</p>
                    <p className="mt-1 text-xs text-muted">Zora receives your current code and latest error. Zora explains and hints. Zora never approves answers or awards XP.</p>
                  </div>
                  <Button size="sm" onClick={openZeo}>
                    <Sparkle size={13} aria-hidden="true" /> Open Professor Zora
                  </Button>
                  {lastCheck ? <p className="rounded-lg border border-line-soft bg-abyss p-2 font-mono text-[11px] text-muted">{lastCheck}</p> : null}
                </div>
              ) : null}
            </div>
          </Panel>
        </aside>
      </div>

      {/* Small footer status */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-dim">
        <span>
          {isTrack ? `${TRACK_NAMES[track] ?? track} · ${taskId}` : `${payload.lab.projectTitle} · ${taskId}`} · Suggested {minutes} min · Limit {MAX_ATTEMPT_MINUTES} min
        </span>
        <span>
          {overtimeMinutes > 0 ? `Overtime ${overtimeMinutes} min · ` : ""}
          {budgetMs ? `Budget ${fmtMs(budgetMs)} · ` : ""}
          {attempt?.frozen ? "Attempt frozen" : attemptRunning ? "Timer running" : "Timer paused"}
        </span>
      </div>
    </div>
  );
}

function useAttemptNow(running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) {
      setNow(Date.now());
      return;
    }
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [running]);
  return now;
}

function AttemptTimerBadge({
  attempt,
  minutes,
  running,
}: {
  attempt: Attempt | undefined;
  minutes: number;
  running: boolean;
}) {
  const now = useAttemptNow(running);
  const remainingMs = attempt ? attemptRemainingMs(attempt, now) : minutes * 60_000;
  return (
    <span data-testid="attempt-timer" data-frozen={attempt?.frozen ? "true" : "false"} data-running={running ? "true" : "false"}>
      <Badge tone={attempt?.frozen ? "gold" : "neutral"}>
        <Clock size={12} aria-hidden="true" /> {attempt?.frozen ? `Frozen · ${fmtMs(MAX_ATTEMPT_MINUTES * 60_000)}` : fmtMs(remainingMs)}
      </Badge>
    </span>
  );
}

function AttemptWarning({
  attempt,
  minutes,
  running,
}: {
  attempt: Attempt | undefined;
  minutes: number;
  running: boolean;
}) {
  const now = useAttemptNow(running);
  const remainingMs = attempt ? attemptRemainingMs(attempt, now) : minutes * 60_000;
  const warning =
    attempt && !attempt.frozen
      ? remainingMs <= 60_000
        ? "One minute left in the suggested budget."
        : remainingMs <= 5 * 60_000
          ? "Five minutes left in the suggested budget."
          : null
      : null;
  const warnedFor = useRef<string>("");
  const warned = useRef({ five: false, one: false });
  useEffect(() => {
    if (!running || !attempt) return;
    const key = String(attempt.startedAt);
    if (warnedFor.current !== key) {
      warnedFor.current = key;
      warned.current = { five: false, one: false };
    }
    if (remainingMs <= 60_000 && !warned.current.one) {
      warned.current = { five: true, one: true };
      toast("One minute left in the suggested budget.", "warn");
    } else if (remainingMs <= 5 * 60_000 && !warned.current.five) {
      warned.current.five = true;
      toast("Five minutes left in the suggested budget.", "warn");
    }
  }, [remainingMs, running, attempt]);
  return warning ? (
    <p role="status" data-testid="attempt-warning" className="text-xs text-gold">
      {warning}
    </p>
  ) : null;
}
