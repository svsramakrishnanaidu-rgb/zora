"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookmarkSimple } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { Breadcrumbs } from "@/frontend/components/Breadcrumbs";
import { Badge, Button, Panel } from "@/frontend/components/ui";
import { useBookmarks } from "@/frontend/lib/bookmarks";
import { QUESTS } from "@/packages/curriculum/quests/index";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { localize } from "@/packages/shared/i18n";

type IndexTask = { id: string; title: string; track: string; trackLabel: string; n: number; minutes: number };
type IndexLab = { id: string; n: number; title: string; projectTitle: string; primaryTrack: string; minutes: number };
type IndexTrack = { id: string; language: string; path: string; total: number };
type IndexData = { tracks: IndexTrack[]; tasks: IndexTask[]; labs: IndexLab[] };

type SavedItem = {
  id: string;
  label: string;
  detail: string;
  badge: string;
  href: string;
};

export default function BookmarksPage() {
  const { ids, toggle } = useBookmarks();
  const { lang } = useProgress();
  const [index, setIndex] = useState<IndexData | null>(null);

  useEffect(() => {
    fetch("/api/search-index", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setIndex(data as IndexData))
      .catch(() => {});
  }, []);

  const saved: SavedItem[] = ids.map((id) => {
    const task = index?.tasks.find((item) => item.id === id);
    if (task) {
      return {
        id,
        label: `${task.trackLabel} ${task.id}`,
        detail: task.title,
        badge: "Learn task",
        href: `/learn/${task.track}/${task.n}`,
      };
    }
    const lab = index?.labs.find((item) => item.id === id);
    if (lab) {
      return {
        id,
        label: lab.id,
        detail: lab.title,
        badge: "Lab",
        href: `/practice/${lab.n}`,
      };
    }
    const language = index?.tracks.find((item) => item.id === id);
    if (language) {
      return {
        id,
        label: language.language,
        detail: `${language.total} Learn tasks`,
        badge: "Language",
        href: `/learn/${language.id}`,
      };
    }
    const quest = QUESTS.find((item) => item.id === id);
    if (quest) {
      return {
        id,
        label: quest.code,
        detail: localize(quest.title, lang),
        badge: "Quest",
        href: `/quest/${quest.id}`,
      };
    }
    return {
      id,
      label: id,
      detail: "Saved item",
      badge: "Saved",
      href: "/bookmarks",
    };
  });

  return (
    <AppShell>
      <Breadcrumbs items={[{ label: "Bookmarks" }]} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="heading-4">Bookmarks</h1>
          <p className="body-6 mt-1 text-muted">Quests, Learn tasks, labs and languages you saved. They stay in this browser.</p>
        </div>
        <Badge tone="neutral">{saved.length} saved</Badge>
      </div>

      {saved.length === 0 ? (
        <Panel className="mt-5 p-6 text-center">
          <BookmarkSimple size={28} className="mx-auto text-dim" aria-hidden="true" />
          <p className="title-1 mt-2">Nothing saved yet</p>
          <p className="body-6 mt-1 text-muted">Open a quest, Learn task, lab or language and press the bookmark button to keep it here.</p>
          <Link href="/quests" className="mt-4 inline-block">
            <Button size="sm">Open the quest log</Button>
          </Link>
        </Panel>
      ) : (
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {saved.map((item) => (
            <li key={item.id}>
              <Panel className="flex h-full flex-col p-4">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="violet">{item.label}</Badge>
                  <Badge tone="neutral">{item.badge}</Badge>
                </div>
                <p className="body-6 mt-2 text-muted">{item.detail}</p>
                <div className="mt-3 flex gap-2">
                  <Link href={item.href}>
                    <Button size="sm">Open</Button>
                  </Link>
                  <Button size="sm" variant="secondary" onClick={() => toggle(item.id)}>
                    Remove
                  </Button>
                </div>
              </Panel>
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  );
}
