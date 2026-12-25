"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, MagnifyingGlass } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Button, Panel } from "@/frontend/components/ui";
import { LanguageIcon } from "@/frontend/components/LanguageIcon";
import {
  ALL_TRACKS,
  DSA_TRACKS,
  FULLSTACK_TRACKS,
  RECOMMENDED_TRACKS,
  REQUIRED_CORE_TOTAL,
  TASKS_PER_TRACK,
  TOTAL_LEARN_TASKS,
  TRACK_LABELS,
  currentTaskNumber,
  taskTrack,
  trackWins,
} from "@/packages/curriculum/v2/engine";

const FOCUS: Record<string, string> = {
  C: "Own the memory behind an algorithm.",
  CPP: "Build fast programs with the C++ library.",
  JAVA: "Grow with a typed language and its tools.",
  PY: "Learn DSA and backend logic in Python.",
  HTML: "Structure web pages with real semantics.",
  CSS: "Control layout, spacing and responsive design.",
  JS: "Add browser interaction and logic.",
  TS: "Add types to JavaScript programs.",
  PHP: "Build dynamic server pages.",
  CS: "Write typed programs for the .NET platform.",
  RB: "Build with a clear, friendly scripting language.",
  GO: "Write simple, fast services.",
  RS: "Build safe, fast systems code.",
  KT: "Create modern JVM and Android apps.",
  SQL: "Query and shape data in relational tables.",
};

const DIFFICULTY: Record<string, 1 | 2 | 3> = {
  HTML: 1, CSS: 1, JS: 1, PY: 1, SQL: 1,
  JAVA: 2, TS: 2, PHP: 2, RB: 2, GO: 2,
  C: 3, CPP: 3, CS: 3, RS: 3, KT: 3,
};

type Category = "all" | "dsa" | "fullstack";

export default function LearnPage() {
  const { progress } = useProgress();
  const v2 = progress.v2;
  const [category, setCategory] = useState<Category>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("category");
    if (value === "dsa" || value === "fullstack") setCategory(value);
  }, []);

  const tracks = useMemo(() => {
    const list = category === "dsa" ? [...DSA_TRACKS] : category === "fullstack" ? [...FULLSTACK_TRACKS] : [...ALL_TRACKS];
    const q = query.trim().toLowerCase();
    return list
      .filter((id) => !q || (TRACK_LABELS[id] ?? id).toLowerCase().includes(q) || FOCUS[id].toLowerCase().includes(q))
      .sort((a, b) => {
        const aw = trackWins(v2, a);
        const bw = trackWins(v2, b);
        if (aw > 0 || bw > 0) return bw - aw;
        return 0;
      });
  }, [category, query, v2]);

  const completedLearn = ALL_TRACKS.reduce((sum, track) => sum + trackWins(v2, track), 0);
  const lastTrack = v2.lastTask && !v2.lastTask.startsWith("LAB-") ? taskTrack(v2.lastTask) : null;
  const activeTrack = lastTrack && ALL_TRACKS.includes(lastTrack as (typeof ALL_TRACKS)[number]) ? lastTrack : null;
  const continueTrack = activeTrack ?? ALL_TRACKS.find((track) => trackWins(v2, track) < TASKS_PER_TRACK) ?? ALL_TRACKS[0];
  const continueN = currentTaskNumber(v2, continueTrack) || 1;

  return (
    <AppShell wide>
      <div className="space-y-5">
        <section className="hunter-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
          <div>
            <p className="text-[11px] font-bold tracking-[0.2em] text-[#45E8F2] uppercase">Active curriculum</p>
            <h1 className="mt-1 font-display text-[32px] leading-tight font-extrabold text-ink sm:text-[38px]">Choose your language</h1>
            <p className="mt-1 max-w-2xl text-sm text-[#B9BDD4]">
              {ALL_TRACKS.length} active languages, {TASKS_PER_TRACK} quest-style tasks each. Standard SQL stays active; PL/SQL and T-SQL history stays archived.
            </p>
            <p className="mt-2 text-xs font-semibold text-[#8B90AA]">
              {completedLearn.toLocaleString()} / {REQUIRED_CORE_TOTAL.toLocaleString()} Learn tasks complete · {TOTAL_LEARN_TASKS.toLocaleString()} total tasks
            </p>
          </div>
          <Link
            href={`/learn/${continueTrack}/${continueN}`}
            className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#BB86FC] px-5 text-sm font-extrabold text-[#1B1428] transition-colors hover:bg-[#D9B8FF]"
          >
            Continue learning <ArrowRight size={17} weight="bold" aria-hidden="true" />
          </Link>
        </section>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Language category">
            {(
              [
                { id: "all", label: "All languages" },
                { id: "dsa", label: "DSA" },
                { id: "fullstack", label: "Full Stack" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={category === item.id}
                onClick={() => setCategory(item.id)}
                className={`rounded-xl px-3.5 py-2 text-sm font-bold transition-colors ${
                  category === item.id ? "bg-[#463462] text-ink" : "border border-[#454961] bg-[#191D30] text-[#B9BDD4] hover:text-ink"
                }`}
              >
                {item.label}
                <span className="ml-1.5 text-[11px] font-semibold opacity-70">
                  {item.id === "all" ? ALL_TRACKS.length : item.id === "dsa" ? DSA_TRACKS.length : FULLSTACK_TRACKS.length}
                </span>
              </button>
            ))}
          </div>
          <label className="relative block w-full sm:w-72">
            <span className="sr-only">Search languages</span>
            <MagnifyingGlass size={17} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#8B90AA]" aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search languages..."
              className="h-11 w-full rounded-xl border border-[#454961] bg-[#191D30] pr-3 pl-9 text-sm text-ink placeholder:text-[#8B90AA] focus:border-[#BB86FC] focus:outline-none"
            />
          </label>
        </div>

        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {tracks.map((id) => {
            const label = TRACK_LABELS[id] ?? id;
            const wins = trackWins(v2, id);
            const pct = Math.round((wins / TASKS_PER_TRACK) * 100);
            const current = currentTaskNumber(v2, id);
            const recommended = RECOMMENDED_TRACKS.some((item) => item.track === id);
            const difficulty = DIFFICULTY[id] ?? 2;
            const mastered = wins === TASKS_PER_TRACK;
            return (
              <li key={id}>
                <Link href={`/learn/${id}`} className="hunter-card group flex h-full flex-col p-4 hover:-translate-y-0.5">
                  <div className="flex items-start gap-3">
                    <LanguageIcon track={id} size={46} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-extrabold text-ink">{label}</h2>
                        {recommended ? <Badge tone="violet">Recommended</Badge> : null}
                        {mastered ? <Badge tone="mint">Mastered</Badge> : null}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#B9BDD4]">{FOCUS[id]}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 text-xs font-semibold text-[#8B90AA]">
                    <span>{wins}/{TASKS_PER_TRACK} tasks · {TASKS_PER_TRACK - wins} remaining</span>
                    <span className="inline-flex items-center gap-1" aria-label={`Difficulty ${difficulty} of 3`}>
                      {[1, 2, 3].map((level) => (
                        <span key={level} className={`h-1.5 w-4 rounded-full ${level <= difficulty ? "bg-[#BB86FC]" : "bg-[#2D314A]"}`} />
                      ))}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#0D101E]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${label} ${pct}% complete`}>
                      <div className="h-full rounded-full bg-gradient-to-r from-[#9B6DFF] to-[#D9B8FF] transition-[width] duration-500" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-9 text-right text-xs font-bold text-[#D9B8FF]">{pct}%</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#B9BDD4]">
                      {mastered ? "Review completed tasks" : `Current task ${String(current).padStart(3, "0")}`}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#BB86FC] group-hover:text-[#D9B8FF]">
                      Open <ArrowRight size={13} aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>

        {tracks.length === 0 ? (
          <Panel className="p-6 text-center text-sm text-[#B9BDD4]">No languages match that search. Try another name or category.</Panel>
        ) : null}

        <p className="text-xs leading-5 text-[#8B90AA]">
          Every language gives 10 XP per verified task. If you are new, try{" "}
          <Link href="/learn/HTML" className="font-bold text-[#BB86FC] hover:underline">HTML</Link>,{" "}
          <Link href="/learn/JS" className="font-bold text-[#BB86FC] hover:underline">JavaScript</Link>,{" "}
          <Link href="/learn/PY" className="font-bold text-[#BB86FC] hover:underline">Python</Link> or{" "}
          <Link href="/learn/SQL" className="font-bold text-[#BB86FC] hover:underline">SQL</Link>. Need a recommendation? <Link href="/start" className="font-bold text-[#BB86FC] hover:underline">Set your path</Link>.
        </p>
      </div>
    </AppShell>
  );
}
