"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Cookie, X } from "@phosphor-icons/react";
import { Button } from "./ui";

const KEY = "zora.cookies.v1";

export function CookieBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem(KEY)) setVisible(true);
    } catch {
      setVisible(true);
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
    <div className="fixed inset-x-3 bottom-20 z-[55] rounded-2xl border border-line bg-panel p-3 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.95)] sm:right-4 sm:bottom-4 sm:left-auto sm:max-w-sm lg:bottom-4">
      <div className="flex items-start gap-2">
        <Cookie size={16} className="mt-0.5 shrink-0 text-gold" aria-hidden="true" />
        <div className="min-w-0">
          <p className="title-4">Cookies and storage</p>
          <p className="caption-2 mt-1 text-muted">
            This site keeps your progress and settings in this browser. No tracking scripts load today. Your choice is saved
            on this device. <Link href="/help" className="text-cyan underline underline-offset-2">Read the limits</Link>.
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
          <X size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
