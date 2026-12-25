"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle, LockSimple, ShieldStar } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { questUnlocked, useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Panel, SectionTitle } from "@/frontend/components/ui";
import { localize, t } from "@/packages/shared/i18n";
import { QUESTS } from "@/packages/curriculum/quests/index";
import { WORLDS } from "@/packages/shared/worlds";
import type { Path } from "@/packages/shared/types";

export default function QuestsPage() {
  const { progress, lang, ready } = useProgress();
  if (!ready) return <AppShell><div className="min-h-[90vh]" aria-busy="true" /></AppShell>;

  return (
    <AppShell>
      <SectionTitle
        eyebrow="Quest log"
        title="All worlds and quests"
        description="Quests open in order inside a world. You can switch paths at any time and keep both progress bars."
        right={<Badge tone="mint">{Object.keys(progress.wins).length} of {QUESTS.length} quests won</Badge>}
      />

      <div className="space-y-8">
        {(["dsa", "fullstack"] as Path[]).map((path) => (
          <section key={path} aria-label={path === "dsa" ? "DSA path" : "Full stack path"}>
            <div className="mb-3 flex items-center gap-3">
              <h2 className="heading-5">{path === "dsa" ? "DSA hunter" : "Full stack architect"}</h2>
              <span className="h-px flex-1 bg-line-soft" aria-hidden="true" />
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {WORLDS.filter((w) => w.path === path).map((world) => {
                const quests = QUESTS.filter((q) => q.path === path && q.world === world.id).sort((a, b) => a.index - b.index);
                const done = quests.filter((q) => progress.wins[q.id]).length;
                return (
                  <Panel key={`${path}-${world.id}`} className="flex flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="caption-5 text-dim">World {String(world.id).padStart(2, "0")}</p>
                        <h3 className="title-2">{world.name}</h3>
                      </div>
                      {quests.length > 0 ? <Badge tone={done === quests.length ? "mint" : "neutral"}>{done}/{quests.length}</Badge> : <Badge tone="neutral">{t("in_build", lang)}</Badge>}
                    </div>
                    <p className="body-6 mt-1 text-muted">{localize(world.tagline, lang)}</p>
                    {quests.length === 0 ? (
                      <p className="caption-2 mt-3 rounded-lg border border-line-soft bg-abyss p-2 text-dim">
                        Lessons for this world are not written yet. Nothing fake is shown in its place.
                      </p>
                    ) : (
                      <ul className="mt-3 space-y-1">
                        {quests.map((quest) => {
                          const won = Boolean(progress.wins[quest.id]);
                          const unlocked = questUnlocked(progress, quest.id);
                          const content = (
                            <span className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5">
                              <span className="flex min-w-0 items-center gap-2">
                                {won ? (
                                  <CheckCircle size={14} weight="fill" className="shrink-0 text-mint" aria-hidden="true" />
                                ) : unlocked ? (
                                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-cyan" aria-hidden="true" />
                                ) : (
                                  <LockSimple size={13} className="shrink-0 text-dim" aria-hidden="true" />
                                )}
                                <span className={won ? "truncate text-sm text-muted" : unlocked ? "truncate text-sm text-ink" : "truncate text-sm text-dim"}>
                                  {quest.code} · {localize(quest.title, lang)}
                                </span>
                              </span>
                              <span className="flex shrink-0 items-center gap-1">
                                {quest.boss ? <ShieldStar size={12} className="text-gold" aria-hidden="true" /> : null}
                                <span className="caption-5 text-dim">{quest.xp} XP</span>
                              </span>
                            </span>
                          );
                          return (
                            <li key={quest.id}>
                              {unlocked ? (
                                <Link href={`/quest/${quest.id}`} className="block rounded-lg transition-colors duration-300 hover:bg-panel-2">
                                  {content}
                                </Link>
                              ) : (
                                <span aria-disabled="true">{content}</span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {quests.length > 0 && done < quests.length ? (
                      <p className="caption-2 mt-3 flex items-center gap-1 text-dim">
                        Next: {quests.find((q) => !progress.wins[q.id] && questUnlocked(progress, q.id))?.code ?? "locked"}
                        <ArrowRight size={11} aria-hidden="true" />
                      </p>
                    ) : null}
                  </Panel>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </AppShell>
  );
}
