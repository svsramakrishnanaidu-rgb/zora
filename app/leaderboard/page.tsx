"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/frontend/components/AppShell";
import { Badge, Panel } from "@/frontend/components/ui";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { buildProfile } from "@/packages/analytics/profile";
import { levelInfo, rankForLevel, xpEarned, xpAvailable } from "@/packages/curriculum/v2/engine";

type Row = { userId: string; name: string; xp: number; level?: number };

export default function LeaderboardPage() {
  const { progress, ready } = useProgress();
  const [scope, setScope] = useState<"global" | "weekly" | "monthly">("global");
  const [rows, setRows] = useState<Row[]>([]);
  const [notConfigured, setNotConfigured] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/leaderboard?scope=${scope}`);
      const data = (await response.json().catch(() => ({}))) as { rows?: Row[]; error?: string };
      setRows(data.rows ?? []);
      setNotConfigured(data.error === "db_not_configured");
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useEffect(() => { void load(); }, [load]);

  const profile = buildProfile(progress);
  const info = levelInfo(progress.v2);
  const xp = xpEarned(progress.v2);
  const available = xpAvailable(progress.v2);

  if (!ready) return <AppShell wide><div className="min-h-[90vh]" aria-busy="true" /></AppShell>;

  return (
    <AppShell>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="caption-4 tracking-[0.14em] text-gold uppercase">Leaderboards</p>
          <h1 className="heading-4 mt-1">Server-recorded effort</h1>
          <p className="body-6 mt-1 max-w-[620px] text-muted">These boards use server XP rows only. Mastery, debugging and project boards need server checks that this build does not record yet, so they are not shown.</p>
        </div>
        <div className="flex gap-1 rounded-lg border border-line bg-panel p-1">
          {(["global", "weekly", "monthly"] as const).map((item) => (
            <button key={item} type="button" onClick={() => setScope(item)} aria-pressed={scope === item} className={`rounded-md px-2.5 py-1.5 text-sm capitalize ${scope === item ? "bg-panel-2 text-ink" : "text-muted"}`}>
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1.5fr_1fr]">
        <Panel className="p-3">
          {loading ? <p className="caption-2 text-dim">Loading board…</p> : null}
          {notConfigured ? <p className="caption-2 text-dim">The server has no reward table yet. Sign in, claim a quest, and the board fills.</p> : null}
          {!loading && rows.length === 0 && !notConfigured ? <p className="caption-2 text-dim">No server reward rows yet. Claim a quest on the character page.</p> : null}
          <ol className="space-y-1">
            {rows.map((row, index) => (
              <li key={row.userId} className="flex items-center justify-between gap-2 rounded-lg border border-line-soft bg-abyss px-2 py-1.5">
                <span className="flex min-w-0 items-center gap-2 text-sm"><span className="w-5 text-dim">{index + 1}</span><span className="truncate text-ink">{row.name}</span></span>
                <span className="caption-3 text-cyan">{row.xp} XP{row.level ? ` · Lv ${row.level}` : ""}</span>
              </li>
            ))}
          </ol>
          <p className="caption-5 mt-2 text-dim">Country, friends and guild boards need location and friend data this build does not collect.</p>
        </Panel>

        <Panel className="p-4">
          <p className="caption-4 tracking-[0.14em] text-dim uppercase">Your record</p>
          <p className="title-2 mt-1">{progress.name}</p>
          <p className="caption-3 text-muted">Hunter Level {info.level} · {info.rank} · {xp} XP earned · {available} XP available · accuracy {Math.round(profile.accuracy * 100)}%</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge tone="electric">{Object.keys(progress.wins).length} quests</Badge>
            <Badge tone="mint">{profile.independence ? Math.round(profile.independence * 100) : 0}% independent</Badge>
            <Badge tone="gold">{progress.mistakes.length} mistakes</Badge>
          </div>
          <p className="caption-5 mt-2 text-dim">Local XP is not on the server board until you claim it from the character page.</p>
        </Panel>
      </div>
    </AppShell>
  );
}
