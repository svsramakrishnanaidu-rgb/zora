"use client";

import { useCallback, useEffect, useState } from "react";

const KEY = "zora.bookmarks.v1";
const EVENT = "zora:bookmarks";

function read(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function write(ids: string[]) {
  window.localStorage.setItem(KEY, JSON.stringify(ids));
  window.dispatchEvent(new Event(EVENT));
}

export function toggleBookmark(id: string) {
  const current = read();
  const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
  write(next);
  return next.includes(id);
}

export function isBookmarked(id: string) {
  return read().includes(id);
}

/** Live list of saved quest ids for this browser. */
export function useBookmarks() {
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => setIds(read());
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const toggle = useCallback((id: string) => {
    toggleBookmark(id);
  }, []);

  return { ids, toggle };
}
