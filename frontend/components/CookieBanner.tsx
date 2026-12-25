"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/frontend/components/ui";

const KEY = "zora.cookies.v1";

export function CookieBanner() {
  // Paint the notice in the first HTML response so it never causes a late
  // layout/paint update. A tiny head script hides it before paint for learners
  // who already made a choice.
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(KEY)) setVisible(false);
    } catch {
      /* storage may be blocked; the notice stays visible */
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    document.documentElement.dataset.cookie = "open";
    return () => {
      delete document.documentElement.dataset.cookie;
    };
  }, [visible]);

  const decide = (value: "all" | "needed") => {
    try {
      window.localStorage.setItem(KEY, value);
    } catch {
      /* storage may be blocked; the banner still closes */
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className="cookie-banner fixed inset-x-3 bottom-20 z-[55] rounded-2xl border border-line bg-panel p-3 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.95)] sm:inset-x-auto sm:bottom-4 sm:left-4 sm:max-w-sm">
      <div className="flex items-start gap-2">
        <div className="min-w-0">
          <p className="title-4">Cookies and storage</p>
          <p className="caption-2 mt-1 text-muted">
            Progress and settings stay in this browser. No tracking scripts load today. Your choice is saved on this
            device. <Link href="/help" className="text-cyan underline underline-offset-2">Read the limits</Link>.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => decide("all")}>
              That is fine
            </Button>
            <Button size="sm" variant="secondary" onClick={() => decide("needed")}>
              Only what is needed
            </Button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => decide("needed")}
          aria-label="Close cookie notice"
          className="rounded p-1 text-dim hover:text-ink"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
    </div>
  );
}
