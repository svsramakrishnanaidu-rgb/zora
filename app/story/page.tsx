"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, BookOpen, CheckCircle, FastForward, LockSimple, ShieldStar } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Button, Panel, SectionTitle } from "@/frontend/components/ui";
import { CHAPTERS, chapterFor } from "@/backend/rpg/index";
import { QUESTS } from "@/packages/curriculum/quests/index";
import { StoryScene } from "@/frontend/components/rpg/StoryScene";

export default function StoryPage() {
  const { progress, ready, patchRpg } = useProgress();
  const [open, setOpen] = useState<number | null>(null);
  const seen = progress.rpg.story.seen;
  const skipped = progress.rpg.story.skipped;

  const rows = useMemo(
    () => CHAPTERS.map((chapter) => ({ chapter, state: chapterFor(progress, chapter.id), quest: QUESTS.find((quest) => quest.code === chapter.trial) })),
    [progress],
  );
  const read = (id: number) => {
    if (!seen.includes(id)) patchRpg({ story: { seen: [...seen, id], skipped } });
    setOpen(id);
  };

  if (!ready) return <AppShell wide><div className="min-h-[90vh]" aria-busy="true" /></AppShell>;

  return (
    <AppShell wide>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="caption-4 tracking-[0.14em] text-gold uppercase">Story campaign</p>
          <h1 className="heading-4 mt-1">The Restoration of the Signal</h1>
          <p className="body-6 mt-1 max-w-[660px] text-muted">
            Twelve original chapters. Each chapter opens when its trial quest is won. Read the scene, meet the boss, then face six stages.
          </p>
        </div>
        <label className="flex items-center gap-2 rounded-lg border border-line bg-panel px-3 py-2 text-sm text-muted">
          <input
            type="checkbox"
            checked={skipped}
            onChange={(event) => patchRpg({ story: { seen, skipped: event.target.checked } })}
          />
          Skip unlocked scenes
        </label>
      </div>

      <Panel className="relative mt-4 overflow-hidden">
        <div className="h-52 w-full opacity-70 sm:h-72">
          <StoryScene variant={1} label="Syntax Valley at the first awakening" />
        </div>
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#0b1222_15%,rgba(11,18,34,0.65)_60%,rgba(11,18,34,0.15))]" />
        <div className="absolute inset-0 flex flex-col justify-end p-4 sm:p-6">
          <Badge tone="gold">Chapter {CHAPTERS.find((item) => !seen.includes(item.id))?.id ?? 12} next</Badge>
          <h2 className="heading-5 mt-2">Every gate is a question you can answer</h2>
          <p className="caption-2 mt-1 max-w-[520px] text-muted">No purchase opens a chapter. A won trial does.</p>
        </div>
      </Panel>

      <div className="mt-4 space-y-3">
        {rows.map(({ chapter, state, quest }) => {
          const unlocked = state.unlocked || skipped;
          return (
            <Panel key={chapter.id} className={`p-3 ${unlocked ? "" : "opacity-70"}`}>
              <div className="flex flex-col gap-3 sm:flex-row">
                <div className={`relative h-28 w-full shrink-0 overflow-hidden rounded-lg sm:h-24 sm:w-40 ${unlocked ? "opacity-90" : "opacity-40 grayscale"}`}>
                  <StoryScene variant={chapter.art} accent={chapter.accent} label={`${chapter.place} scene`} />
                  <span className="absolute left-2 top-2 rounded bg-void/80 px-1.5 py-0.5 text-[10px] text-cyan">{chapter.id}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="title-3">{chapter.title}</h3>
                    <Badge tone="neutral">{chapter.place}</Badge>
                    {state.cleared ? <Badge tone="mint"><CheckCircle size={11} aria-hidden="true" /> read</Badge> : null}
                    {unlocked ? null : <Badge tone="neutral"><LockSimple size={11} aria-hidden="true" /> locked</Badge>}
                  </div>
                  <p className="caption-3 mt-1 line-clamp-2 text-muted">{chapter.lore}</p>
                  <p className="caption-5 mt-1 text-dim">Boss: {chapter.boss} · Trial: {chapter.trial}{quest ? ` · ${quest.title.en}` : ""}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Button size="sm" variant="secondary" disabled={!unlocked} onClick={() => read(chapter.id)}>
                      <BookOpen size={13} aria-hidden="true" /> {state.cleared ? "Read again" : "Read scene"}
                    </Button>
                    {unlocked ? (
                      <Link href={`/boss?chapter=${chapter.id}`}>
                        <Button size="sm">
                          <ShieldStar size={13} aria-hidden="true" /> Boss battle
                        </Button>
                      </Link>
                    ) : null}
                    {quest ? (
                      <Link href={`/quest/${quest.id}`}>
                        <Button size="sm" variant="ghost">
                          <FastForward size={13} aria-hidden="true" /> Trial quest
                        </Button>
                      </Link>
                    ) : null}
                  </div>
                </div>
              </div>
              {open === chapter.id ? (
                <div className="mt-3 rounded-lg border border-line-soft bg-abyss p-3">
                  <p className="body-6 whitespace-pre-wrap text-muted">{chapter.lore}</p>
                  <p className="caption-2 mt-2 text-gold">{chapter.boss} waits at the gate. It does not accept guesses.</p>
                  <button type="button" onClick={() => setOpen(null)} className="caption-5 mt-2 text-cyan hover:underline">Close scene</button>
                </div>
              ) : null}
            </Panel>
          );
        })}
      </div>

      <SectionTitle eyebrow="Rules" title="Story is optional" description="Scenes never gate your learning. Skip them, and the trial stays open." />
      <p className="caption-2 text-muted">
        Reading a scene unlocks cosmetics only. It never adds XP and never raises an attribute. <Link href="/rpg" className="text-cyan hover:underline">Back to character</Link>
      </p>
    </AppShell>
  );
}
