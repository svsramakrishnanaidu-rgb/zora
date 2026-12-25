"use client";

import Link from "next/link";
import { AppShell } from "@/frontend/components/AppShell";
import { Badge } from "@/frontend/components/ui";
import { ZeoChat } from "@/frontend/components/zeo/ZeoChat";
import { ChatResizeFrame } from "@/frontend/components/ChatResize";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { localize } from "@/packages/shared/i18n";
import { questById } from "@/packages/curriculum/quests/index";
import { nextQuest } from "@/packages/curriculum/quests/next";
import type { ZeoContext } from "@/frontend/lib/zeo/store";

export default function MentorPage() {
  const { progress, lang, ready } = useProgress();

  if (!ready) {
    return (
      <AppShell>
        <div className="min-h-[90vh]" aria-busy="true" />
      </AppShell>
    );
  }

  const activePath = progress.path === "fullstack" ? "fullstack" : "dsa";
  const next = nextQuest(progress, activePath);
  const quest = next ? questById(next.id) : undefined;

  // The mentor workspace answers general questions in full. Quest code and the
  // graded guard stay in the quest workspace, where the answer must stay a hint.
  const context: ZeoContext = { lang: lang === "te" ? "te" : lang === "hi" ? "hi" : "en" };

  return (
    <AppShell wide>
      <div className="mb-3 hidden flex-wrap items-end justify-between gap-3 xl:flex">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="heading-4">Professor Zora, your mentor</h1>
            <Badge tone="electric">Guides, never graded answers</Badge>
          </div>
          <p className="body-6 mt-1 max-w-[720px] text-muted">
            A full workspace for long explanations. Professor Zora keeps the header and the input fixed, renders complete answers, and
            shares one conversation with the floating chat and the quest panel.
          </p>
        </div>
        {quest ? (
          <div className="rounded-xl border border-line-soft bg-abyss px-3 py-2">
            <p className="caption-5 text-dim uppercase">Current mission</p>
            <p className="title-4 mt-0.5">
              {quest.code} · {localize(quest.title, lang)}
            </p>
            <Link href={`/quest/${quest.id}`} className="caption-3 text-cyan underline underline-offset-4">
              Open this quest
            </Link>
          </div>
        ) : (
          <p className="caption-2 text-dim">No active quest. Professor Zora answers general questions in full.</p>
        )}
      </div>

      <ChatResizeFrame storeKey="zeo-page" defaultHeight={680} minHeight={380} maxHeight={960} label="Resize Professor Zora chat height">
        <ZeoChat mode="page" context={context} />
      </ChatResizeFrame>
    </AppShell>
  );
}
