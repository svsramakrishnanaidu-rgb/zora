"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { ArrowRight, CheckCircle, ShieldStar, Skull, X } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Button, Panel, Textarea } from "@/frontend/components/ui";
import { Creature } from "@/frontend/components/rpg/Art";
import { Fx, useFx } from "@/frontend/components/rpg/Fx";
import { buildBoss, chapterFor, CHAPTERS } from "@/backend/rpg/index";

const CREATURE = ["null", "scribe", "knot", "beast", "variant"] as const;

function BossInner() {
  const params = useSearchParams();
  const { progress, ready, patchRpg, saveReflection } = useProgress();
  const [chapterId, setChapterId] = useState(() => {
    const value = Number(params.get("chapter"));
    return Number.isInteger(value) && value >= 1 && value <= 12 ? value : 1;
  });
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [written, setWritten] = useState<Record<number, string>>({});
  const [claimMessage, setClaimMessage] = useState<string | null>(null);
  const { fx, play, clear } = useFx();

  const battle = useMemo(() => buildBoss(chapterId), [chapterId]);
  const state = chapterFor(progress, chapterId);
  const trialsDone = Boolean(battle.trialQuest && progress.wins[battle.trialQuest.id]);
  const cleared = progress.rpg.boss[`chapter-${chapterId}`] ?? 0;
  const quizResults = [1, 2, 6].map((index) => {
    const stage = battle.stages.find((item) => item.index === index);
    return { index, answered: answers[index] !== undefined, correct: Boolean(stage) && answers[index] === stage?.answer };
  });
  const writtenDone = [4, 5].map((index) => (written[index] ?? "").trim().length >= (battle.stages.find((item) => item.index === index)?.minChars ?? 40));

  const stagePassed = (index: number) => {
    const stage = battle.stages.find((item) => item.index === index);
    if (!stage) return false;
    if (index === 3) return trialsDone;
    if (index === 1 || index === 2 || index === 6) return answers[index] === stage.answer;
    return writtenDone[index === 4 ? 0 : 1];
  };
  const allPassed = battle.playable && battle.stages.length >= 6 && battle.stages.every((stage) => stagePassed(stage.index));

  const finish = async () => {
    if (!allPassed || !battle.playable) return;
    const previous = progress.rpg.boss[`chapter-${chapterId}`] ?? 0;
    patchRpg({ boss: { ...progress.rpg.boss, [`chapter-${chapterId}`]: 6 } });
    if (written[5]) saveReflection(battle.trialQuest?.id ?? `chapter-${chapterId}`, written[5]);
    play("boss-win", `${battle.hero} defeated. ${previous < 6 ? "Six stages cleared." : "Replay complete."}`);
    try {
      const response = await fetch("/api/rpg/claim", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "boss", chapter: chapterId }),
      });
      const data = (await response.json().catch(() => ({}))) as { message?: string; duplicate?: boolean };
      setClaimMessage(response.ok ? data.message ?? "Boss reward checked." : data.message ?? "The server did not record this boss yet. Sign in and claim the trial quest first.");
    } catch {
      setClaimMessage("Offline: the boss is cleared on this device only.");
    }
  };

  if (!ready) return <AppShell wide><div className="min-h-[90vh]" aria-busy="true" /></AppShell>;

  return (
    <AppShell wide>
      {fx ? <Fx kind={fx.kind} detail={fx.detail} onDone={clear} /> : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="caption-4 tracking-[0.14em] text-crimson uppercase">Boss battle</p>
          <h1 className="heading-4 mt-1">Chapter {chapterId} · {battle.chapter.title}</h1>
          <p className="caption-2 mt-1 text-muted">{battle.chapter.place} · Trial {battle.chapter.trial}</p>
        </div>
        <select
          value={chapterId}
          onChange={(event) => {
            setChapterId(Number(event.target.value));
            setAnswers({});
            setWritten({});
          }}
          className="rounded-lg border border-line bg-abyss px-2 py-1.5 text-sm text-ink"
          aria-label="Chapter"
        >
          {CHAPTERS.map((chapter) => (
            <option key={chapter.id} value={chapter.id}>{chapter.id}. {chapter.title}</option>
          ))}
        </select>
      </div>

      <Panel className="relative mt-3 overflow-hidden p-4">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,rgba(244,63,94,0.16),transparent_60%)]" aria-hidden="true" />
        <div className="relative flex flex-col items-start gap-3 sm:flex-row sm:items-center">
          <Creature kind={CREATURE[(chapterId - 1) % CREATURE.length]} size={92} />
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="heading-5">{battle.hero}</h2>
              <Badge tone={cleared >= 6 ? "mint" : "crimson"}>{cleared >= 6 ? "defeated" : `${cleared}/6 stages`}</Badge>
            </div>
            <p className="caption-2 mt-1 text-muted">{battle.taunt}</p>
            <p className="caption-5 mt-1 text-dim">
              {state.unlocked || progress.rpg.story.skipped ? "Gate open." : "The gate is sealed until the previous chapter trial is won. You can still practice the stages."}
            </p>
            {!battle.playable ? <p className="caption-2 mt-1 text-[#e8c98a]">{battle.reason}</p> : null}
          </div>
        </div>
      </Panel>

      <div className="mt-3 space-y-3">
        {battle.stages.map((stage) => {
          const passed = stagePassed(stage.index);
          return (
            <Panel key={stage.index} className={`p-3 ${passed ? "border-mint/30" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="caption-5 text-dim">Stage {stage.index} of 6</p>
                  <h3 className="title-4">{stage.name}</h3>
                </div>
                {passed ? <CheckCircle size={18} weight="fill" className="text-mint" aria-hidden="true" /> : <Skull size={16} className="text-dim" aria-hidden="true" />}
              </div>
              <p className="caption-2 mt-1 text-muted">{stage.task}</p>

              {stage.kind === "quiz" ? (
                <div className="mt-2">
                  {stage.prompt ? <p className="caption-3 mb-1 text-dim">{stage.prompt}</p> : null}
                  <div className="grid gap-1 sm:grid-cols-2">
                    {(stage.options ?? []).map((option) => {
                      const picked = answers[stage.index] === option.id;
                      const wrong = picked && option.id !== stage.answer;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => setAnswers((value) => ({ ...value, [stage.index]: option.id }))}
                          className={`rounded-lg border px-2 py-1.5 text-left text-sm ${picked ? (wrong ? "border-crimson text-crimson" : "border-mint text-mint") : "border-line-soft text-muted hover:border-line"}`}
                        >
                          <span className="mr-1.5 text-dim">{option.id}</span>
                          {option.text}
                        </button>
                      );
                    })}
                  </div>
                  {answers[stage.index] !== undefined && answers[stage.index] !== stage.answer ? (
                    <p className="caption-5 mt-1 flex items-center gap-1 text-crimson"><X size={11} aria-hidden="true" /> Not yet. Read the trial and try again. Unlimited retries.</p>
                  ) : null}
                </div>
              ) : null}

              {stage.kind === "quest" && battle.trialQuest ? (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Link href={`/quest/${battle.trialQuest.id}`}>
                    <Button size="sm" variant={trialsDone ? "secondary" : "primary"}>
                      {trialsDone ? "Trial won" : "Open trial"} <ArrowRight size={12} aria-hidden="true" />
                    </Button>
                  </Link>
                  {trialsDone ? <Badge tone="mint">check passed</Badge> : <Badge tone="neutral">win the quest to pass</Badge>}
                </div>
              ) : null}

              {stage.kind === "write" ? (
                <div className="mt-2">
                  <Textarea
                    rows={3}
                    value={written[stage.index] ?? ""}
                    onChange={(event) => setWritten((value) => ({ ...value, [stage.index]: event.target.value }))}
                    placeholder={stage.prompt ?? "Write your answer in your own words."}
                    aria-label={stage.name}
                  />
                  <p className="caption-5 mt-1 text-dim">
                    {(written[stage.index] ?? "").trim().length}/{stage.minChars ?? 40} characters. Stored on this device. A person or Professor Zora can review it; the app does not grade it.
                  </p>
                </div>
              ) : null}
            </Panel>
          );
        })}
      </div>

      <Panel className="mt-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="title-4">Defeat {battle.hero}</p>
            <p className="caption-5 text-dim">All six stages must pass. The server adds the boss XP once, and only after the trial reward is on record.</p>
          </div>
          <Button onClick={finish} disabled={!allPassed || !battle.playable}>
            <ShieldStar size={15} aria-hidden="true" /> Clear boss
          </Button>
        </div>
        {claimMessage ? <p className="caption-3 mt-2 rounded-lg border border-line-soft bg-abyss p-2 text-muted">{claimMessage}</p> : null}
      </Panel>
    </AppShell>
  );
}

export default function BossPage() {
  return (
    <Suspense fallback={<AppShell wide><div className="min-h-[90vh]" aria-busy="true" /></AppShell>}>
      <BossInner />
    </Suspense>
  );
}
