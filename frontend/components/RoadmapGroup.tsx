"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

const useOnMount = typeof window === "undefined" ? useEffect : useLayoutEffect;
const LEARNER_KEY = "zora.learner.id.v1";
const PREF_PREFIX = "zora:roadmap:open:v2:";

/**
 * Stable local learner ID for guests. Created once and kept in this browser.
 * Never derived from XP, time, task counts or expansion state.
 */
export function roadmapLearnerKey(fallback: string): string {
  if (typeof window === "undefined") return fallback;
  try {
    const existing = window.localStorage.getItem(LEARNER_KEY);
    if (existing) return existing;
    const created = `learner:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(LEARNER_KEY, created);
    return created;
  } catch {
    return fallback;
  }
}

type Props = {
  learnerKey: string;
  pathId: string;
  languageId: string;
  groupId: string;
  heading: ReactNode;
  summaryClassName: string;
  children: ReactNode;
  /** Used only on first entry when this group has no saved choice. */
  initiallyOpen?: boolean;
};

/**
 * Native <details> owns the open state. The saved choice is read once on mount,
 * and the toggle listener only records the actual current value. No React state,
 * no controlled open prop and no animation, so nothing can revert a choice.
 */
function connectGroup(node: HTMLDetailsElement, key: string, fallback: boolean) {
  let remembered = fallback;
  try {
    const saved = window.localStorage.getItem(key);
    if (saved === "1" || saved === "0") remembered = saved === "1";
  } catch {
    /* Private browsing and restricted storage still support toggling. */
  }

  if (node.open !== remembered) node.open = remembered;

  function save() {
    const current = node.open;
    if (current === remembered) return;
    remembered = current;
    try {
      window.localStorage.setItem(key, current ? "1" : "0");
    } catch {
      /* Keep the current in-page choice. */
    }
  }

  node.addEventListener("toggle", save);
  return () => {
    node.removeEventListener("toggle", save);
    save(); // A route change may come before the browser's queued toggle event.
  };
}

export function RoadmapGroup(props: Props) {
  const { learnerKey, pathId, languageId, groupId, heading, summaryClassName, children, initiallyOpen } = props;
  const element = useRef<HTMLDetailsElement>(null);
  const initial = useRef(initiallyOpen ?? false);
  const storageKey = PREF_PREFIX + JSON.stringify([learnerKey, pathId, languageId, groupId]);

  useOnMount(() => {
    const node = element.current;
    if (node) return connectGroup(node, storageKey, initial.current);
  }, [storageKey]);

  return (
    <details ref={element} className="static">
      <summary className={summaryClassName}>{heading}</summary>
      <div className="static">{children}</div>
    </details>
  );
}
