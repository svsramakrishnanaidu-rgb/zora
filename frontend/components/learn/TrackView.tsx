"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Button, Panel } from "@/frontend/components/ui";
import { TaskWorkspace, type TaskPayload } from "@/frontend/components/learn/TaskWorkspace";
import { ALL_TRACKS, currentTaskNumber, isTrackTaskComplete, isTrackTaskUnlocked, taskIdFor } from "@/packages/curriculum/v2/engine";

/**
 * Shows ONE task for the selected language: the current open task, or a
 * specific task number for review. No other language content is mixed in.
 */
export function TrackView({ fixedN }: { fixedN?: number }) {
  const params = useParams<{ track: string }>();
  const raw = String(params?.track ?? "").toUpperCase();
  const track = (ALL_TRACKS as readonly string[]).includes(raw) ? raw : "";
  const { progress, ready } = useProgress();
  const v2 = progress.v2;

  const n = fixedN ?? (track ? currentTaskNumber(v2, track) : 1);
  const [payload, setPayload] = useState<TaskPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!track) {
      setError("Unknown language.");
      return;
    }
    let alive = true;
    setPayload(null);
    setError(null);
    fetch(`/api/curriculum/task?track=${encodeURIComponent(track)}&n=${n}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("This task could not be loaded."))))
      .then((data: TaskPayload) => {
        if (alive) setPayload(data);
      })
      .catch((err: Error) => {
        if (alive) setError(err.message);
      });
    return () => {
      alive = false;
    };
  }, [track, n]);

  if (error) {
    return (
      <Panel className="p-5">
        <h1 className="text-lg font-semibold text-ink">{error}</h1>
        <Link href="/learn" className="mt-3 inline-block">
          <Button variant="secondary">Back to Learn</Button>
        </Link>
      </Panel>
    );
  }

  if (!ready || !payload) {
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="h-4 w-48 rounded bg-panel" />
        <div className="h-8 w-80 max-w-full rounded bg-panel" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel className="h-64 animate-pulse p-4" />
          <Panel className="h-64 animate-pulse p-4" />
        </div>
      </div>
    );
  }

  const completed = isTrackTaskComplete(v2, track, n);
  const locked = !isTrackTaskUnlocked(v2, track, n);
  // A direct task URL for the current open task stays editable. Only a completed
  // task opens in read-only review mode.
  const review = completed;

  return (
    <TaskWorkspace
      payload={payload}
      review={review}
      locked={locked}
      lockedReason={
        locked
          ? `Finish ${taskIdFor(track, n - 1)} first. Tasks open in order, one at a time.`
          : undefined
      }
    />
  );
}
