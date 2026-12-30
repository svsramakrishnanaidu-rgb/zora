"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowsClockwise,
  ClockCounterClockwise,
  Code,
  Columns,
  Copy,
  DownloadSimple,
  FileCode,
  FilePlus,
  FloppyDisk,
  FolderOpen,
  CornersIn,
  CornersOut,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Stop,
  Terminal,
  Trash,
  Warning,
  Wrench,
  X,
} from "@phosphor-icons/react";
import { CodeEditor } from "@/frontend/components/CodeEditor";
import { HtmlPreview } from "@/frontend/components/HtmlPreview";
import { MentorPanel } from "@/frontend/components/MentorPanel";
import { Badge, Button, Modal, Panel } from "@/frontend/components/ui";
import { Toaster, toast } from "@/frontend/components/Toaster";
import { ModerationNoticeBanner, useModerationStanding } from "@/frontend/components/moderation/ModerationNotice";
import { runInSandbox, runPython, checkSql } from "@/frontend/lib/runner";
import { LANGUAGES, languageInfo, type RunKind, type StudioLang } from "@/frontend/lib/ide/templates";
import { tidy } from "@/frontend/lib/ide/format";
import { pushHistory, lineDiff, loadHistory, clearHistory, type Snapshot } from "@/frontend/lib/ide/history";
import { ALGORITHMS, type Frame } from "@/frontend/lib/ide/trace";

type StudioFile = { id: string; name: string; lang: StudioLang; code: string };
type BottomTab = "output" | "tests" | "problems" | "terminal";
type MobileTab = "files" | "code" | "output" | "mentor" | "visualize";

const STORE = "zora.studio.v1";

const DEFAULT_FILES: StudioFile[] = [
  { id: "f1", name: "main.js", lang: "javascript", code: languageInfo("javascript").starter },
  { id: "f2", name: "notes.md", lang: "javascript", code: "# Notes\n\nWrite your plan before the code.\n\n- What is the input?\n- What is the output?\n- Which edge case can break it?\n" },
];

function freshFile(lang: StudioLang, index: number): StudioFile {
  const info = languageInfo(lang);
  return { id: `f${Date.now()}${index}`, name: `main.${info.extension}`, lang, code: info.starter };
}

function loadProject(): { files: StudioFile[]; activeId: string } {
  try {
    const raw = window.localStorage.getItem(STORE);
    if (!raw) return { files: DEFAULT_FILES, activeId: "f1" };
    const parsed = JSON.parse(raw) as { files?: StudioFile[]; activeId?: string };
    if (!Array.isArray(parsed.files) || parsed.files.length === 0) return { files: DEFAULT_FILES, activeId: "f1" };
    return { files: parsed.files, activeId: parsed.activeId ?? parsed.files[0].id };
  } catch {
    return { files: DEFAULT_FILES, activeId: "f1" };
  }
}

function htmlDoc(file: StudioFile, files: StudioFile[]): string {
  if (file.lang === "html") return file.code;
  if (file.lang === "css") {
    const html = files.find((item) => item.lang === "html");
    const body = html ? html.code : `<main class="card"><h1>Quest board</h1><p>Style me.</p></main>`;
    return `<!doctype html><html><head><meta charset="utf-8"><style>${file.code}</style></head><body>${body}</body></html>`;
  }
  return "";
}

export function IdeStudio() {
  const [files, setFiles] = useState<StudioFile[]>(DEFAULT_FILES);
  const [activeId, setActiveId] = useState("f1");
  const [bottom, setBottom] = useState<BottomTab>("output");
  const [mobileTab, setMobileTab] = useState<MobileTab>("code");
  const [output, setOutput] = useState<{ text: string; tone: "normal" | "error" | "muted" }[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [log, setLog] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [zora, setZora] = useState<{ ms: number; memory: number | null } | null>(null);
  const [tests, setTests] = useState<{ args: string; expected: string; state?: "pass" | "fail" | "error"; actual?: string }[]>([
    { args: "3, 4", expected: "7" },
  ]);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [diff, setDiff] = useState<Snapshot | null>(null);
  const [zen, setZen] = useState(false);
  const [preview, setPreview] = useState("");
  const [remoteReady, setRemoteReady] = useState<boolean | null>(null);
  const [input, setInput] = useState("");
  const [algoId, setAlgoId] = useState(ALGORITHMS[0].id);
  const [frameIndex, setFrameIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(700);
  const [breakpoints, setBreakpoints] = useState<number[]>([]);
  const [compare, setCompare] = useState(false);
  const moderationStanding = useModerationStanding(zen);

  const controller = useRef<AbortController | null>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const fullscreenButtonRef = useRef<HTMLButtonElement>(null);
  const returnScrollRef = useRef(0);
  const loaded = useRef(false);

  const active = files.find((file) => file.id === activeId) ?? files[0];
  const info = languageInfo(active.lang);
  const kind: RunKind = info.kind;
  const canRun = kind !== "unavailable";
  const canCancel = kind === "browser-js" || kind === "browser-python" || kind === "browser-sql" || kind === "remote";

  useEffect(() => {
    const project = loadProject();
    setFiles(project.files);
    setActiveId(project.activeId);
    setHistory(loadHistory(project.activeId));
    loaded.current = true;
    fetch("/api/execute")
      .then((response) => response.json())
      .then((data: { configured?: boolean }) => setRemoteReady(Boolean(data.configured)))
      .catch(() => setRemoteReady(false));
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    setSaveState("saving");
    const id = window.setTimeout(() => {
      window.localStorage.setItem(STORE, JSON.stringify({ files, activeId }));
      setSaveState("saved");
    }, 500);
    return () => window.clearTimeout(id);
  }, [files, activeId]);

  useEffect(() => {
    setHistory(loadHistory(activeId));
  }, [activeId]);

  useEffect(() => {
    if (kind === "browser-web" || (kind === "browser-js" && files.some((file) => file.lang === "html"))) {
      setPreview(htmlDoc(active, files));
    }
  }, [active, files, kind]);

  const algorithm = useMemo(() => ALGORITHMS.find((item) => item.id === algoId) ?? ALGORITHMS[0], [algoId]);
  const frames = useMemo<Frame[]>(() => algorithm.run(), [algorithm]);
  const frame = frames[Math.min(frameIndex, frames.length - 1)];
  const compareAlgo = useMemo(
    () => (algorithm.compareWith ? ALGORITHMS.find((item) => item.id === algorithm.compareWith) : undefined),
    [algorithm],
  );
  const compareFrames = useMemo(() => (compareAlgo ? compareAlgo.run() : []), [compareAlgo]);

  useEffect(() => {
    if (!playing) return;
    if (frameIndex >= frames.length - 1) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => {
      const next = frameIndex + 1;
      setFrameIndex(next);
      if (breakpoints.includes(frames[next]?.line ?? -1)) setPlaying(false);
    }, speed);
    return () => window.clearTimeout(id);
  }, [playing, frameIndex, frames, speed, breakpoints]);

  const updateActive = useCallback(
    (patch: Partial<StudioFile>) => {
      setFiles((current) => current.map((file) => (file.id === activeId ? { ...file, ...patch } : file)));
    },
    [activeId],
  );

  const pushLog = useCallback((line: string) => {
    const stamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    setLog((current) => [...current.slice(-60), `[${stamp}] ${line}`]);
  }, []);

  const stop = () => {
    controller.current?.abort();
    controller.current = null;
    setRunning(false);
    pushLog("Run cancelled by the learner.");
    setOutput([{ text: "Run cancelled. The sandbox was destroyed.", tone: "muted" }]);
    toast("Run cancelled.", "info");
  };

  const run = async () => {
    if (running || !canRun) return;
    setRunning(true);
    setBottom("output");
    setMobileTab("output");
    setOutput([]);
    setProblems([]);
    setZora(null);
    setPreview("");
    pushLog(`Run ${active.name} (${info.label})`);
    const start = performance.now();
    const abort = new AbortController();
    controller.current = abort;

    try {
      if (kind === "browser-js") {
        const prelude = input.trim() ? `const INPUT = ${JSON.stringify(input)};\n` : "";
        const result = await runInSandbox(`${prelude}${active.code}`, null, [], 2500, abort.signal);
        const lines = result.logs.length > 0 ? result.logs : ["(no console output)"];
        setOutput(lines.map((text) => ({ text, tone: "normal" as const })));
        if (result.error) {
          setProblems([result.error]);
          setOutput([...lines.map((text) => ({ text, tone: "normal" as const })), { text: result.error, tone: "error" }]);
          pushLog(`Runtime error: ${result.error}`);
        } else {
          pushLog(`Finished in ${Math.round(performance.now() - start)} ms`);
        }
        setZora({ ms: Math.round(result.ms || performance.now() - start), memory: null });
      } else if (kind === "browser-python") {
        setOutput([{ text: "Starting the Python engine. The first run downloads it.", tone: "muted" }]);
        const result = await runPython(active.code, [], "solve", input, abort.signal);
        const lines = result.logs.map((text) => ({ text, tone: "normal" as const }));
        if (result.error) {
          setOutput([...lines, { text: result.error, tone: "error" as const }]);
          setProblems([result.error]);
          pushLog(`Python error: ${result.error}`);
        } else {
          setOutput(lines.length > 0 ? lines : [{ text: "(no stdout output)", tone: "muted" }]);
          pushLog(`Finished in ${Math.round(performance.now() - start)} ms`);
        }
        setZora({ ms: Math.round(performance.now() - start), memory: null });
      } else if (kind === "browser-sql") {
        const result = await checkSql(active.code, abort.signal);
        if (result.error) {
          setProblems([result.error]);
          setOutput([{ text: result.error, tone: "error" }]);
        } else {
          const parsed = JSON.parse(result.results[0]?.value ?? "null") as Record<string, unknown[]> | null;
          if (!parsed) setOutput([{ text: "Query returned no rows.", tone: "muted" }]);
          else {
            const columns = Object.keys(parsed);
            const rows = Math.max(...columns.map((key) => parsed[key].length), 0);
            setOutput([
              { text: columns.join(" | "), tone: "normal" },
              ...Array.from({ length: rows }, (_, index) => ({
                text: columns.map((key) => String(parsed[key][index] ?? "NULL")).join(" | "),
                tone: "normal" as const,
              })),
              { text: `${rows} row(s)`, tone: "muted" },
            ]);
          }
        }
        setZora({ ms: Math.round(performance.now() - start), memory: null });
      } else if (kind === "browser-web") {
        const doc = htmlDoc(active, files);
        setPreview(doc);
        setOutput([{ text: "Preview updated. Nothing ran on the app server.", tone: "muted" }]);
        setZora({ ms: Math.round(performance.now() - start), memory: null });
        pushLog("Rendered the preview.");
      } else {
        const response = await fetch("/api/execute", {
          method: "POST",
          headers: { "content-type": "application/json" },
          signal: abort.signal,
          body: JSON.stringify({ language: active.lang, code: active.code, stdin: input }),
        });
        const data = (await response.json()) as {
          stdout?: string;
          compileError?: string;
          runError?: string;
          exitCode?: number | null;
          memoryBytes?: number | null;
          message?: string;
          error?: string;
        };
        if (!response.ok) {
          const message = data.message ?? "The code service is not connected. Try again shortly.";
          setOutput([{ text: message, tone: "error" }]);
          setProblems([message]);
          pushLog(`Service unavailable (${data.error ?? response.status}).`);
        } else {
          const lines: { text: string; tone: "normal" | "error" }[] = [];
          if (data.stdout?.trim()) lines.push({ text: data.stdout, tone: "normal" });
          if (data.compileError?.trim()) lines.push({ text: data.compileError, tone: "error" });
          if (data.runError?.trim()) lines.push({ text: data.runError, tone: "error" });
          const serviceMessage = data.message?.trim();
          const exitError =
            !data.compileError?.trim() && !data.runError?.trim() && !serviceMessage && data.exitCode && data.exitCode !== 0
              ? `Program exited with code ${data.exitCode}.`
              : "";
          if (serviceMessage) lines.push({ text: serviceMessage, tone: "error" });
          else if (exitError) lines.push({ text: exitError, tone: "error" });
          setOutput(lines.length > 0 ? lines : [{ text: "(no output)", tone: "muted" }]);
          const found = [data.compileError, data.runError, serviceMessage, exitError].filter((value): value is string =>
            Boolean(value && value.trim()),
          );
          setProblems(found);
          setZora({ ms: Math.round(performance.now() - start), memory: data.memoryBytes ?? null });
          pushLog(`Finished, exit code ${data.exitCode ?? "unknown"}.`);
        }
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        /* the stop button already reported it */
      } else if (error instanceof Error && error.message === "cancelled") {
        /* cancelled */
      } else if (error instanceof Error && error.message === "timeout") {
        setOutput([{ text: "The code did not finish in 2.5 seconds. Check for an endless loop.", tone: "error" }]);
        setProblems(["Timeout: the code ran longer than 2500 ms."]);
        pushLog("Timeout.");
      } else {
        const message = error instanceof Error ? error.message : String(error);
        setOutput([{ text: message, tone: "error" }]);
        setProblems([message]);
        pushLog(`Error: ${message}`);
      }
    } finally {
      setRunning(false);
      controller.current = null;
    }
  };

  const checkTests = async () => {
    if (kind !== "browser-js") {
      setBottom("tests");
      setMobileTab("output");
      setOutput([{ text: "Test cases run for JSON functions in JavaScript only. Other languages use the output panel.", tone: "muted" }]);
      return;
    }
    setBottom("tests");
    setMobileTab("output");
    setRunning(true);
    const next = [...tests];
    for (const test of next) {
      try {
        const raw = test.args.trim().replace(/^\[|\]$/g, "");
        const args = (raw ? JSON.parse(`[${raw}]`) : []) as unknown[];
        const expected = JSON.parse(test.expected) as unknown;
        const run = await runInSandbox(active.code, "solve", [args], 2000);
        const result = run.results[0];
        if (!result || result.error) {
          test.state = "error";
          test.actual = result?.error ?? "no result";
        } else {
          const actual = JSON.parse(result.value);
          test.state = JSON.stringify(actual) === JSON.stringify(expected) ? "pass" : "fail";
          test.actual = JSON.stringify(actual);
        }
      } catch (error) {
        test.state = "error";
        test.actual = error instanceof Error ? error.message : "bad JSON";
      }
    }
    setTests(next);
    setRunning(false);
    pushLog(`Ran ${next.length} test case(s).`);
  };

  const format = () => {
    const result = tidy(active.code, active.lang);
    updateActive({ code: result.code });
    toast(result.changed ? result.note : "Nothing to tidy.", "info");
  };

  const snapshot = (note: string) => {
    const next = pushHistory(active.id, active.code, note);
    setHistory(next);
    toast("Snapshot saved to this browser.", "ok");
  };

  const exitZen = useCallback(() => {
    const returnScroll = returnScrollRef.current;
    setZen(false);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        fullscreenButtonRef.current?.focus({ preventScroll: true });
        window.scrollTo(0, returnScroll);
      });
    });
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        const next = pushHistory(active.id, active.code, "Keyboard save");
        setHistory(next);
        toast("Snapshot saved to this browser.", "ok");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active.id, active.code]);

  useEffect(() => {
    if (!zen) return;
    document.documentElement.classList.add("studio-fullscreen-active");
    document.body.classList.add("studio-fullscreen-active");
    document.body.dataset.studioFullscreen = "true";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector('[role="dialog"]')) return;
      event.preventDefault();
      event.stopPropagation();
      exitZen();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.documentElement.classList.remove("studio-fullscreen-active");
      document.body.classList.remove("studio-fullscreen-active");
      delete document.body.dataset.studioFullscreen;
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [zen, exitZen]);

  const download = () => {
    const blob = new Blob([active.code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = active.name;
    anchor.click();
    URL.revokeObjectURL(url);
    toast("File downloaded.", "ok");
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(active.code);
      toast("Code copied.", "ok");
    } catch {
      toast("The browser blocked the clipboard.", "warn");
    }
  };

  const toggleZen = () => {
    if (zen) {
      exitZen();
      return;
    }
    returnScrollRef.current = window.scrollY;
    setMobileTab("code");
    setZen(true);
  };

  const addFile = () => {
    const next = freshFile(active.lang, files.length);
    setFiles((current) => [...current, next]);
    setActiveId(next.id);
  };

  const deleteFile = (id: string) => {
    if (files.length === 1) {
      toast("Keep at least one file.", "warn");
      return;
    }
    const next = files.filter((file) => file.id !== id);
    setFiles(next);
    if (activeId === id) setActiveId(next[0].id);
  };

  const diffRows = diff ? lineDiff(diff.code, active.code) : [];

  return (
    <div
      ref={shellRef}
      data-testid="studio-shell"
      data-fullscreen={zen ? "true" : undefined}
      className={
        zen
          ? "studio-fullscreen fixed inset-0 z-[70] flex h-dvh w-screen max-w-none flex-col overflow-hidden rounded-none border-0 bg-void p-0"
          : "min-h-0 rounded-2xl border border-line bg-abyss"
      }
    >
      {/* Toolbar */}
      <div data-testid="studio-toolbar" className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-line px-2 py-2">
        <label className="sr-only" htmlFor="studio-language">
          Language
        </label>
        <select
          id="studio-language"
          value={active.lang}
          onChange={(event) => {
            const lang = event.target.value as StudioLang;
            const next = languageInfo(lang);
            updateActive({ lang, name: `main.${next.extension}`, code: active.code.trim() === languageInfo(active.lang).starter.trim() ? next.starter : active.code });
          }}
          className="rounded-lg border border-line bg-panel px-2 py-1.5 text-xs text-ink"
        >
          {LANGUAGES.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
              {item.kind === "unavailable" ? " (not available)" : item.kind === "remote" ? " (needs service)" : ""}
            </option>
          ))}
        </select>

        <Button size="sm" onClick={run} disabled={running || !canRun}>
          <Play size={13} weight="fill" aria-hidden="true" /> Run
        </Button>
        <Button size="sm" variant="secondary" onClick={checkTests} disabled={running}>
          <Code size={13} aria-hidden="true" /> Test
        </Button>
        <Button size="sm" variant="secondary" onClick={stop} disabled={!running || !canCancel}>
          <Stop size={13} aria-hidden="true" /> Stop
        </Button>
        <Button size="sm" variant="secondary" onClick={format}>
          <Wrench size={13} aria-hidden="true" /> Tidy
        </Button>
        <Button size="sm" variant="secondary" onClick={() => snapshot("Manual save")}>
          <FloppyDisk size={13} aria-hidden="true" /> Snapshot
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setHistoryOpen(true)}>
          <ClockCounterClockwise size={13} aria-hidden="true" /> History
        </Button>
        <Button size="sm" variant="secondary" onClick={copy} aria-label="Copy code">
          <Copy size={13} aria-hidden="true" />
        </Button>
        <Button size="sm" variant="secondary" onClick={download} aria-label="Download file">
          <DownloadSimple size={13} aria-hidden="true" />
        </Button>
        <button
          ref={fullscreenButtonRef}
          type="button"
          data-testid="studio-fullscreen-toggle"
          onClick={toggleZen}
          aria-label={zen ? "Exit Fullscreen" : "Fullscreen"}
          title={zen ? "Exit Fullscreen" : "Fullscreen"}
          className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-panel text-muted hover:text-ink"
        >
          {zen ? <CornersIn size={14} aria-hidden="true" /> : <CornersOut size={14} aria-hidden="true" />}
        </button>
        <span className="caption-5 ml-auto flex items-center gap-1.5 text-dim">
          <span className={`h-1.5 w-1.5 rounded-full ${saveState === "saved" ? "bg-mint" : "bg-gold"}`} aria-hidden="true" />
          {saveState === "saving" ? "Saving…" : saveState === "saved" ? "Draft saved" : "Not saved yet"}
        </span>
      </div>

      {zen ? <ModerationNoticeBanner standing={moderationStanding} variant="fullscreen" /> : null}

      <div className="shrink-0 border-b border-line px-2 py-1.5">
        <p className="caption-5 text-dim">
          {info.note}
          {kind === "remote" && remoteReady === false ? " · No code service is connected, so Run will stop with a clear message." : ""}
          {kind === "unavailable" ? " · This language is listed for the roadmap, not for execution." : ""}
        </p>
      </div>

      {/* Mobile tabs */}
      <div className="flex shrink-0 border-b border-line lg:hidden" role="tablist" aria-label="Workspace panels">
        {(["files", "code", "output", "mentor", "visualize"] as MobileTab[]).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={mobileTab === tab}
            onClick={() => setMobileTab(tab)}
            className={`flex-1 px-1 py-2 text-[11px] font-medium capitalize ${
              mobileTab === tab ? "border-b-2 border-electric text-cyan" : "text-dim"
            }`}
          >
            {tab === "mentor" ? "AI" : tab}
          </button>
        ))}
      </div>

      <div
        className={`grid gap-0 lg:grid-cols-[240px_minmax(0,1fr)_290px] ${
          zen ? "min-h-0 flex-1 grid-rows-[minmax(0,1fr)] overflow-hidden" : ""
        }`}
      >
        {/* File explorer */}
        <div
          className={`border-line p-2 lg:border-r ${zen ? "min-h-0 overflow-y-auto" : ""} ${
            mobileTab === "files" ? "block" : "hidden"
          } lg:block`}
        >
          <div className="mb-1.5 flex items-center justify-between">
            <p className="caption-5 tracking-[0.14em] text-dim uppercase">Files</p>
            <button type="button" onClick={addFile} aria-label="New file" className="rounded p-1 text-dim hover:text-ink">
              <FilePlus size={14} aria-hidden="true" />
            </button>
          </div>
          <ul className="space-y-0.5">
            {files.map((file) => (
              <li key={file.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActiveId(file.id)}
                  aria-current={file.id === activeId ? "true" : undefined}
                  className={`flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-xs ${
                    file.id === activeId ? "bg-panel text-ink" : "text-muted hover:bg-panel/60"
                  }`}
                >
                  <FileCode size={12} className="shrink-0 text-dim" aria-hidden="true" />
                  <span className="truncate">{file.name}</span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteFile(file.id)}
                  aria-label={`Delete ${file.name}`}
                  className="rounded p-0.5 text-dim hover:text-[#ff9a9a]"
                >
                  <X size={11} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>

          <p className="caption-5 mt-3 mb-1 tracking-[0.14em] text-dim uppercase">Input</p>
          <textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            rows={4}
            placeholder="Text for INPUT or stdin"
            aria-label="Custom input"
            className="w-full rounded-lg border border-line bg-panel px-2 py-1.5 font-mono text-xs text-ink outline-none focus:border-cyan"
          />
          <p className="caption-5 mt-1 text-dim">
            JavaScript reads it as <code className="text-muted">INPUT</code>. Python and compiled languages read it as stdin.
          </p>

          <p className="caption-5 mt-3 mb-1 tracking-[0.14em] text-dim uppercase">Shortcuts</p>
          <ul className="space-y-0.5 text-[11px] text-dim">
            <li>Ctrl/Cmd + Enter · Run</li>
            <li>Ctrl/Cmd + S · Snapshot</li>
            <li>Ctrl/Cmd + K · Command palette</li>
            <li>Ctrl/Cmd + / · Comment</li>
          </ul>
        </div>

        {/* Editor + bottom panel */}
        <div
          className={
            zen
              ? `min-w-0 flex min-h-0 flex-col overflow-hidden lg:flex ${
                  mobileTab === "code" || mobileTab === "output" ? "" : "hidden"
                }`
              : `min-w-0 ${mobileTab === "code" || mobileTab === "output" ? "block" : "hidden"} lg:block`
          }
        >
          <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-line px-1.5 py-1" role="tablist" aria-label="Open files">
            {files.map((file) => (
              <button
                key={file.id}
                type="button"
                role="tab"
                aria-selected={file.id === activeId}
                onClick={() => setActiveId(file.id)}
                className={`shrink-0 rounded-t-md border-b-2 px-2 py-1 text-xs ${
                  file.id === activeId ? "border-electric text-ink" : "border-transparent text-dim hover:text-muted"
                }`}
              >
                {file.name}
              </button>
            ))}
          </div>

          <div
            className={`${mobileTab === "output" ? "hidden lg:block" : "block"} ${
              zen ? "min-h-0 flex-1" : "h-[380px] md:h-[440px]"
            } w-full min-w-0`}
          >
            <CodeEditor
              value={active.code}
              language={active.lang}
              fontSize={14}
              onChange={(code) => updateActive({ code })}
              onRunShortcut={run}
              ariaLabel={`Code editor for ${active.name}`}
            />
          </div>

          {/* Bottom panel */}
          <div className={`shrink-0 border-t border-line ${mobileTab === "code" ? "hidden lg:block" : "block"}`}>
            <div className="flex items-center gap-1 overflow-x-auto px-1.5 pt-1" role="tablist" aria-label="Output panels">
              {(
                [
                  ["output", "Output", Terminal],
                  ["tests", "Tests", Code],
                  ["problems", "Problems", Warning],
                  ["terminal", "Terminal", FolderOpen],
                ] as [BottomTab, string, typeof Terminal][]
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={bottom === id}
                  onClick={() => setBottom(id)}
                  className={`inline-flex items-center gap-1 rounded-t-md px-2 py-1 text-xs ${
                    bottom === id ? "bg-panel text-ink" : "text-dim hover:text-muted"
                  }`}
                >
                  <Icon size={12} aria-hidden="true" /> {label}
                  {id === "problems" && problems.length > 0 ? <Badge tone="neutral">{problems.length}</Badge> : null}
                </button>
              ))}
              {zora ? (
                <span className="caption-5 ml-auto flex items-center gap-2 pr-1 text-dim">
                  <ClockCounterClockwise size={11} aria-hidden="true" /> {zora.ms} ms
                  {zora.memory ? ` · ${(zora.memory / 1024 / 1024).toFixed(1)} MB` : " · memory not measured"}
                </span>
              ) : null}
            </div>

            <div className={`scrollbar-slim overflow-y-auto border-t border-line bg-[#0a1120] p-2.5 font-mono text-xs ${zen ? "h-[clamp(140px,28dvh,220px)]" : "h-[190px]"}`}>
              {bottom === "output" ? (
                output.length === 0 ? (
                  <p className="text-[#61708c]">Press Run. Output appears here.</p>
                ) : (
                  output.map((line, index) => (
                    <pre
                      key={index}
                      className={`whitespace-pre-wrap ${
                        line.tone === "error" ? "text-[#ff9a9a]" : line.tone === "muted" ? "text-[#8fa3c8]" : "text-[#c8d6ec]"
                      }`}
                    >
                      {line.text}
                    </pre>
                  ))
                )
              ) : null}

              {bottom === "tests" ? (
                <div className="space-y-2">
                  <p className="text-[#8fa3c8]">
                    Tests call <code>solve(...)</code> in JavaScript. Write arguments as JSON.
                  </p>
                  {tests.map((test, index) => (
                    <div key={index} className="flex flex-wrap items-center gap-1.5">
                      <input
                        value={test.args}
                        onChange={(event) =>
                          setTests((current) => current.map((item, i) => (i === index ? { ...item, args: event.target.value } : item)))
                        }
                        aria-label={`Test ${index + 1} arguments`}
                        className="w-28 rounded border border-[#223052] bg-[#0a1120] px-1.5 py-0.5 text-[#c8d6ec]"
                      />
                      <span className="text-[#4e5f80]">→</span>
                      <input
                        value={test.expected}
                        onChange={(event) =>
                          setTests((current) => current.map((item, i) => (i === index ? { ...item, expected: event.target.value } : item)))
                        }
                        aria-label={`Test ${index + 1} expected value`}
                        className="w-24 rounded border border-[#223052] bg-[#0a1120] px-1.5 py-0.5 text-[#c8d6ec]"
                      />
                      {test.state ? (
                        <span className={test.state === "pass" ? "text-[#9fe0bd]" : "text-[#ff9a9a]"}>
                          {test.state === "pass" ? "pass" : `${test.state}: ${test.actual ?? ""}`}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setTests((current) => current.filter((_, i) => i !== index))}
                        aria-label="Remove test"
                        className="text-[#4e5f80] hover:text-[#ff9a9a]"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setTests((current) => [...current, { args: "", expected: "" }])}
                    className="rounded border border-[#223052] px-1.5 py-0.5 text-[#8fa3c8] hover:text-ink"
                  >
                    + Add case
                  </button>
                </div>
              ) : null}

              {bottom === "problems" ? (
                problems.length === 0 ? (
                  <p className="text-[#61708c]">No errors reported.</p>
                ) : (
                  problems.map((problem, index) => (
                    <pre key={index} className="whitespace-pre-wrap text-[#ff9a9a]">
                      {problem}
                    </pre>
                  ))
                )
              ) : null}

              {bottom === "terminal" ? (
                log.length === 0 ? (
                  <p className="text-[#61708c]">No runs yet.</p>
                ) : (
                  log.map((line, index) => (
                    <p key={index} className="whitespace-pre-wrap text-[#8fa3c8]">
                      {line}
                    </p>
                  ))
                )
              ) : null}
            </div>
          </div>

          {preview ? (
            <div className="shrink-0 border-t border-line p-2">
              <HtmlPreview html={preview} title="Preview" className={zen ? "h-48 w-full bg-white" : "h-64 w-full bg-white"} />
            </div>
          ) : null}
        </div>

        {/* Right: mentor + visualization */}
        <div
          className={`min-w-0 border-line p-2 lg:border-l ${zen ? "min-h-0 overflow-y-auto" : ""} ${
            mobileTab === "mentor" || mobileTab === "visualize" ? "block" : "hidden"
          } lg:block`}
        >
          <div className={mobileTab === "visualize" ? "hidden lg:block" : ""}>
            <MentorPanel code={active.code} compact />
          </div>

          <div className={`mt-2 ${mobileTab === "mentor" ? "hidden lg:block" : ""}`}>
            <Panel className="p-2.5">
              <div className="flex items-center justify-between gap-1">
                <p className="caption-5 tracking-[0.14em] text-dim uppercase">Visualise</p>
                <button
                  type="button"
                  onClick={() => setCompare((value) => !value)}
                  aria-pressed={compare}
                  className={`caption-5 inline-flex items-center gap-1 rounded px-1 ${
                    compare ? "text-cyan" : "text-dim hover:text-muted"
                  }`}
                >
                  <Columns size={11} aria-hidden="true" /> Compare
                </button>
              </div>
              <label className="sr-only" htmlFor="algo-select">
                Algorithm
              </label>
              <select
                id="algo-select"
                value={algoId}
                onChange={(event) => {
                  setAlgoId(event.target.value);
                  setFrameIndex(0);
                  setPlaying(false);
                  setBreakpoints([]);
                }}
                className="mt-1 w-full rounded-md border border-line bg-panel px-1.5 py-1 text-xs text-ink"
              >
                {ALGORITHMS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <p className="caption-5 mt-1 text-dim">
                {algorithm.topic} · {algorithm.input}
              </p>

              <div className="mt-2 flex h-16 items-end gap-0.5" aria-hidden="true">
                {(frame?.array ?? []).map((value, index) => {
                  const max = Math.max(...(frame?.array ?? [1]));
                  const height = Math.max(6, Math.round((value / max) * 56));
                  const hot = frame?.highlight?.includes(index);
                  return (
                    <div
                      key={`${index}-${value}`}
                      style={{ height }}
                      className={`flex-1 rounded-t ${hot ? "bg-cyan" : "bg-[#3a4f78]"}`}
                    />
                  );
                })}
              </div>
              {(frame?.array ?? []).length > 0 ? (
                <p className="caption-5 mt-0.5 text-center font-mono text-muted">[{frame?.array?.join(", ")}]</p>
              ) : null}

              <p className="caption-2 mt-1.5 text-muted">{frame?.note}</p>

              <div className="mt-1.5 grid grid-cols-2 gap-1 text-[11px]">
                {Object.entries(frame?.vars ?? {}).map(([key, value]) => (
                  <div key={key} className="rounded border border-line-soft bg-abyss px-1.5 py-0.5">
                    <span className="text-dim">{key}: </span>
                    <span className="font-mono text-ink">{String(value)}</span>
                  </div>
                ))}
              </div>

              <div className="mt-1.5 rounded border border-line-soft bg-abyss px-1.5 py-1">
                <p className="caption-5 text-dim">Stack ({frame?.stack.length ?? 0})</p>
                <p className="font-mono text-[11px] text-muted">
                  {(frame?.stack ?? []).length === 0 ? "empty" : [...(frame?.stack ?? [])].reverse().join(" ← ")}
                </p>
                {frame?.returned ? <p className="caption-5 text-mint">returned {frame.returned}</p> : null}
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setFrameIndex(0);
                    setPlaying(false);
                  }}
                  aria-label="Restart"
                  className="rounded border border-line p-1 text-dim hover:text-ink"
                >
                  <ArrowsClockwise size={11} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setFrameIndex((value) => Math.max(0, value - 1))}
                  aria-label="Previous step"
                  className="rounded border border-line p-1 text-dim hover:text-ink"
                >
                  <SkipBack size={11} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setPlaying((value) => !value)}
                  aria-label={playing ? "Pause" : "Play"}
                  className="rounded border border-line p-1 text-ink"
                >
                  {playing ? <Pause size={11} weight="fill" aria-hidden="true" /> : <Play size={11} weight="fill" aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  onClick={() => setFrameIndex((value) => Math.min(frames.length - 1, value + 1))}
                  aria-label="Next step"
                  className="rounded border border-line p-1 text-dim hover:text-ink"
                >
                  <SkipForward size={11} aria-hidden="true" />
                </button>
                <span className="caption-5 text-dim">
                  {frameIndex + 1}/{frames.length}
                </span>
              </div>

              <label className="caption-5 mt-1.5 flex items-center gap-2 text-dim">
                Speed
                <input
                  type="range"
                  min={150}
                  max={1400}
                  step={50}
                  value={1550 - speed}
                  onChange={(event) => setSpeed(1550 - Number(event.target.value))}
                  className="w-full accent-[#00bfff]"
                  aria-label="Execution speed"
                />
              </label>

              <div className="mt-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setBreakpoints((current) =>
                      current.includes(frame.line) ? current.filter((line) => line !== frame.line) : [...current, frame.line],
                    )
                  }
                  className={`caption-5 rounded border px-1.5 py-0.5 ${
                    breakpoints.includes(frame.line) ? "border-[#6a2530] text-[#ff9a9a]" : "border-line text-dim hover:text-muted"
                  }`}
                >
                  {breakpoints.includes(frame.line) ? "Remove breakpoint" : `Break at line ${frame.line}`}
                </button>
                <Badge tone="neutral">{breakpoints.length} bp</Badge>
              </div>

              <details className="mt-1.5">
                <summary className="caption-5 cursor-pointer text-dim">Code with current line</summary>
                <ol className="mt-1 max-h-40 overflow-y-auto rounded border border-line-soft bg-abyss p-1 font-mono text-[10px]">
                  {algorithm.code.map((line, index) => (
                    <li
                      key={index}
                      className={`flex gap-2 px-1 ${
                        index + 1 === frame?.line ? "rounded bg-[#0b2a3d] text-cyan" : breakpoints.includes(index + 1) ? "text-[#ff9a9a]" : "text-[#8fa3c8]"
                      }`}
                    >
                      <span className="w-4 text-right text-[#4e5f80]">{index + 1}</span>
                      <span className="whitespace-pre">{line}</span>
                    </li>
                  ))}
                </ol>
              </details>

              {compare && compareAlgo ? (
                <div className="mt-1.5 rounded border border-line-soft bg-abyss p-1.5 text-[11px]">
                  <p className="text-dim">Compare with {compareAlgo.name}</p>
                  <p className="text-muted">
                    {algorithm.name}: {frames.length} steps · {compareAlgo.name}: {compareFrames.length} steps
                  </p>
                  <p className="caption-5 text-dim">
                    Same input, same result, different amount of work. Fewer steps usually means less time.
                  </p>
                </div>
              ) : null}
            </Panel>
          </div>
        </div>
      </div>

      {/* History modal */}
      <Modal open={historyOpen} onClose={() => setHistoryOpen(false)} title="Code history" width="max-w-xl">
        <div className="space-y-2">
          <p className="caption-2 text-muted">
            Snapshots stay in this browser for this file. The current code is compared with the snapshot you pick.
          </p>
          {history.length === 0 ? (
            <p className="body-6 text-muted">No snapshots yet. Press Snapshot to keep a copy.</p>
          ) : (
            <ul className="space-y-1.5">
              {history.map((item) => (
                <li key={item.at} className="flex flex-wrap items-center gap-2 rounded-lg border border-line-soft bg-abyss p-2">
                  <span className="caption-3 flex-1 text-ink">{new Date(item.at).toLocaleString()}</span>
                  <span className="caption-5 text-dim">{item.note}</span>
                  <button
                    type="button"
                    onClick={() => {
                      updateActive({ code: item.code });
                      setHistoryOpen(false);
                      toast("Snapshot restored.", "ok");
                    }}
                    className="caption-5 rounded border border-line px-1.5 py-0.5 text-muted hover:text-ink"
                  >
                    Restore
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDiff(item);
                      setHistoryOpen(false);
                    }}
                    className="caption-5 rounded border border-line px-1.5 py-0.5 text-muted hover:text-ink"
                  >
                    Compare
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() => {
              clearHistory(active.id);
              setHistory([]);
              toast("History cleared for this file.", "info");
            }}
            className="caption-5 inline-flex items-center gap-1 text-dim hover:text-[#ff9a9a]"
          >
            <Trash size={11} aria-hidden="true" /> Clear history
          </button>
        </div>
      </Modal>

      <Modal open={Boolean(diff)} onClose={() => setDiff(null)} title="Compare with snapshot" width="max-w-2xl">
        <div className="scrollbar-slim max-h-[60vh] overflow-auto rounded-lg border border-line bg-[#0a1120] font-mono text-[11px]">
          {diffRows.map((row, index) => (
            <div
              key={index}
              className={
                row.kind === "add"
                  ? "flex gap-2 bg-[#082417] px-2 text-[#9fe0bd]"
                  : row.kind === "remove"
                    ? "flex gap-2 bg-[#2a0d12] px-2 text-[#ffb3b3]"
                    : "flex gap-2 px-2 text-[#61708c]"
              }
            >
              <span className="w-6 shrink-0 text-right text-[#3f5375]">{row.left ?? ""}</span>
              <span className="w-6 shrink-0 text-right text-[#3f5375]">{row.right ?? ""}</span>
              <span className="whitespace-pre-wrap">{row.text || " "}</span>
            </div>
          ))}
        </div>
        <p className="caption-5 mt-2 text-dim">Left numbers are the snapshot. Right numbers are the current code.</p>
      </Modal>

      <Toaster />
    </div>
  );
}
