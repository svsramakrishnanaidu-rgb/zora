"use client";

import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { toast } from "@/frontend/components/Toaster";
import { Badge, Button, Meter, Panel } from "@/frontend/components/ui";
import { ProfileAvatar } from "@/frontend/components/profile/ProfileAvatar";
import { ProfileBanner } from "@/frontend/components/profile/ProfileBanner";
import { HunterRankBadge } from "@/frontend/components/hunter/HunterRankBadge";
import { openProfileCustomizer } from "@/frontend/components/profile/openCustomizer";
import {
  ALL_TRACKS,
  LEVEL_SIZE,
  REQUIRED_CORE_TOTAL,
  REQUIRED_LAB_TOTAL,
  archivedWins,
  badgeLabel,
  TASKS_PER_TRACK,
  TRACK_LABELS,
  levelInfo,
  requiredWins,
  taskTrack,
  trackWins,
  xpAvailable,
  xpEarned,
  xpHistory,
  xpSpent,
} from "@/packages/curriculum/v2/engine";

function exploredTracks(v2: Parameters<typeof trackWins>[0]): Set<string> {
  const set = new Set<string>();
  for (const id of Object.keys(v2.drafts)) {
    const t = taskTrack(id);
    if (t && t !== "LAB") set.add(t);
  }
  for (const id of Object.keys(v2.attempts)) {
    const t = taskTrack(id);
    if (t && t !== "LAB") set.add(t);
  }
  for (const id of Object.keys(v2.completions)) {
    const t = taskTrack(id);
    if (t && t !== "LAB") set.add(t);
  }
  return set;
}

export default function ProfilePage() {
  const { progress, setName, reset } = useProgress();
  const v2 = progress.v2;
  const info = levelInfo(v2);
  const wins = requiredWins(v2);
  const explored = exploredTracks(v2);
  const mastered = ALL_TRACKS.filter((t) => trackWins(v2, t) === TASKS_PER_TRACK);
  const history = xpHistory(v2);

  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);

  const deleteAccount = async () => {
    if (deleteText !== "DELETE") return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const response = await fetch("/api/me", { method: "DELETE" });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
        setDeleteError(
          response.status === 401
            ? "You are not signed in. For this browser, use Clear local progress below."
            : data.message ?? "The account could not be deleted. Nothing was changed. Please try again.",
        );
        return;
      }
      reset();
      setDeleteOpen(false);
      setDeleteText("");
      toast("Account and local data were deleted.", "info");
    } catch {
      setDeleteError("The request failed. Nothing was deleted. Check your connection and try again.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppShell wide>
      <div className="space-y-4">
        <section className="relative isolate overflow-hidden rounded-[20px] border border-[#2D314A] bg-[#191D30]">
          <ProfileBanner />
          <div className="relative z-10 flex flex-col gap-4 p-5 sm:flex-row sm:items-end sm:p-6">
            <ProfileAvatar size={112} />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold tracking-[0.2em] text-[#45E8F2] uppercase">Hunter profile</p>
              <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-white">{progress.name || "Hunter"}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <HunterRankBadge level={info.level} size={54} showTitle />
                <Badge tone="violet">Level {info.level}</Badge>
              </div>
            </div>
            <button
              type="button"
              onClick={openProfileCustomizer}
              className="self-start rounded-xl bg-[#BB86FC] px-4 py-2.5 text-sm font-extrabold text-[#1B1428] transition-colors hover:bg-[#D9B8FF] sm:self-end"
            >
              Customize picture and banner
            </button>
          </div>
        </section>

        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink">Profile details</h2>
          <p className="mt-1 text-sm text-muted">Rank, level, XP and progress for the active curriculum. Old quest wins stay saved separately.</p>
        </div>

        <div className="grid gap-3 lg:grid-cols-3">
          <Panel className="p-4">
            <h2 className="text-xs font-semibold tracking-[0.14em] text-dim uppercase">Identity</h2>
            <label htmlFor="profile-name" className="mt-2 block text-sm text-muted">Display name</label>
            <div className="mt-1 flex gap-2">
              <input
                id="profile-name"
                value={nameDraft ?? progress.name}
                onChange={(event) => setNameDraft(event.target.value)}
                maxLength={24}
                className="min-w-0 flex-1 rounded-lg border border-line bg-abyss px-3 py-2 text-base text-ink outline-none focus:border-cyan"
              />
              <Button
                size="sm"
                onClick={() => {
                  if (nameDraft !== null) {
                    setName(nameDraft);
                    setNameDraft(null);
                    toast("Display name saved.", "ok");
                  }
                }}
                disabled={nameDraft === null || nameDraft.trim() === progress.name}
              >
                Save
              </Button>
            </div>
            <p className="mt-2 text-xs text-dim">Only your display name can be edited. Rank, XP and completions are read-only.</p>
            <Link href="/account" className="mt-2 inline-block text-sm text-cyan underline decoration-line underline-offset-4">
              Account and sign in
            </Link>
          </Panel>

          <Panel className="p-4">
            <h2 className="text-xs font-semibold tracking-[0.14em] text-dim uppercase">Standing</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge tone="violet">Level {info.level}</Badge>
              <Badge tone="gold">Rank {info.rank}</Badge>
              {info.ultimate ? <Badge tone="gold">Ultimate Developer</Badge> : null}
            </div>
            <dl className="mt-3 space-y-1 text-sm">
              <div className="flex justify-between"><dt className="text-muted">Learn tasks</dt><dd className="text-ink">{wins.core} / {REQUIRED_CORE_TOTAL}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Practice labs</dt><dd className="text-ink">{wins.labs} / {REQUIRED_LAB_TOTAL}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">XP earned</dt><dd className="text-ink">{xpEarned(v2)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">XP spent</dt><dd className="text-ink">{xpSpent(v2)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">XP available</dt><dd className="text-gold">{xpAvailable(v2)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Study streak</dt><dd className="text-ink">{progress.streakCount} day(s)</dd></div>
            </dl>
            <div className="mt-3">
              <Meter value={info.intoLevel} max={LEVEL_SIZE} label={`Level ${info.level} · ${info.intoLevel} of ${LEVEL_SIZE} Learn tasks to the next level`} tone="electric" />
            </div>
          </Panel>

          <Panel className="p-4">
            <h2 className="text-xs font-semibold tracking-[0.14em] text-dim uppercase">Languages</h2>
            <p className="mt-2 text-sm text-muted">Explored: {explored.size} · Mastered: {mastered.length}</p>
            {mastered.length > 0 ? (
              <p className="mt-1 text-sm text-mint">Mastered: {mastered.map((t) => TRACK_LABELS[t]).join(", ")}</p>
            ) : (
              <p className="mt-1 text-xs text-dim">Start a task in a language to count it as explored. Pass all 100 tasks in a language to master it.</p>
            )}
            <ul className="mt-2 max-h-48 space-y-1 overflow-auto pr-1 text-sm">
              {ALL_TRACKS.map((track) => {
                const w = trackWins(v2, track);
                return (
                  <li key={track} className="flex items-center justify-between gap-2">
                    <span className="text-muted">{TRACK_LABELS[track]}</span>
                    <span className={w === TASKS_PER_TRACK ? "text-mint" : "text-dim"}>{w}/100</span>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>

        <Panel className="p-4">
          <h2 className="text-xs font-semibold tracking-[0.14em] text-dim uppercase">XP history</h2>
          {history.length === 0 ? (
            <p className="mt-2 text-sm text-dim">No XP activity yet. Complete a Learn task to earn 10 XP, or a lab to earn 15 XP.</p>
          ) : (
            <ul className="mt-2 max-h-96 divide-y divide-line-soft overflow-y-auto pr-1 text-sm">
              {history.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-2 py-1.5">
                  <span className="text-muted">
                    <span className="font-mono text-xs text-dim">{entry.taskId}</span> · {entry.note ?? entry.kind}
                  </span>
                  <span className={entry.amount >= 0 ? "text-mint" : "text-gold"}>
                    {entry.amount >= 0 ? "+" : ""}
                    {entry.amount} XP
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel className="p-4">
          <h2 className="text-xs font-semibold tracking-[0.14em] text-dim uppercase">Badges and projects</h2>
          {v2.badges.length === 0 ? (
            <p className="mt-2 text-sm text-dim">No badges yet. Master a language (100/100 tasks) to earn its badge.</p>
          ) : (
            <ul className="mt-2 flex flex-wrap gap-2 text-sm">
              {v2.badges.map((badge) => (
                <li key={badge} className="rounded-lg border border-[#6b5620] bg-[#2a2208] px-2 py-1 text-gold">
                  {badgeLabel(badge)}
                </li>
              ))}
            </ul>
          )}
                      {archivedWins(v2) > 0 ? (
              <p className="mt-2 text-xs text-muted">
                Archived PL/SQL and T-SQL: {archivedWins(v2)} completed task(s) are kept in your history. They do not block active progress.
              </p>
            ) : null}
            <p className="mt-3 text-sm text-muted">
              Final Dungeon: {info.remainingForDungeon === 0 ? "unlocked" : `${info.remainingForDungeon} requirement(s) left`} ·{" "}
            <Link href="/final-dungeon" className="text-cyan underline decoration-line underline-offset-4">view</Link>
          </p>
        </Panel>

        {/* Danger zone */}
        <Panel className="border-[#6a2530] p-4">
          <h2 className="text-xs font-semibold tracking-[0.14em] text-[#ffb3b3] uppercase">Danger zone</h2>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="font-semibold text-[#ffb3b3]">Delete account</h3>
              <p className="mt-1 text-sm text-muted">
                This permanently deletes your account and saved learning data. Guest progress lives only in this browser; clear it separately below.
              </p>
              {!deleteOpen ? (
                <Button className="mt-2" variant="danger" onClick={() => setDeleteOpen(true)}>
                  Delete account
                </Button>
              ) : (
                <div className="mt-2 rounded-lg border border-[#6a2530] bg-[#2a0d12] p-3 text-sm">
                  <p className="font-medium text-[#ffb3b3]">This permanently deletes your account and saved learning data.</p>
                  <p className="mt-1 text-[#e09494]">
                    Export your data first if you need a copy. Deletion cannot be undone after the backup window.
                  </p>
                  <a href="/api/me/export" className="mt-2 inline-block text-cyan underline decoration-line underline-offset-4">
                    Export my data
                  </a>
                  <label htmlFor="delete-confirm" className="mt-3 block text-xs text-[#e09494]">
                    Type DELETE to confirm
                  </label>
                  <input
                    id="delete-confirm"
                    value={deleteText}
                    onChange={(event) => setDeleteText(event.target.value)}
                    autoComplete="off"
                    className="mt-1 w-full rounded-lg border border-[#6a2530] bg-void px-3 py-2 text-base text-ink outline-none focus:border-[#ffb3b3]"
                  />
                  {deleteError ? <p className="mt-2 text-xs text-[#ffb3b3]" role="alert">{deleteError}</p> : null}
                  <div className="mt-2 flex gap-2">
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={deleteAccount}
                      disabled={deleteText !== "DELETE" || deleting}
                    >
                      {deleting ? "Deleting…" : "Permanently delete account"}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => { setDeleteOpen(false); setDeleteText(""); setDeleteError(null); }} autoFocus>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>
            <div>
              <h3 className="font-semibold text-ink">Clear local progress</h3>
              <p className="mt-1 text-sm text-muted">Removes progress, drafts and settings saved in this browser. It does not touch any account.</p>
              {!clearOpen ? (
                <Button className="mt-2" variant="secondary" onClick={() => setClearOpen(true)}>
                  Clear local progress
                </Button>
              ) : (
                <div className="mt-2 rounded-lg border border-line bg-abyss p-3 text-sm">
                  <p className="text-muted">Clear all local progress on this browser? This cannot be undone.</p>
                  <div className="mt-2 flex gap-2">
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        reset();
                        setClearOpen(false);
                        toast("Local progress cleared.", "warn");
                      }}
                    >
                      Yes, clear it
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setClearOpen(false)} autoFocus>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </Panel>
      </div>
    </AppShell>
  );
}
