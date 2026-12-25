"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Button, Panel } from "@/frontend/components/ui";
import { TaskWorkspace, type TaskPayload } from "@/frontend/components/learn/TaskWorkspace";
import { ALL_TRACKS, TOTAL_LEARN_TASKS, isLabComplete, isLabUnlocked, labIdFor, practiceUnlocked } from "@/packages/curriculum/v2/engine";

export function LabView({ fixedN }: { fixedN?: number }) {
  const params = useParams<{ lab?: string }>();
  const raw = fixedN ?? Number(params?.lab ?? "1");
  const n = Number.isInteger(raw) && raw >= 1 && raw <= 500 ? raw : 1;
  const { progress, ready } = useProgress();
  const v2 = progress.v2;

  const [payload, setPayload] = useState<TaskPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setPayload(null);
    setError(null);
    fetch(`/api/curriculum/task?lab=${n}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("This lab could not be loaded."))))
      .then((data: TaskPayload) => {
        if (alive) setPayload(data);
      })
      .catch((err: Error) => {
        if (alive) setError(err.message);
      });
    return () => {
      alive = false;
    };
  }, [n]);

  if (error) {
    return (
      <Panel className="p-5">
        <h1 className="text-lg font-semibold text-ink">{error}</h1>
        <Link href="/practice" className="mt-3 inline-block">
          <Button variant="secondary">Back to Practice</Button>
        </Link>
      </Panel>
    );
  }

  if (!ready || !payload) {
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="h-4 w-56 rounded bg-panel" />
        <div className="h-8 w-96 max-w-full rounded bg-panel" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel className="h-64 animate-pulse p-4" />
          <Panel className="h-64 animate-pulse p-4" />
        </div>
      </div>
    );
  }

  const unlocked = isLabUnlocked(v2, n);
  const completed = isLabComplete(v2, n);
  const reason = !practiceUnlocked(v2)
    ? `Practice opens after all ${TOTAL_LEARN_TASKS.toLocaleString()} Learn tasks across the ${ALL_TRACKS.length} languages are complete.`
    : !unlocked
      ? `Finish ${labIdFor(n - 1)} first. Labs open in order.`
      : undefined;

  return <TaskWorkspace payload={payload} review={completed} locked={!unlocked} lockedReason={reason} />;
}
