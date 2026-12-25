"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, MagnifyingGlass } from "@phosphor-icons/react";
import { QUESTS } from "@/packages/curriculum/quests/index";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { useBookmarks } from "@/frontend/lib/bookmarks";
import { TOTAL_LEARN_TASKS, isTrackTaskUnlocked, isLabUnlocked, taskIdFor } from "@/packages/curriculum/v2/engine";
import type { Lang } from "@/packages/shared/types";

type IndexTask = { id: string; title: string; track: string; trackLabel: string; n: number; minutes: number };
type IndexLab = { id: string; n: number; title: string; projectTitle: string; primaryTrack: string; minutes: number };
type IndexTrack = { id: string; language: string; path: string; total: number };
type IndexData = { tracks: IndexTrack[]; tasks: IndexTask[]; labs: IndexLab[] };

type Item = { id: string; label: string; hint: string; href?: string; run?: () => void };

const THEMES = ["dark", "light", "amoled", "contrast"] as const;

function score(item: Item, q: string) {
  const label = item.label.toLowerCase();
  const id = item.id.toLowerCase();
  const hint = item.hint.toLowerCase();
  if (label === q || id === q) return 0;
  if (label.startsWith(q) || id.startsWith(q)) return 1;
  if (label.includes(q) || id.includes(q)) return 2;
  return hint.includes(q) ? 3 : 4;
}

export function CommandPalette({
  open,
  onClose,
  onOpenSettings,
}: {
  open: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
}) {
  const router = useRouter();
  const { progress, setSettings, lang } = useProgress();
  const { ids: bookmarkIds } = useBookmarks();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const [index, setIndex] = useState<IndexData | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    inputRef.current?.focus();
    const id = window.setTimeout(() => inputRef.current?.focus(), 30);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open || index) return;
    let cancelled = false;
    fetch("/api/search-index", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!cancelled && data) setIndex(data as IndexData);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, index]);

  const items = useMemo<Item[]>(() => {
    const pages: Item[] = [
      { id: "p-dash", label: "Dashboard", hint: "Page · hunter profile", href: "/dashboard" },
      { id: "p-final", label: "Final Dungeon", hint: "Page · capstone", href: "/final-dungeon" },
      { id: "p-learn", label: "Learn", hint: `Page · ${TOTAL_LEARN_TASKS.toLocaleString()} tasks · 15 languages`, href: "/learn" },
      { id: "p-practice", label: "Practice", hint: "Page · 500 labs", href: "/practice" },
      { id: "p-playground", label: "Playground", hint: "Page · coding studio", href: "/studio" },
      { id: "p-roadmap", label: "Roadmap", hint: "Page · learning progression", href: "/roadmap" },
      { id: "p-character", label: "Character", hint: "Page · Hunter rank and badges", href: "/rpg" },
      { id: "p-arena", label: "Arena", hint: "Page · battles", href: "/arena" },
      { id: "p-achievements", label: "Achievements", hint: "Page · badges", href: "/achievements" },
      { id: "p-profile", label: "Profile", hint: "Page · customization", href: "/profile" },
      { id: "p-tree", label: "Skill tree", hint: "Page", href: "/skill-tree" },
      { id: "p-curriculum", label: "Curriculum coverage", hint: "Page", href: "/curriculum" },
      { id: "p-start", label: "Onboarding", hint: "Page · set your path", href: "/start" },
      { id: "p-quests", label: "Quest log", hint: "Page", href: "/quests" },
      { id: "p-lab", label: "Playground", hint: "Page", href: "/lab" },
      { id: "p-studio", label: "Coding studio", hint: "Page · files, tests, visualiser", href: "/studio" },
      { id: "p-mentor", label: "Ask Professor Zora", hint: "Page", href: "/mentor" },
      { id: "p-analytics", label: "Learning analytics", hint: "Page · charts and reports", href: "/analytics" },
      { id: "p-twin", label: "Learning twin", hint: "Page · profile and weaknesses", href: "/twin" },
      { id: "p-planner", label: "Study planner", hint: "Page · focus, flashcards, revision", href: "/planner" },
      { id: "p-dungeon", label: "Mistake dungeon", hint: "Page · retry past mistakes", href: "/mistake-dungeon" },
      { id: "p-teach", label: "Teach Professor Zora", hint: "Page · explain a concept", href: "/teach-zeo" },
      { id: "p-rpg", label: "Character sheet", hint: "Page · avatar, class, cosmetics", href: "/rpg" },
      { id: "p-story", label: "Story campaign", hint: "Page · 12 chapters", href: "/story" },
      { id: "p-boss", label: "Boss battles", hint: "Page · six stages", href: "/boss" },
      { id: "p-arena", label: "Arena", hint: "Page · survival and time attack", href: "/arena" },
      { id: "p-company", label: "Virtual company", hint: "Page · sprint board and reviews", href: "/company" },
      { id: "p-lab-design", label: "Internet lab", hint: "Page · system design simulator", href: "/internet-lab" },
      { id: "p-interview", label: "AI interviewer", hint: "Page · mock interviews", href: "/interview" },
      { id: "p-career", label: "Career centre", hint: "Page · resume and certificates", href: "/career" },
      { id: "p-project", label: "Project generator", hint: "Page · plan a practice app", href: "/project-generator" },
      { id: "p-lobby", label: "Multiplayer lobby", hint: "Page · rooms and matchmaking", href: "/lobby" },
      { id: "p-community", label: "Community forum", hint: "Page · questions and answers", href: "/community" },
      { id: "p-guilds", label: "Guilds", hint: "Page · teams and rankings", href: "/guilds" },
      { id: "p-board", label: "Leaderboard", hint: "Page · server XP", href: "/leaderboard" },
      { id: "p-ach", label: "Achievements", hint: "Page", href: "/achievements" },
      { id: "p-book", label: "Bookmarks", hint: "Page", href: "/bookmarks" },
      { id: "p-acct", label: "Account", hint: "Page", href: "/account" },
      { id: "p-help", label: "Help", hint: "Page", href: "/help" },
    ];

    const actions: Item[] = [
      { id: "a-settings", label: "Open settings", hint: "Action", run: onOpenSettings },
      {
        id: "a-theme",
        label: "Switch theme",
        hint: `Now: ${progress.settings.theme ?? "dark"}`,
        run: () => {
          const current = progress.settings.theme ?? "dark";
          const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
          setSettings({ theme: next });
        },
      },
      { id: "a-account", label: "My account and data export", hint: "Page", href: "/account" },
    ];

    const languages: Item[] = (index?.tracks ?? []).map((track) => ({
      id: `lang-${track.id}`,
      label: track.language,
      hint: `Language · ${track.total} Learn tasks`,
      href: `/learn/${track.id}`,
    }));

    const tasks: Item[] = (index?.tasks ?? []).map((task) => {
      const locked = !isTrackTaskUnlocked(progress.v2, task.track, task.n);
      return {
        id: task.id,
        label: `${task.trackLabel} ${task.id} · ${task.title}`,
        hint: `Learn · ${task.id}${locked ? ` · Locked: finish ${taskIdFor(task.track, task.n - 1)}` : ""}`,
        href: `/learn/${task.track}/${task.n}`,
      };
    });

    const labs: Item[] = (index?.labs ?? []).map((lab) => {
      const locked = !isLabUnlocked(progress.v2, lab.n);
      return {
        id: lab.id,
        label: `${lab.id} · ${lab.title}`,
        hint: `Lab · ${lab.projectTitle}${locked ? ` · Locked: finish all ${TOTAL_LEARN_TASKS.toLocaleString()} Learn tasks` : ""}`,
        href: `/practice/${lab.n}`,
      };
    });

    const bookmarks: Item[] = bookmarkIds.map((id) => {
      const task = index?.tasks.find((item) => item.id === id);
      if (task) return { id: `bookmark-${id}`, label: `Bookmark · ${task.trackLabel} ${id}`, hint: task.title, href: `/learn/${task.track}/${task.n}` };
      const lab = index?.labs.find((item) => item.id === id);
      if (lab) return { id: `bookmark-${id}`, label: `Bookmark · ${lab.id}`, hint: lab.title, href: `/practice/${lab.n}` };
      const quest = QUESTS.find((item) => item.id === id);
      if (quest) return { id: `bookmark-${id}`, label: `Bookmark · ${quest.code}`, hint: quest.title.en, href: `/quest/${quest.id}` };
      const language = index?.tracks.find((item) => item.id === id);
      if (language) return { id: `bookmark-${id}`, label: `Bookmark · ${language.language}`, hint: "Language", href: `/learn/${language.id}` };
      return { id: `bookmark-${id}`, label: `Bookmark · ${id}`, hint: "Saved item", href: "/bookmarks" };
    });

    const recent: Item[] = [];
    if (progress.v2.lastTask) {
      const task = index?.tasks.find((item) => item.id === progress.v2.lastTask);
      if (task) recent.push({ id: "recent-task", label: `Recent · ${task.trackLabel} ${task.id}`, hint: task.title, href: `/learn/${task.track}/${task.n}` });
      const labMatch = progress.v2.lastTask.match(/^LAB-(\d+)$/);
      if (labMatch) {
        const lab = index?.labs.find((item) => item.n === Number(labMatch[1]));
        if (lab) recent.push({ id: "recent-lab", label: `Recent · ${lab.id}`, hint: lab.title, href: `/practice/${lab.n}` });
      }
    }

    const quests: Item[] = QUESTS.map((quest) => ({
      id: `q-${quest.id}`,
      label: `${quest.code} · ${quest.title[lang as Lang] ?? quest.title.en}`,
      hint: `Quest · world ${quest.world}`,
      href: `/quest/${quest.id}`,
    }));

    return [...recent, ...bookmarks, ...pages, ...actions, ...languages, ...tasks, ...labs, ...quests];
  }, [index, onOpenSettings, progress, setSettings, lang, bookmarkIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 12);
    return items
      .map((item) => ({ item, rank: score(item, q) }))
      .filter((entry) => entry.rank < 4)
      .sort((a, b) => a.rank - b.rank || a.item.label.localeCompare(b.item.label))
      .map((entry) => entry.item)
      .slice(0, 20);
  }, [items, query]);

  const run = (item: Item) => {
    onClose();
    if (item.href) router.push(item.href);
    else item.run?.();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/70 px-4 pt-[12vh]" role="presentation">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search zora"
        className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-panel shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)]"
      >
        <div className="flex items-center gap-2 border-b border-line-soft px-3 py-2.5">
          <MagnifyingGlass size={16} className="text-dim" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") onClose();
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActive((index) => Math.min(index + 1, filtered.length - 1));
              }
              if (event.key === "ArrowUp") {
                event.preventDefault();
                setActive((index) => Math.max(index - 1, 0));
              }
              if (event.key === "Enter" && filtered[active]) {
                event.preventDefault();
                run(filtered[active]);
              }
            }}
            placeholder="Search tasks, labs, languages, pages and quests"
            aria-label="Search tasks, labs, languages, pages and quests"
            className="w-full bg-transparent text-base text-ink outline-none placeholder:text-dim"
          />
          <kbd className="caption-5 rounded border border-line px-1.5 py-0.5 text-dim">Esc</kbd>
        </div>

        <ul className="max-h-[52vh] overflow-y-auto scrollbar-slim py-1" role="listbox" aria-label="Results">
          {filtered.length === 0 ? (
            <li className="px-3 py-4 text-sm text-dim">No match. Try a task ID like PY-001, a lab like LAB-001, or a quest code like D01.</li>
          ) : null}
          {filtered.map((item, index) => (
            <li key={item.id}>
              <button
                type="button"
                role="option"
                aria-selected={index === active}
                onMouseEnter={() => setActive(index)}
                onClick={() => run(item)}
                className={`flex w-full items-center gap-3 px-3 py-2 text-left ${
                  index === active ? "bg-panel-2" : "hover:bg-panel-2/60"
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="body-6 block truncate text-ink">{item.label}</span>
                  <span className="caption-5 block text-dim">{item.hint}</span>
                </span>
                <ArrowRight size={14} className="shrink-0 text-dim" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
