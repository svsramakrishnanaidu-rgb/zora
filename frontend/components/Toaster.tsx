"use client";

import { useEffect, useState } from "react";
import { CheckCircle, Info, Warning } from "@phosphor-icons/react";

export type ToastTone = "ok" | "info" | "warn";
type ToastItem = { id: number; message: string; tone: ToastTone };

let nextId = 1;
const listeners = new Set<(items: ToastItem[]) => void>();
let items: ToastItem[] = [];

function emit() {
  listeners.forEach((listener) => listener(items));
}

/** Shows a short message. Safe to call from any client component. */
export function toast(message: string, tone: ToastTone = "ok") {
  const item = { id: nextId++, message, tone };
  items = [...items, item].slice(-3);
  emit();
  window.setTimeout(() => {
    items = items.filter((entry) => entry.id !== item.id);
    emit();
  }, 3200);
}

export function Toaster() {
  const [list, setList] = useState<ToastItem[]>([]);

  useEffect(() => {
    const listener = (next: ToastItem[]) => setList(next);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  if (list.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 sm:right-6 sm:bottom-6 sm:left-auto sm:items-end"
      role="status"
      aria-live="polite"
    >
      {list.map((item) => (
        <div
          key={item.id}
          className="pointer-events-auto flex w-full max-w-sm items-start gap-2 rounded-xl border border-line bg-panel px-3 py-2 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.9)] animate-rise"
        >
          {item.tone === "warn" ? (
            <Warning size={16} className="mt-0.5 shrink-0 text-gold" aria-hidden="true" />
          ) : item.tone === "info" ? (
            <Info size={16} className="mt-0.5 shrink-0 text-cyan" aria-hidden="true" />
          ) : (
            <CheckCircle size={16} weight="fill" className="mt-0.5 shrink-0 text-mint" aria-hidden="true" />
          )}
          <p className="body-6 text-ink">{item.message}</p>
        </div>
      ))}
    </div>
  );
}
