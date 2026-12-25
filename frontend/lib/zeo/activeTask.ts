"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { ZeoContext } from "@/frontend/lib/zeo/store";

/**
 * Small client store for the task that is open in the editor. TaskWorkspace
 * publishes the active task, code and latest check result here. ZeoChat reads
 * it so the floating chat sends the same context to /api/mentor.
 */
let active: ZeoContext | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function setActiveZeoContext(context: ZeoContext | null): void {
  active = context;
  emit();
}

export function getActiveZeoContext(): ZeoContext | null {
  return active;
}

export function useActiveZeoContext(): ZeoContext | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => active,
    () => null,
  );
}

/** Publishes the context while a task page is mounted. */
export function useZeoActiveTask(context: ZeoContext | null): void {
  const signature = context
    ? [context.questCode ?? "", context.questTitle ?? "", context.goal ?? "", context.concept ?? "", context.hint ?? "", context.code ?? "", context.lastCheck ?? ""].join("|")
    : "";
  useEffect(() => {
    setActiveZeoContext(context);
    return () => setActiveZeoContext(null);
    // The signature captures every field that matters for a mentor reply.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
}
