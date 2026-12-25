"use client";

import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { toast } from "@/frontend/components/Toaster";
import { Badge, Button, Meter, Panel } from "@/frontend/components/ui";
import { REQUIRED_CORE_TOTAL, REQUIRED_LAB_TOTAL, finalDungeonUnlocked, levelInfo, nextStep } from "@/packages/curriculum/v2/engine";

const REQUIREMENTS = [
  "Frontend: a working application with a responsive interface",
  "Backend: a server that runs on your own machine",
  "Authentication: accounts with sign in and sign up",
  "Database integration: persistent storage that survives a restart",
  "API integration: validated requests with clear error messages",
  "Responsive design: usable on desktop and mobile widths",
  "Error handling: recovery without losing work",
  "Data persistence: cross-user separation and reload recovery",
  "Testing: automated tests that run and pass",
  "Deployment readiness: a runnable preview with short setup steps",
];

export default function FinalDungeonPage() {
  const { progress, v2RecordDungeonAttempt } = useProgress();
  const v2 = progress.v2;
  const info = levelInfo(v2);
  const unlocked = finalDungeonUnlocked(v2);
  const next = nextStep(v2);
  const [evidence, setEvidence] = useState("");

  const submit = () => {
    if (evidence.trim().length < 20) {
      toast("Write a short note with your project link, test command and what you built.", "warn");
      return;
    }
    v2RecordDungeonAttempt({
      evidence: evidence.trim(),
      passed: false,
      failed: ["Independent project evaluation is pending."],
    });
    setEvidence("");
    toast("Project evidence saved as pending review.", "info");
  };

  return (
    <AppShell wide>
      <div className="space-y-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.14em] text-dim uppercase">Level 100 + 500 labs</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Final Dungeon</h1>
          <p className="mt-1 text-sm text-muted">Build one real application on your own. Ultimate Developer is awarded only after the project passes.</p>
        </div>

        <Panel className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-ink">Unlock requirements</h2>
            <Badge tone={unlocked ? "mint" : "neutral"}>{unlocked ? "Unlocked" : "Locked"}</Badge>
          </div>
          <p className="mt-2 text-sm text-muted">
            Level {info.level} / 100 · {info.core} / {REQUIRED_CORE_TOTAL} Learn tasks · {info.labs} / {REQUIRED_LAB_TOTAL} verified labs. Level 100 needs all{" "}
            {REQUIRED_CORE_TOTAL} Learn tasks. Labs cannot replace Learn tasks.
          </p>
          <div className="mt-3 max-w-xl space-y-2">
            <Meter value={info.core} max={REQUIRED_CORE_TOTAL} label={`${info.core} of ${REQUIRED_CORE_TOTAL} Learn tasks`} tone="gold" />
            <Meter value={info.labs} max={REQUIRED_LAB_TOTAL} label={`${info.labs} of ${REQUIRED_LAB_TOTAL} verified labs`} tone="electric" />
          </div>
          {!unlocked ? (
            <div className="mt-4">
              <p className="text-sm text-muted">
                {info.remainingForDungeon} requirement(s) left: {info.remainingLearn} Learn task(s), {info.remainingLabs} lab(s), Level {info.level}/100. Next action:
              </p>
              <Link
                href={next.kind === "task" && next.track ? `/learn/${next.track}` : next.kind === "lab" ? `/practice/${next.n}` : "/learn"}
                className="mt-2 inline-block"
              >
                <Button>{next.label}</Button>
              </Link>
            </div>
          ) : null}
        </Panel>

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel className="p-4">
            <h2 className="text-sm font-semibold text-ink">Choose one brief</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
              <li>A collaborative task board</li>
              <li>A live booking app</li>
              <li>An original brief approved by your mentor</li>
            </ul>
            <p className="mt-2 text-sm text-muted">Split the project into resumable milestones of at most 60 minutes. No paid hosting is required.</p>
            <h3 className="mt-4 text-sm font-semibold text-ink">The project must show</h3>
            <ul className="mt-2 space-y-1.5 text-sm">
              {REQUIREMENTS.map((item) => (
                <li key={item} className="flex gap-2 text-muted">
                  <span aria-hidden="true" className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full border border-line" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel className="p-4">
            <h2 className="text-sm font-semibold text-ink">Evaluation</h2>
            <p className="mt-2 text-sm text-muted">
              Required evidence: working tests, cross-user separation, persistent data after a restart, proof of live updates between two clients, a short
              architecture explanation and a small change made by you.
            </p>
            <p className="mt-2 text-sm text-gold">Ultimate Developer status: {v2.finalDungeon.passedAt ? "Awarded" : info.remainingForDungeon === 0 ? "Ready for review" : "Not yet awarded"}</p>
            <p className="mt-2 text-xs text-dim">
              The platform does not auto-pass this project. Project evidence is stored as pending review until the independent checks run.
            </p>
            <label htmlFor="dungeon-evidence" className="mt-3 block text-sm text-muted">Project evidence</label>
            <textarea
              id="dungeon-evidence"
              value={evidence}
              onChange={(event) => setEvidence(event.target.value)}
              rows={5}
              placeholder="Project folder or link, start command, test command, what works, what you changed yourself."
              className="mt-1 w-full rounded-lg border border-line bg-abyss px-3 py-2 text-sm text-ink outline-none focus:border-cyan"
            />
            <Button className="mt-2" onClick={submit} disabled={!unlocked}>
              {unlocked ? "Submit evidence for review" : "Locked until Level 100 and 500 labs"}
            </Button>
            {v2.finalDungeon.attempts.length > 0 ? (
              <ul className="mt-3 space-y-1 text-xs text-dim">
                {v2.finalDungeon.attempts.slice(-5).reverse().map((attempt) => (
                  <li key={attempt.at}>
                    {new Date(attempt.at).toLocaleString()} — {attempt.passed ? "passed" : "pending review"}: {attempt.evidence.slice(0, 80)}…
                  </li>
                ))}
              </ul>
            ) : null}
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}
