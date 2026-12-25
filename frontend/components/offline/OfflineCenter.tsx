"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowsClockwise, CheckCircle, CloudArrowDown, HardDrive, Trash, WifiSlash } from "@phosphor-icons/react";
import { Badge, Button, Panel } from "@/frontend/components/ui";
import { toast } from "@/frontend/components/Toaster";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { supplementForLevel } from "@/packages/curriculum/supplement-data";
import { offlineOwner } from "@/frontend/lib/offline/owner";
import { requestPersistence, storageEstimate } from "@/frontend/lib/offline/idb";
import {
  downloadLesson,
  lastSync,
  offlineLessons,
  packableLessons,
  pendingEvents,
  removeAllLessons,
  removeLesson,
  syncNow,
  type LessonPack,
} from "@/frontend/lib/offline/lessons";

type QuizState = { answers: Record<string, string>; checked: boolean };

export function OfflineCenter() {
  const { completeLevel } = useProgress();
  const [owner, setOwner] = useState<string | null>(null);
  const [packs, setPacks] = useState<LessonPack[]>([]);
  const [pending, setPending] = useState(0);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [storage, setStorage] = useState({ usedMb: 0, quotaMb: 0, supported: false });
  const [online, setOnline] = useState(true);
  const [busy, setBusy] = useState(false);
  // Start from the first published option, never from an unpublished level.
  const [level, setLevel] = useState<number>(() => packableLessons()[0]?.level ?? 0);
  const [openPack, setOpenPack] = useState<LessonPack | null>(null);
  const [quiz, setQuiz] = useState<QuizState>({ answers: {}, checked: false });
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (who: string) => {
    const [list, queued, sync, estimate] = await Promise.all([
      offlineLessons(who).catch(() => [] as LessonPack[]),
      pendingEvents(who).catch(() => []),
      lastSync(who).catch(() => null),
      storageEstimate(),
    ]);
    setPacks(list);
    setPending(queued.length);
    setSyncedAt(sync);
    setStorage(estimate);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const who = await offlineOwner();
      if (cancelled) return;
      setOwner(who);
      await refresh(who);
    })();
    setOnline(typeof navigator === "undefined" ? true : navigator.onLine);
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      cancelled = true;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [refresh]);

  const options = packableLessons();

  const download = async () => {
    if (!owner) return;
    setBusy(true);
    setError(null);
    try {
      await requestPersistence();
      await downloadLesson(level, owner);
      await refresh(owner);
      toast("Lesson saved for offline reading.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The lesson could not be saved on this device.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (pack: LessonPack) => {
    if (!owner) return;
    await removeLesson(pack.level, owner);
    if (openPack?.id === pack.id) setOpenPack(null);
    await refresh(owner);
  };

  const removeAll = async () => {
    if (!owner) return;
    const count = await removeAllLessons(owner);
    setOpenPack(null);
    await refresh(owner);
    toast(`${count} downloaded lesson${count === 1 ? "" : "s"} removed.`);
  };

  const sync = async () => {
    if (!owner) return;
    setBusy(true);
    const result = await syncNow(owner);
    await refresh(owner);
    setBusy(false);
    let credited = 0;
    for (const item of result.verified ?? []) {
      const lesson = supplementForLevel(item.level);
      // Coding labs still need their tests online. Other lessons get credit after the server verifies the quiz.
      if (item.allCorrect && lesson && lesson.challenge.type !== "javascript") {
        if (completeLevel(item.level, { testsPassed: 0, testsTotal: 0, quizCorrect: true, firstTry: true })) credited += 1;
      }
    }
    if (result.offline) toast("Still offline. Changes stay on this device.");
    else if (result.sent === 0) toast("Nothing to synchronise.");
    else
      toast(
        `Sent ${result.sent} change${result.sent === 1 ? "" : "s"}. Verified ${result.accepted}, rejected ${result.rejected}${
          credited > 0 ? `, ${credited} level${credited === 1 ? "" : "s"} completed` : ""
        }.`,
      );
  };

  return (
    <div className="space-y-3">
      <Panel className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <HardDrive size={18} className="text-cyan" aria-hidden="true" />
          <h2 className="heading-6">Storage</h2>
          <Badge tone={online ? "mint" : "gold"}>{online ? "Online" : "Offline"}</Badge>
          <span className="ml-auto caption-4 text-dim">{storage.supported ? `${storage.usedMb} MB used of about ${storage.quotaMb} MB` : "The browser does not report storage use."}</span>
        </div>
        <dl className="mt-3 grid gap-2 sm:grid-cols-3">
          <div className="rounded-lg border border-line-soft bg-abyss p-2.5">
            <dt className="caption-5 text-dim">Downloaded lessons</dt>
            <dd className="title-4">{packs.length}</dd>
          </div>
          <div className="rounded-lg border border-line-soft bg-abyss p-2.5">
            <dt className="caption-5 text-dim">Pending changes</dt>
            <dd className="title-4">{pending}</dd>
          </div>
          <div className="rounded-lg border border-line-soft bg-abyss p-2.5">
            <dt className="caption-5 text-dim">Last synchronisation</dt>
            <dd className="caption-2 text-muted">{syncedAt ? new Date(syncedAt).toLocaleString() : "Never"}</dd>
          </div>
        </dl>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Button size="sm" onClick={() => void sync()} disabled={busy || !owner}>
            <ArrowsClockwise size={13} aria-hidden="true" /> Synchronise now
          </Button>
          <Button size="sm" variant="secondary" onClick={() => void removeAll()} disabled={busy || packs.length === 0}>
            <Trash size={13} aria-hidden="true" /> Clear downloads
          </Button>
          <Link href="/settings/performance">
            <Button size="sm" variant="ghost">Offline and data settings</Button>
          </Link>
        </div>
        {!online ? (
          <p className="caption-2 mt-2 flex items-center gap-1.5 text-[#e8c98a]">
            <WifiSlash size={13} aria-hidden="true" /> Offline. Downloaded lessons, quizzes and notes still work. AI help and account actions need the network.
          </p>
        ) : null}
      </Panel>

      <Panel className="p-4">
        <h2 className="heading-6">Download a lesson</h2>
        <p className="caption-2 mt-1 text-muted">A download holds the full reviewed lesson text, the dry run, the complexity notes and the quiz. It is built from the curriculum on this device, so it is not an AI answer.</p>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <label htmlFor="offline-level" className="sr-only">Lesson level</label>
          <select
            id="offline-level"
            value={level}
            onChange={(event) => setLevel(Number(event.target.value))}
            className="min-w-[240px] rounded-lg border border-line bg-abyss px-2 py-2 text-sm text-ink"
          >
            {options.map((item) => (
              <option key={item.level} value={item.level}>
                Level {item.level} · {item.title}
              </option>
            ))}
          </select>
          <Button size="sm" onClick={() => void download()} disabled={busy || !owner}>
            <CloudArrowDown size={13} aria-hidden="true" /> {busy ? "Saving…" : "Download"}
          </Button>
        </div>
        {error ? <p className="caption-2 mt-2 text-[#f0a8a0]">{error}</p> : null}
        {options.length === 0 ? <p className="caption-2 mt-2 text-dim">No published lesson is available to download.</p> : null}
      </Panel>

      <Panel className="p-4">
        <h2 className="heading-6">Saved on this device</h2>
        {packs.length === 0 ? (
          <p className="caption-2 mt-2 text-muted">Nothing is saved yet. Pick a lesson above and press Download.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line-soft">
            {packs.map((pack) => (
              <li key={pack.id} className="flex flex-wrap items-center gap-2 py-2">
                <div className="min-w-0">
                  <p className="body-6 text-ink">Level {pack.level} · {pack.title}</p>
                  <p className="caption-5 text-dim">
                    {pack.path} · {pack.sizeKb} kB · saved {new Date(pack.downloadedAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="ml-auto flex gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setOpenPack(pack);
                      setQuiz({ answers: {}, checked: false });
                    }}
                  >
                    Read
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void remove(pack)} aria-label={`Remove ${pack.title}`}>
                    <Trash size={13} aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {openPack ? (
        <Panel className="p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="heading-5">Level {openPack.level} · {openPack.title}</h2>
            <Badge tone="neutral">Offline copy</Badge>
            <button type="button" onClick={() => setOpenPack(null)} className="ml-auto caption-4 text-dim underline">Close</button>
          </div>
          <p className="body-6 mt-2 text-muted">{openPack.intro}</p>
          <h3 className="title-4 mt-3">Beginner view</h3>
          <p className="body-6 mt-1 text-ink">{openPack.beginner}</p>
          <h3 className="title-4 mt-3">How it works</h3>
          <p className="body-6 mt-1 text-ink">{openPack.technical}</p>
          <h3 className="title-4 mt-3">Complexity</h3>
          <p className="body-6 mt-1 text-muted">Time {openPack.timeComplexity.value} — {openPack.timeComplexity.note}</p>
          <p className="body-6 text-muted">Space {openPack.spaceComplexity.value} — {openPack.spaceComplexity.note}</p>
          <h3 className="title-4 mt-3">Common mistakes</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {openPack.mistakes.map((item) => <li key={item} className="body-6 text-muted">{item}</li>)}
          </ul>

          <h3 className="title-4 mt-4">Offline quiz</h3>
          <ol className="mt-2 space-y-3">
            {openPack.mcq.map((item, index) => (
              <li key={item.quizId} className="rounded-lg border border-line-soft bg-abyss p-2.5">
                <p className="body-6 text-ink">{index + 1}. {item.question}</p>
                <div className="mt-1.5 space-y-1">
                  {item.options.map((option) => (
                    <label key={option.id} className="flex cursor-pointer items-start gap-2 text-sm text-muted">
                      <input
                        type="radio"
                        name={`mcq-${openPack.id}-${item.quizId}`}
                        checked={quiz.answers[item.quizId] === option.id}
                        onChange={() => setQuiz((state) => ({ ...state, answers: { ...state.answers, [item.quizId]: option.id }, checked: false }))}
                        className="mt-1"
                      />
                      <span>{option.text}</span>
                    </label>
                  ))}
                </div>
              </li>
            ))}
          </ol>
          {openPack.mcq.length === 0 ? <p className="caption-2 mt-1 text-dim">This lesson has no quiz yet.</p> : null}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                setQuiz((state) => ({ ...state, checked: true }));
                if (owner) {
                  void enqueueQuiz(openPack, quiz.answers, owner).then(() => refresh(owner));
                }
              }}
              disabled={Object.keys(quiz.answers).length < openPack.mcq.length || openPack.mcq.length === 0}
            >
              Save answer for checking
            </Button>
            {quiz.checked ? (
              <span className="caption-2 flex items-center gap-1.5 text-muted">
                <CheckCircle size={14} className="text-[#8fd6b4]" aria-hidden="true" /> Queued. Your answer is checked by the server when you reconnect; credit is added only after it passes.
              </span>
            ) : null}
          </div>
        </Panel>
      ) : null}
    </div>
  );
}

async function enqueueQuiz(pack: LessonPack, answers: Record<string, string>, owner: string) {
  const { enqueue } = await import("@/frontend/lib/offline/lessons");
  await enqueue({ kind: "quiz", payload: { level: pack.level, answers, at: new Date().toISOString() } }, owner);
}
