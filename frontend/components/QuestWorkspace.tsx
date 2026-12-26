"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowClockwise,
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Clock,
  Eye,
  Lightbulb,
  LockSimple,
  Play,
  ShieldStar,
  Sparkle,
  Terminal,
  XCircle,
} from "@phosphor-icons/react";
import { CodeEditor } from "@/frontend/components/CodeEditor";
import { HtmlPreview } from "@/frontend/components/HtmlPreview";
import { MentorPanel } from "@/frontend/components/MentorPanel";
import { questUnlocked, useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Button, Panel } from "@/frontend/components/ui";
import { localize, t } from "@/packages/shared/i18n";
import type { Quest, TestResult } from "@/packages/shared/types";
import { QUESTS } from "@/packages/curriculum/quests/index";
import { STYLE_MARKUP, checkMarkup, checkStyles, gradeJs, normalizeConsoleOutput, runInSandbox } from "@/frontend/lib/runner";
import { classifyMistake } from "@/packages/analytics/mistakes";

type Tab = "output" | "tests" | "mentor";

const HINTS_PER_LEVEL = 3;

export function QuestWorkspace({ quest }: { quest: Quest }) {
  const { progress, lang, ready, saveDraft, saveReflection, award, countAttempt, claimHint, recordMistake } = useProgress();
  const [code, setCode] = useState(quest.starter);
  const [tab, setTab] = useState<Tab>("output");
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState<string[]>([]);
  const [results, setResults] = useState<TestResult[]>([]);
  const [pass, setPass] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [won, setWon] = useState<{ xp: number; first: boolean } | null>(null);
  const [justWon, setJustWon] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [reflection, setReflection] = useState("");
  const [reflectionSaved, setReflectionSaved] = useState(false);
  const loadedDraft = useRef(false);

  useEffect(() => {
    if (!ready || loadedDraft.current) return;
    loadedDraft.current = true;
    if (progress.drafts[quest.id]) setCode(progress.drafts[quest.id]);
    if (progress.reflections[quest.id]) {
      setReflection(progress.reflections[quest.id]);
      setReflectionSaved(true);
    }
    if (progress.wins[quest.id]) setWon({ xp: progress.wins[quest.id].xp, first: false });
    setHintLevel(progress.hints[quest.id] ? 1 : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    const id = window.setTimeout(() => saveDraft(quest.id, code), 700);
    return () => window.clearTimeout(id);
  }, [code, quest.id, ready, saveDraft]);

  useEffect(() => {
    const id = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const isPreview = quest.kind === "markup" || quest.kind === "style";

  const previewDoc = useMemo(() => {
    if (quest.kind === "markup") {
      return `<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:system-ui,sans-serif;color:#111;background:#fff;margin:16px;line-height:1.5}*{box-sizing:border-box}</style></head><body>${code}</body></html>`;
    }
    return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:16px;background:#fff;color:#111;font-family:system-ui,sans-serif}article{border:1px solid #d8d8e8}</style><style>${code}</style></head><body style="width:100%">${STYLE_MARKUP}</body></html>`;
  }, [code, quest.kind]);

  const lastCheck = results.length
    ? results
        .filter((r) => !r.pass)
        .slice(0, 1)
        .map((r) => `input ${r.input} · expected ${r.expected} · got ${r.actual}`)
        .join("") || "all checks passed"
    : undefined;

  const run = async (mode: "run" | "check") => {
    if (busy || !ready) return;
    setBusy(true);
    setError(null);
    setOutput([]);
    if (mode === "check") {
      countAttempt(quest.id);
      setWon(null);
    }
    setPass(null);
    try {
      if (quest.kind === "markup") {
        const graded = checkMarkup(code, quest.checks);
        setResults(graded.results);
        setOutput([`${graded.results.filter((r) => r.pass).length} of ${graded.results.length} structure checks pass.`]);
        if (mode === "check" && !graded.pass) {
          const found = classifyMistake({ quest, results: graded.results });
          recordMistake({ questId: quest.id, kind: found.kind, detail: found.detail });
        }
        finish(graded.pass, mode);
      } else if (quest.kind === "style") {
        const graded = await checkStyles(code, quest.checks);
        setResults(graded.results);
        setOutput([`${graded.results.filter((r) => r.pass).length} of ${graded.results.length} style checks pass.`]);
        if (mode === "check" && !graded.pass) {
          const found = classifyMistake({ quest, results: graded.results });
          recordMistake({ questId: quest.id, kind: found.kind, detail: found.detail });
        }
        finish(graded.pass, mode);
      } else if (quest.kind === "console") {
        const runResult = await runInSandbox(code, null, [], 2500);
        const lines = runResult.logs.length > 0 ? runResult.logs : ["(no console output)"];
        setOutput(lines);
        const actual = normalizeConsoleOutput(runResult.logs.join("\n"));
        const expected = normalizeConsoleOutput(quest.expectedOutput);
        const single: TestResult = {
          index: 0,
          hidden: false,
          label: "console output",
          input: "run the program",
          expected: quest.expectedOutput,
          actual: actual || "(no output)",
          pass: actual === expected,
        };
        setResults([single]);
        if (mode === "check" && !single.pass) {
          const found = classifyMistake({ quest, results: [single] });
          recordMistake({ questId: quest.id, kind: found.kind, detail: found.detail });
        }
        finish(single.pass, mode);
      } else {
        const runResult = await runInSandbox(code, quest.entry, quest.tests.map((test) => test.args), 2500);
        setOutput(runResult.logs.length > 0 ? runResult.logs : ["(no console output)"]);
        if (runResult.error) setError(runResult.error);
        const graded = gradeJs(quest, runResult);
        setResults(graded.results);
        if (mode === "check" && !graded.pass) {
          const found = classifyMistake({ quest, error: runResult.error, results: graded.results });
          recordMistake({ questId: quest.id, kind: found.kind, detail: found.detail });
        }
        finish(graded.pass, mode);
      }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      setError(message === "timeout" ? t("timeout", lang) : message);
      if (mode === "check") {
        const found = classifyMistake({ quest, error: message, results: [] });
        recordMistake({ questId: quest.id, kind: found.kind, detail: found.detail });
      }
      setPass(false);
      setTab("output");
    } finally {
      setBusy(false);
    }
  };

  const finish = (passed: boolean, mode: "run" | "check") => {
    setPass(passed);
    if (mode === "check") setTab("tests");
    if (passed && mode === "check") {
      const first = !progress.wins[quest.id];
      const result = award(quest.id);
      setWon({ xp: first ? quest.xp : 0, first });
      if (first) setJustWon(true);
    }
  };

  const resetCode = () => {
    setCode(quest.starter);
    setResults([]);
    setOutput([]);
    setPass(null);
    setError(null);
  };

  const revealHint = () => {
    if (hintLevel >= HINTS_PER_LEVEL) return;
    setHintLevel((value) => value + 1);
    claimHint(quest.id);
  };

  const hints = [
    { title: "Concept", body: localize(quest.concept, lang) },
    { title: "Direction", body: localize(quest.hint, lang) },
    {
      title: "Debug checklist",
      body: "Check the boundary cases first: empty input, one item, and the largest allowed value. Then read your return line and confirm it sends the exact type the checker expects.",
    },
  ];

  const next = QUESTS.find((q) => q.path === quest.path && q.world === quest.world && q.index === quest.index + 1);
  const nextUnlocked = next ? questUnlocked({ ...progress, wins: { ...progress.wins, [quest.id]: progress.wins[quest.id] ?? { at: "", xp: 0, attempts: 0, hints: 0, independent: true } } }, next.id) : false;

  const language = quest.lang;

  return (
    <div className="mx-auto w-full max-w-[1400px] px-3 py-4 sm:px-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Link
          href="/quests"
          className="inline-flex items-center gap-1 rounded-lg border border-line bg-panel px-2 py-1.5 text-sm text-muted transition-colors duration-300 hover:text-ink"
        >
          <ArrowLeft size={14} aria-hidden="true" /> {t("back_to_map", lang)}
        </Link>
        <span className="caption-4 text-dim">{quest.path === "dsa" ? "DSA" : "Full Stack"} · World {quest.world}</span>
        <Badge tone={quest.boss ? "gold" : "neutral"}>{quest.code}</Badge>
        {quest.boss ? (
          <Badge tone="crimson">
            <ShieldStar size={12} aria-hidden="true" /> {t("boss", lang)}
          </Badge>
        ) : null}
        {won ? (
          <Badge tone="mint">
            <CheckCircle size={12} weight="fill" aria-hidden="true" /> {t("completed", lang)}
          </Badge>
        ) : null}
        <div className="ml-auto flex items-center gap-2">
          <span className="caption-4 flex items-center gap-1 text-dim">
            <Clock size={12} aria-hidden="true" /> {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
          </span>
          <Badge tone="electric">{quest.xp} XP</Badge>
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-[300px_minmax(0,1fr)_340px]">
        {/* LEFT: brief */}
        <div className="space-y-3">
          <Panel className="p-4">
            <p className="caption-5 text-dim">{quest.code} · {quest.boss ? "Boss quest" : "Quest"}</p>
            <h1 className="heading-6 mt-1">{localize(quest.title, lang)}</h1>
            <div className="mt-3 rounded-xl border border-[#0b5f79] bg-[#072839] p-3">
              <p className="caption-3 mb-1 text-cyan">{t("goal", lang)}</p>
              <p className="body-6 text-ink">{localize(quest.goal, lang)}</p>
            </div>

            <div className="mt-4">
              <p className="caption-4 mb-1 text-dim uppercase">{t("concept", lang)}</p>
              <p className="body-6 text-muted">{localize(quest.concept, lang)}</p>
            </div>

            {quest.kind === "code" ? (
              <div className="mt-4 rounded-xl border border-line-soft bg-abyss p-3">
                <p className="caption-3 mb-1 text-muted">Function</p>
                <code className="caption-4 block font-mono text-cyan">{quest.signature ?? `${quest.entry}()`}</code>
                <p className="caption-5 mt-2 text-dim">{t("checks_function", lang)}</p>
              </div>
            ) : quest.kind === "console" ? (
              <div className="mt-4 rounded-xl border border-line-soft bg-abyss p-3">
                <p className="caption-3 mb-1 text-muted">{t("checks", lang)}</p>
                <p className="caption-5 text-dim">{t("checks_console", lang)}</p>
              </div>
            ) : quest.kind === "markup" ? (
              <div className="mt-4 rounded-xl border border-line-soft bg-abyss p-3">
                <p className="caption-3 mb-1 text-muted">{t("checks", lang)}</p>
                <p className="caption-5 text-dim">{t("checks_html", lang)}</p>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-line-soft bg-abyss p-3">
                <p className="caption-3 mb-1 text-muted">{t("checks", lang)}</p>
                <p className="caption-5 text-dim">{t("checks_css", lang)}</p>
              </div>
            )}
          </Panel>

          <Panel className="p-4">
            <div className="flex items-center justify-between">
              <p className="caption-4 text-dim uppercase">{t("hint", lang)}</p>
              <span className="caption-5 text-dim">{hintLevel}/{HINTS_PER_LEVEL}</span>
            </div>
            <div className="mt-2 space-y-2">
              {hints.slice(0, hintLevel).map((hint) => (
                <div key={hint.title} className="rounded-lg border border-line-soft bg-abyss p-2">
                  <p className="caption-3 text-gold">{hint.title}</p>
                  <p className="caption-2 mt-1 text-muted">{hint.body}</p>
                </div>
              ))}
              {hintLevel < HINTS_PER_LEVEL ? (
                <Button size="sm" variant="secondary" onClick={revealHint} className="w-full">
                  <Lightbulb size={14} aria-hidden="true" /> {hintLevel === 0 ? t("hint", lang) : "One more hint"}
                </Button>
              ) : (
                <p className="caption-5 text-dim">{t("hint_used", lang)}</p>
              )}
            </div>
          </Panel>
        </div>

        {/* CENTER: editor */}
        <div className="flex min-w-0 flex-col gap-3">
          <Panel className="flex min-h-[420px] flex-col overflow-hidden p-0">
            <div className="flex flex-wrap items-center gap-2 border-b border-line-soft px-3 py-2">
              <span className="caption-3 rounded-md border border-line bg-abyss px-2 py-0.5 text-muted">
                {language === "javascript" ? "script.js" : language === "html" ? "index.html" : language === "css" ? "style.css" : `main.${language}`}
              </span>
              <span className="caption-5 text-dim">{t("shortcut_note", lang)}</span>
              <div className="ml-auto flex items-center gap-1.5">
                <Button size="sm" variant="secondary" onClick={resetCode} aria-label={t("reset", lang)}>
                  <ArrowClockwise size={14} aria-hidden="true" /> {t("reset", lang)}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => run("run")} disabled={busy} aria-label={t("run", lang)}>
                  <Play size={14} weight="fill" aria-hidden="true" /> {t("run", lang)}
                </Button>
                <Button size="sm" onClick={() => run("check")} disabled={busy} aria-label={t("check", lang)}>
                  {busy ? "Working…" : t("check", lang)}
                </Button>
              </div>
            </div>
            <div className="min-h-[320px] flex-1">
              <CodeEditor
                value={code}
                language={language}
                fontSize={progress.settings.editorFontSize}
                onChange={setCode}
                onRunShortcut={() => run("run")}
                ariaLabel={`${localize(quest.title, lang)} code editor`}
              />
            </div>
            <div className="flex items-center justify-between border-t border-line-soft px-3 py-1.5">
              <span className="caption-5 text-dim">
                {code === quest.starter ? "Starter code" : progress.drafts[quest.id] === code ? t("save_draft", lang) : t("saving", lang)}
              </span>
              <span className="caption-5 text-dim">{t("draft_note", lang)}</span>
            </div>
          </Panel>

          {isPreview ? (
            <Panel className="overflow-hidden p-0">
              <div className="flex items-center gap-2 border-b border-line-soft px-3 py-2">
                <Eye size={14} className="text-cyan" aria-hidden="true" />
                <span className="caption-3">{t("preview", lang)}</span>
                <span className="caption-5 ml-auto text-dim">Real browser rendering</span>
              </div>
              <HtmlPreview html={previewDoc} title="Live preview of your page" />
            </Panel>
          ) : null}

          {justWon || won ? (
            <Panel className="border-[#1c5c38] bg-[#082417] p-4 animate-rise">
              <div className="flex flex-wrap items-center gap-3">
                <CheckCircle size={26} weight="fill" className="text-mint" aria-hidden="true" />
                <div>
                  <p className="heading-6 text-mint">{t("passed", lang)}</p>
                  <p className="caption-2 text-[#9fe0bd]">
                    {justWon
                      ? won?.xp
                        ? `+${won.xp} XP awarded once.`
                        : "Already won before. Practice still counts, but no second XP."
                      : t("reflection_revisit", lang)}
                  </p>
                </div>
                <div className="ml-auto flex gap-2">
                  {next && (nextUnlocked || won) ? (
                    <Link href={`/quest/${next.id}`}>
                      <Button size="sm">
                        {t("next_quest", lang)} <ArrowRight size={14} aria-hidden="true" />
                      </Button>
                    </Link>
                  ) : (
                    <Link href="/quests">
                      <Button size="sm" variant="secondary">{t("back_to_map", lang)}</Button>
                    </Link>
                  )}
                </div>
              </div>
              <div className="mt-3 rounded-xl border border-[#1c5c38] bg-[#061a12] p-3">
                <label htmlFor="reflection" className="caption-3 block text-[#9fe0bd]">
                  {t("explain_logic", lang)}
                </label>
                {reflectionSaved ? (
                  <p className="caption-2 mt-1 text-[#9fe0bd]">{reflection}</p>
                ) : (
                  <p className="caption-5 mt-1 text-[#7fb99a]">{t("explain_logic_hint", lang)}</p>
                )}
                {reflectionSaved ? null : (
                  <textarea
                    id="reflection"
                    value={reflection}
                    onChange={(event) => setReflection(event.target.value)}
                    rows={2}
                    maxLength={600}
                    className="mt-2 w-full resize-none rounded-lg border border-[#1c5c38] bg-[#082417] px-2 py-2 text-sm text-ink outline-none focus:border-mint"
                  />
                )}
                <div className="mt-2 flex items-center gap-2">
                  {reflectionSaved ? null : (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={reflection.trim().length < 12}
                      onClick={() => {
                        saveReflection(quest.id, reflection.trim());
                        setReflectionSaved(true);
                      }}
                    >
                      {t("save_explanation", lang)}
                    </Button>
                  )}
                  {reflectionSaved ? (
                    <span className="caption-4 inline-flex items-center gap-1 text-mint">
                      <CheckCircle size={13} weight="fill" aria-hidden="true" /> {t("explanation_saved", lang)}
                    </span>
                  ) : null}
                </div>
              </div>
            </Panel>
          ) : null}

          {pass === false ? (
            <Panel className="border-[#6a2530] bg-[#2a0d12] p-3">
              <p className="title-4 text-[#ffb3b3]">{t("failed", lang)}</p>
              <p className="caption-2 mt-1 text-[#e09494]">{t("fail_hint", lang)}</p>
            </Panel>
          ) : null}
        </div>

        {/* RIGHT: output / tests / mentor */}
        <div className="flex min-w-0 flex-col gap-3">
          <Panel className="overflow-hidden p-0">
            <div className="flex border-b border-line-soft" role="tablist" aria-label="Quest output">
              {(
                [
                  { id: "output" as Tab, label: t("output", lang), icon: <Terminal size={13} aria-hidden="true" /> },
                  { id: "tests" as Tab, label: t("tests", lang), icon: <CheckCircle size={13} aria-hidden="true" /> },
                  { id: "mentor" as Tab, label: "Professor Zora", icon: <Sparkle size={13} aria-hidden="true" /> },
                ]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={
                    tab === item.id
                      ? "flex flex-1 items-center justify-center gap-1.5 border-b-2 border-electric px-2 py-2 text-sm font-semibold text-ink"
                      : "flex flex-1 items-center justify-center gap-1.5 px-2 py-2 text-sm text-muted hover:text-ink"
                  }
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </div>

            {tab === "output" ? (
              <div className="scrollbar-slim h-[260px] overflow-y-auto bg-[#0a1120] p-3 font-mono text-xs">
                {error ? <p className="mb-2 whitespace-pre-wrap text-[#ff9a9a]">{error}</p> : null}
                {output.length === 0 && !error ? (
                  <p className="text-[#61708c]">{t("no_output", lang)}</p>
                ) : (
                  output.map((line, index) => (
                    <p key={index} className="whitespace-pre-wrap text-[#c8d6ec]">
                      <span className="mr-2 text-[#3f5375]">{String(index + 1).padStart(2, "0")}</span>
                      {line}
                    </p>
                  ))
                )}
              </div>
            ) : null}

            {tab === "tests" ? (
              <div className="scrollbar-slim h-[260px] space-y-2 overflow-y-auto p-3">
                {results.length === 0 ? (
                  <p className="caption-2 text-dim">Press {t("check", lang)} to run every case. Hidden cases show the result only.</p>
                ) : (
                  results.map((result) => (
                    <div
                      key={result.index}
                      className={
                        result.pass
                          ? "rounded-lg border border-[#1c5c38] bg-[#082417] p-2"
                          : "rounded-lg border border-[#6a2530] bg-[#2a0d12] p-2"
                      }
                    >
                      <div className="flex items-center gap-1.5">
                        {result.pass ? (
                          <CheckCircle size={13} weight="fill" className="text-mint" aria-hidden="true" />
                        ) : (
                          <XCircle size={13} weight="fill" className="text-[#ff9a9a]" aria-hidden="true" />
                        )}
                        <span className="caption-3 text-ink">
                          {result.hidden ? t("hidden_case", lang) : `${t("case_label", lang)} ${result.index + 1}`}
                        </span>
                        <span className="caption-5 ml-auto text-dim">
                          {result.pass ? t("pass_word", lang) : t("fail_word", lang)}
                        </span>
                      </div>
                      {result.hidden ? (
                        <p className="caption-5 mt-1 text-dim">Values are hidden so the answer cannot be read from the tests.</p>
                      ) : (
                        <dl className="mt-1 space-y-0.5 font-mono text-[11px]">
                          <div className="flex gap-1">
                            <dt className="text-dim">{t("expected", lang)}:</dt>
                            <dd className="break-all text-[#9fe0bd]">{result.expected}</dd>
                          </div>
                          <div className="flex gap-1">
                            <dt className="text-dim">{t("actual", lang)}:</dt>
                            <dd className="break-all text-[#ffc0c0]">{result.actual}</dd>
                          </div>
                        </dl>
                      )}
                    </div>
                  ))
                )}
              </div>
            ) : null}

            {tab === "mentor" ? (
              <div className="h-[320px]">
                <MentorPanel quest={quest} code={code} lastCheck={lastCheck} onUseHint={revealHint} compact />
              </div>
            ) : null}
          </Panel>

          <Panel className="p-3">
            <p className="caption-4 mb-2 text-dim uppercase">{t("quest_log", lang)}</p>
            <div className="flex flex-wrap gap-1">
              {QUESTS.filter((q) => q.path === quest.path && q.world === quest.world).map((item) => {
                const won = Boolean(progress.wins[item.id]);
                const unlocked = questUnlocked(progress, item.id);
                const className =
                  item.id === quest.id
                    ? "grid h-7 w-7 place-items-center rounded-md border border-electric bg-[#072839] text-[10px] font-semibold text-cyan"
                    : won
                      ? "grid h-7 w-7 place-items-center rounded-md border border-[#1c5c38] bg-[#082417] text-[10px] font-semibold text-mint"
                      : unlocked
                        ? "grid h-7 w-7 place-items-center rounded-md border border-line bg-panel text-[10px] font-semibold text-muted"
                        : "grid h-7 w-7 place-items-center rounded-md border border-line-soft bg-abyss text-[10px] text-dim";
                const label = `${item.code} ${localize(item.title, lang)}`;
                const inner = !unlocked && !won ? <LockSimple size={11} aria-hidden="true" /> : item.boss ? <ShieldStar size={12} aria-hidden="true" /> : item.index;
                if (!unlocked) {
                  return (
                    <span key={item.id} className={className} title={`${label} · locked`} aria-label={`${label}, locked`}>
                      {inner}
                    </span>
                  );
                }
                return (
                  <Link
                    key={item.id}
                    href={`/quest/${item.id}`}
                    aria-current={item.id === quest.id ? "page" : undefined}
                    className={className}
                    title={label}
                  >
                    {inner}
                  </Link>
                );
              })}
            </div>
            <p className="caption-5 mt-2 text-dim">
              {Object.keys(progress.wins).length} {t("quests_won_line", lang)} · {progress.streakCount} {t("streak_line", lang)}
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
