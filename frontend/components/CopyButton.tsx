"use client";

import { useState } from "react";
import { Check, Copy } from "@phosphor-icons/react";
import { toast } from "@/frontend/components/Toaster";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      toast("Copied to clipboard.", "ok");
      window.setTimeout(() => setDone(false), 1600);
    } catch {
      toast("The browser blocked the clipboard. Select the text and copy it.", "warn");
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel px-2 py-1 text-xs text-muted transition-colors hover:text-ink"
    >
      {done ? <Check size={12} className="text-mint" aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
      {done ? "Copied" : label}
    </button>
  );
}
