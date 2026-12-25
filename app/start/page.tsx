"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle, Compass, Sparkle, Sword } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { Breadcrumbs } from "@/frontend/components/Breadcrumbs";
import { Badge, Button, Panel } from "@/frontend/components/ui";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { toast } from "@/frontend/components/Toaster";
import type { CodeLang, Onboarding } from "@/packages/shared/types";
import type { LearningMode } from "@/packages/curriculum/index";

const LANGUAGES: { id: CodeLang; label: string; ready: boolean }[] = [
  { id: "javascript", label: "JavaScript", ready: true },
  { id: "typescript", label: "TypeScript", ready: true },
  { id: "python", label: "Python", ready: true },
  { id: "sql", label: "SQL", ready: true },
  { id: "java", label: "Java", ready: false },
  { id: "cpp", label: "C++", ready: false },
];

const CLASSES: { id: Onboarding["developerClass"]; label: string; detail: string }[] = [
  { id: "explorer", label: "Explorer", detail: "New to code. Start at level 0 and take the slow path." },
  { id: "builder", label: "Builder", detail: "You have built small things. Skip some basics after the check." },
  { id: "architect", label: "Architect", detail: "You ship software. Focus on gaps, systems and mastery." },
];

const QUESTIONS = [
  {
    q: "What does `return` do inside a function?",
    options: ["Prints a value", "Sends a value back to the caller", "Ends the program", "Nothing"],
    answer: 1,
  },
  {
    q: "Which structure gives average O(1) lookup by key?",
    options: ["Array", "Linked list", "Hash map", "Stack"],
    answer: 2,
  },
  {
    q: "Binary search needs what?",
    options: ["A hash function", "Sorted input", "Recursion", "A heap"],
    answer: 1,
  },
  {
    q: "Which status code means the caller is not signed in?",
    options: ["400", "401", "403", "500"],
    answer: 1,
  },
  {
    q: "What does a left join keep?",
    options: ["Only matches", "Every left row", "Every right row", "No rows"],
    answer: 1,
  },
];

export default function StartPage() {
  const router = useRouter();
  const { progress, completeOnboarding, ready, lang } = useProgress();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(progress.name === "Hunter" ? "" : progress.name);
  const [language, setLanguage] = useState<CodeLang>(progress.onboarding.language);
  const [goal, setGoal] = useState<Onboarding["goal"]>(progress.onboarding.goal);
  const [mode, setMode] = useState<LearningMode>(progress.onboarding.mode);
  const [developerClass, setDeveloperClass] = useState<Onboarding["developerClass"]>(progress.onboarding.developerClass);
  const [answers, setAnswers] = useState<number[]>(Array(QUESTIONS.length).fill(-1));

  const score = useMemo(() => answers.filter((value, index) => value === QUESTIONS[index].answer).length, [answers]);
  const answered = answers.every((value) => value >= 0);
  const suggested = score >= 4 ? "builder" : score >= 2 ? "explorer" : "explorer";

  const finish = () => {
    completeOnboarding({
      name: name.trim() || "Hunter",
      goal,
      mode,
      language,
      developerClass,
      score,
      total: QUESTIONS.length,
    });
    toast("Your roadmap is ready.", "ok");
    router.push("/roadmap");
  };

  if (!ready) return null;

  const steps = ["You", "Language", "Goal", "Class", "Check"];

  return (
    <AppShell>
      <Breadcrumbs items={[{ label: "Onboarding" }]} />
      <div className="mx-auto max-w-2xl">
        <h1 className="heading-4">Set up your path</h1>
        <p className="body-6 mt-1 text-muted">
          Five short steps. Your answers pick the mode, the starting level and the language used in examples.
        </p>

        <ol className="mt-4 flex flex-wrap gap-2" aria-label="Steps">
          {steps.map((label, index) => (
            <li key={label}>
              <button
                type="button"
                onClick={() => setStep(index)}
                aria-current={step === index ? "step" : undefined}
                className={`rounded-full border px-3 py-1 text-xs font-medium ${
                  step === index ? "border-electric bg-panel-2 text-cyan" : "border-line-soft text-dim hover:text-ink"
                }`}
              >
                {index + 1}. {label}
              </button>
            </li>
          ))}
        </ol>

        <Panel className="mt-4 p-5">
          {step === 0 ? (
            <div>
              <h2 className="title-1">What should the world call you?</h2>
              <p className="caption-2 mt-1 text-muted">Shown on your dashboard. Stored in this browser only.</p>
              <label htmlFor="start-name" className="caption-4 mt-4 block text-dim">
                Display name
              </label>
              <input
                id="start-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={24}
                placeholder="Hunter"
                className="mt-1 w-full rounded-lg border border-line bg-abyss px-3 py-2 text-base text-ink outline-none focus:border-cyan"
              />
            </div>
          ) : null}

          {step === 1 ? (
            <div>
              <h2 className="title-1">Which language do you want to read first?</h2>
              <p className="caption-2 mt-1 text-muted">
                Lessons and examples use it. Java and C++ need a code service, so they are marked as not ready.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {LANGUAGES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLanguage(item.id)}
                    aria-pressed={language === item.id}
                    disabled={!item.ready}
                    className={`rounded-lg border px-3 py-2 text-left text-sm ${
                      language === item.id
                        ? "border-electric bg-panel-2 text-cyan"
                        : item.ready
                          ? "border-line bg-abyss text-muted hover:text-ink"
                          : "cursor-not-allowed border-line-soft bg-abyss text-dim opacity-60"
                    }`}
                  >
                    {item.label}
                    {item.ready ? null : <span className="caption-5 block">Needs a code service</span>}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div>
              <h2 className="title-1">What is your goal?</h2>
              <p className="caption-2 mt-1 text-muted">This sets the default mode. You can change it later.</p>
              <div className="mt-3 space-y-2">
                {[
                  { id: "dsa" as const, label: "DSA", detail: "Levels 0-49: structures, algorithms, graphs and contests.", icon: Sword },
                  { id: "fullstack" as const, label: "Full stack", detail: "Levels 0-9 and 50-79: frontend, backend, databases and deploy.", icon: Compass },
                  { id: "both" as const, label: "Ultimate developer", detail: "Every band, 0-125. DSA and full stack in one roadmap.", icon: Sparkle },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setGoal(item.id);
                        setMode(item.id === "both" ? "ultimate" : item.id);
                      }}
                      aria-pressed={goal === item.id}
                      className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left ${
                        goal === item.id ? "border-electric bg-panel-2" : "border-line-soft bg-abyss hover:border-line"
                      }`}
                    >
                      <Icon size={18} className={goal === item.id ? "mt-0.5 text-cyan" : "mt-0.5 text-dim"} aria-hidden="true" />
                      <span>
                        <span className="title-4 block">{item.label}</span>
                        <span className="caption-2 mt-0.5 block text-muted">{item.detail}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div>
              <h2 className="title-1">Which class fits you today?</h2>
              <div className="mt-3 space-y-2">
                {CLASSES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDeveloperClass(item.id)}
                    aria-pressed={developerClass === item.id}
                    className={`w-full rounded-xl border p-3 text-left ${
                      developerClass === item.id ? "border-electric bg-panel-2" : "border-line-soft bg-abyss hover:border-line"
                    }`}
                  >
                    <span className="title-4 block">{item.label}</span>
                    <span className="caption-2 mt-0.5 block text-muted">{item.detail}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {step === 4 ? (
            <div>
              <h2 className="title-1">Five quick questions</h2>
              <p className="caption-2 mt-1 text-muted">
                This is a placement check, not a test. Wrong answers show the roadmap where to start.
              </p>
              <ol className="mt-3 space-y-3">
                {QUESTIONS.map((item, qIndex) => (
                  <li key={item.q} className="rounded-xl border border-line-soft bg-abyss p-3">
                    <p className="title-4">
                      {qIndex + 1}. {item.q}
                    </p>
                    <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                      {item.options.map((option, oIndex) => (
                        <button
                          key={option}
                          type="button"
                          onClick={() =>
                            setAnswers((current) => current.map((value, index) => (index === qIndex ? oIndex : value)))
                          }
                          aria-pressed={answers[qIndex] === oIndex}
                          className={`rounded-lg border px-2 py-1.5 text-left text-sm ${
                            answers[qIndex] === oIndex
                              ? "border-electric bg-panel-2 text-cyan"
                              : "border-line-soft text-muted hover:text-ink"
                          }`}
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  </li>
                ))}
              </ol>
              {answered ? (
                <p className="body-6 mt-3 text-muted">
                  Score {score}/{QUESTIONS.length}. Suggested class: <span className="text-ink">{suggested}</span>.{" "}
                  {developerClass !== suggested ? "Your choice above wins; you can change it anytime." : ""}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="mt-5 flex items-center justify-between gap-2 border-t border-line-soft pt-4">
            <Button variant="secondary" size="sm" onClick={() => setStep((value) => Math.max(0, value - 1))} disabled={step === 0}>
              Back
            </Button>
            {step < 4 ? (
              <Button size="sm" onClick={() => setStep((value) => Math.min(4, value + 1))}>
                Next <ArrowRight size={14} aria-hidden="true" />
              </Button>
            ) : (
              <Button size="sm" onClick={finish} disabled={!answered}>
                <CheckCircle size={15} aria-hidden="true" /> Build my roadmap
              </Button>
            )}
          </div>
        </Panel>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Link href="/dashboard" className="caption-3 text-dim underline underline-offset-4 hover:text-muted">
            Skip for now
          </Link>
          {progress.onboarding.done ? (
            <Badge tone="mint">Onboarding finished {new Date(progress.onboarding.startedAt || Date.now()).toLocaleDateString()}</Badge>
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}
