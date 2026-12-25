"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { ArrowLeft, LockSimple } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { BookmarkButton } from "@/frontend/components/BookmarkButton";
import { Breadcrumbs } from "@/frontend/components/Breadcrumbs";
// The workspace carries the CodeMirror editor, so it loads as its own chunk.
const QuestWorkspace = dynamic(() => import("@/frontend/components/QuestWorkspace").then((mod) => mod.QuestWorkspace), {
  ssr: false,
  loading: () => (
    <div className="mt-4 h-[70vh] min-h-[420px] animate-pulse rounded-2xl border border-line bg-panel" aria-busy="true" aria-label="Loading the quest workspace" />
  ),
});
import { questUnlocked, useProgress } from "@/frontend/components/ProgressProvider";
import { QUESTS, questById } from "@/packages/curriculum/quests/index";
import { Badge, Button, Panel } from "@/frontend/components/ui";
import { localize } from "@/packages/shared/i18n";

export default function QuestPage() {
  const params = useParams<{ id: string }>();
  const { progress, ready, lang } = useProgress();
  const quest = questById(params?.id ?? "");

  if (!quest) {
    return (
      <AppShell>
        <Panel className="mx-auto max-w-lg p-6 text-center">
          <h1 className="heading-6">Quest not found</h1>
          <p className="body-6 mt-2 text-muted">This quest id does not exist in the current catalog.</p>
          <Link href="/quests" className="mt-4 inline-block">
            <Button variant="secondary">See all quests</Button>
          </Link>
        </Panel>
      </AppShell>
    );
  }

  if (!ready) {
    return (
      <AppShell>
        <div className="min-h-[90vh]" aria-busy="true" />
      </AppShell>
    );
  }

  const won = Boolean(progress.wins[quest.id]);
  const unlocked = won || questUnlocked(progress, quest.id);

  if (!unlocked) {
    const previous = QUESTS.find(
      (q) => q.path === quest.path && q.world === quest.world && q.index === quest.index - 1,
    );
    return (
      <AppShell>
        <Panel className="mx-auto max-w-xl p-6">
          <Badge tone="neutral">
            <LockSimple size={12} aria-hidden="true" /> Locked quest
          </Badge>
          <h1 className="heading-5 mt-3">{quest.code} · {localize(quest.title, lang)}</h1>
          <p className="body-3 mt-2 text-muted">
            Quests open in order inside a world. Win the quest before this one to unlock it.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {previous ? (
              <Link href={`/quest/${previous.id}`}>
                <Button size="md">
                  <ArrowLeft size={16} aria-hidden="true" /> {previous.code} · {localize(previous.title, lang)}
                </Button>
              </Link>
            ) : null}
            <Link href="/quests">
              <Button size="md" variant="secondary">Quest log</Button>
            </Link>
          </div>
        </Panel>
      </AppShell>
    );
  }

  return (
    <AppShell wide>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <Breadcrumbs
          items={[
            { label: "Quest log", href: "/quests" },
            { label: `World ${quest.world}`, href: "/quests" },
            { label: quest.code },
          ]}
        />
        <BookmarkButton questId={quest.id} label={quest.code} />
      </div>
      <QuestWorkspace quest={quest} />
    </AppShell>
  );
}
