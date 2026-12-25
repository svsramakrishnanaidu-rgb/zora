"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Clock, Ghost, Heart, Lightning, Skull, Trophy } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Button, Panel, SectionTitle } from "@/frontend/components/ui";
import { Fx, useFx } from "@/frontend/components/rpg/Fx";
import { quizBank } from "@/backend/rpg/index";

type Mode = "survival" | "time" | "predict";

function pickSeed<T>(rows: T[]): T[] {
  const copy = [...rows];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

export default function ArenaPage() {
  const { progress, ready, patchRpg } = useProgress();
  const { fx, play, clear } = useFx();
  const bank = useMemo(() => quizBank(progress, 40), [progress]);
  const [mode, setMode] = useState<Mode>("survival");
  const [queue, setQueue] = useState(() => pickSeed(bank).slice(0, 60));
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [alive, setAlive] = useState(false);
  const [seconds, setSeconds] = useState(60);
  const [chosen, setChosen] = useState<string | null>(null);
  const [best, setBest] = useState(progress.rpg.arena.survivalBest);

  const question = queue[index % Math.max(1, queue.length)];
  const options = useMemo(() => (question ? pickSeed(question.options) : []), [question]);

  const start = useCallback(() => {
    setQueue(pickSeed(bank).slice(0, 60));
    setIndex(0);
    setScore(0);
    setLives(3);
    setChosen(null);
    setSeconds(60);
    setAlive(true);
  }, [bank]);

  useEffect(() => {
    if (!alive || mode !== "time") return;
    const timer = window.setInterval(() => {
      setSeconds((value) => {
        if (value <= 1) {
          setAlive(false);
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [alive, mode]);

  const answer = (option: string) => {
    if (!alive || !question || chosen) return;
    setChosen(option);
    const correct = option === question.answer;
    window.setTimeout(() => {
      setChosen(null);
      if (correct) {
        setScore((value) => value + 1);
        setIndex((value) => value + 1);
      } else if (mode === "survival") {
        setLives((value) => {
          const next = value - 1;
          if (next <= 0) {
            setAlive(false);
            if (score > progress.rpg.arena.survivalBest) {
              patchRpg({ arena: { ...progress.rpg.arena, survivalBest: score } });
              play("skill", `New ghost score: ${score} correct.`);
            }
          }
          return next;
        });
        setIndex((value) => value + 1);
      } else {
        setIndex((value) => value + 1);
      }
    }, 260);
  };

  useEffect(() => {
    if (alive || score === 0) return;
    if (mode === "time") {
      if (score > progress.rpg.arena.timeAttackBest) {
        patchRpg({ arena: { ...progress.rpg.arena, timeAttackBest: score } });
      }
      setBest((value) => Math.max(value, progress.rpg.arena.survivalBest));
    }
  }, [alive, score, mode, patchRpg, progress.rpg.arena]);

  const rival = progress.rpg.arena.survivalBest;
  const survivalBest = progress.rpg.arena.survivalBest;
  const timeBest = progress.rpg.arena.timeAttackBest;

  if (!ready) return <AppShell wide><div className="min-h-[90vh]" aria-busy="true" /></AppShell>;

  return (
    <AppShell wide>
      {fx ? <Fx kind={fx.kind} detail={fx.detail} onDone={clear} /> : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="caption-4 tracking-[0.14em] text-violet uppercase">Arena</p>
          <h1 className="heading-4 mt-1">Ghost battles and time attacks</h1>
          <p className="body-6 mt-1 max-w-[620px] text-muted">
            Every question comes from a real quest test you have unlocked. The ghost is your own best score. Nothing here gives XP or mastery.
          </p>
        </div>
        <div className="flex gap-1 rounded-lg border border-line bg-panel p-1">
          {([
            { id: "survival", label: "Survival" },
            { id: "time", label: "Time attack" },
            { id: "predict", label: "Output prediction" },
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => { setMode(item.id); setAlive(false); setScore(0); }}
              aria-pressed={mode === item.id}
              className={`rounded-md px-2.5 py-1.5 text-sm ${mode === item.id ? "bg-panel-2 text-ink" : "text-muted"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1.5fr_1fr]">
        <Panel className="flex min-h-[360px] flex-col p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone="violet">
              {mode === "survival" ? <Heart size={12} aria-hidden="true" /> : mode === "time" ? <Clock size={12} aria-hidden="true" /> : <Lightning size={12} aria-hidden="true" />}
              {mode === "survival" ? `${lives} lives` : mode === "time" ? `${seconds}s` : "predict"}
            </Badge>
            <div className="flex items-center gap-2">
              <Badge tone="neutral">score {score}</Badge>
              <Badge tone="gold">ghost {mode === "time" ? timeBest : survivalBest}</Badge>
            </div>
          </div>

          {!alive ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <Skull size={34} className="text-dim" aria-hidden="true" />
              <p className="title-3 mt-2">{score > 0 ? `Run ended at ${score}` : "Ready?"}</p>
              <p className="caption-2 mt-1 max-w-sm text-muted">
                {bank.length === 0
                  ? "No published tests are available yet. Win a quest with visible tests first."
                  : mode === "survival"
                    ? "One wrong answer costs a life. Three lives per run."
                    : mode === "time"
                      ? "Answer as many as you can in 60 seconds."
                      : "Choose the exact value the real test expects."}
              </p>
              <Button className="mt-3" onClick={start} disabled={bank.length === 0}>Start run</Button>
            </div>
          ) : question ? (
            <div className="mt-3 flex flex-1 flex-col">
              <p className="caption-4 text-dim">{question.quest} · question {index + 1}</p>
              <p className="heading-6 mt-2 font-mono">{question.prompt}</p>
              <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
                {options.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => answer(option)}
                    className={`rounded-lg border px-2 py-2 text-left font-mono text-sm ${
                      chosen === option
                        ? option === question.answer
                          ? "border-mint text-mint"
                          : "border-crimson text-crimson"
                        : "border-line-soft text-muted hover:border-line"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
              {mode === "time" ? <p className="caption-5 mt-auto pt-2 text-dim">Server time is not used here. This is a practice timer on this device.</p> : null}
            </div>
          ) : (
            <p className="mt-3 text-muted">No questions left. Start a new run.</p>
          )}
        </Panel>

        <div className="space-y-3">
          <Panel className="p-4">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Personal rival</p>
            <div className="mt-2 flex items-center gap-2">
              <Ghost size={26} className="text-violet" aria-hidden="true" />
              <div>
                <p className="title-4">Ghost of {survivalBest}</p>
                <p className="caption-5 text-dim">Your own best survival run. It does not cheat or speed up.</p>
              </div>
            </div>
            <div className="mt-2">
              <p className="caption-5 text-dim">Current run vs ghost</p>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#0a1222]">
                <div className="h-full rounded-full bg-violet" style={{ width: `${Math.min(100, rival > 0 ? (score / rival) * 100 : 0)}%` }} />
              </div>
              <p className="caption-5 mt-1 text-dim">{score >= rival && rival > 0 ? "You passed your ghost." : `${Math.max(0, rival - score)} more correct answer(s) to pass it.`}</p>
            </div>
          </Panel>

          <Panel className="p-4">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Boss and story</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Link href="/boss"><Button size="sm" variant="secondary">Boss battles <ArrowRight size={11} aria-hidden="true" /></Button></Link>
              <Link href="/story"><Button size="sm" variant="ghost">Story</Button></Link>
            </div>
            <p className="caption-5 mt-2 text-dim">
              Boss battles use six real stages: knowledge, debug, implement, optimize, explain, variation.
            </p>
          </Panel>

          <Panel className="p-4">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Secret dungeon</p>
            <ul className="mt-1 space-y-1 text-sm text-muted">
              <li className={survivalBest >= 10 ? "text-mint" : ""}>Reach 10 in survival · {survivalBest}/10</li>
              <li className={timeBest >= 8 ? "text-mint" : ""}>Reach 8 in time attack · {timeBest}/8</li>
              <li className={Object.keys(progress.wins).length >= 5 ? "text-mint" : ""}>Win 5 quests · {Object.keys(progress.wins).length}/5</li>
            </ul>
            <p className="caption-5 mt-2 text-dim">Conditions are shown. Nothing is hidden behind a fake mystery.</p>
          </Panel>
        </div>
      </div>

      <SectionTitle eyebrow="Records" title="Scores stay on this device" description="Arena results are practice records. They do not enter the server reward ledger." />
      <div className="grid gap-2 sm:grid-cols-3">
        {[
          { label: "Survival best", value: survivalBest, icon: Heart },
          { label: "Time attack best", value: timeBest, icon: Clock },
          { label: "Published questions", value: bank.length, icon: Trophy },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Panel key={item.label} className="flex items-center gap-2 p-3">
              <Icon size={16} className="text-cyan" aria-hidden="true" />
              <span>
                <span className="title-3 block">{item.value}</span>
                <span className="caption-5 block text-dim">{item.label}</span>
              </span>
            </Panel>
          );
        })}
      </div>
    </AppShell>
  );
}
