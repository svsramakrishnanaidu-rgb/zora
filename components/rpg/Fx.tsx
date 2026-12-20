"use client";

import { useEffect, useState } from "react";

export type FxKind = "level-up" | "rank-up" | "boss-in" | "boss-win" | "quest-win" | "skill" | "cosmetic" | "companion";

const COPY: Record<FxKind, { title: string; sub: string }> = {
  "level-up": { title: "LEVEL UP", sub: "Your record grew. Mastery is still measured separately." },
  "rank-up": { title: "RANK PROMOTION", sub: "A new sigil answers to your name." },
  "boss-in": { title: "BOSS APPROACHES", sub: "Six stages. No shortcuts." },
  "boss-win": { title: "BOSS DEFEATED", sub: "The gate opens. Your explanation stays on record." },
  "quest-win": { title: "QUEST COMPLETE", sub: "Evidence recorded." },
  skill: { title: "SKILL AWAKENING", sub: "A new way of seeing." },
  cosmetic: { title: "COSMETIC UNLOCKED", sub: "Wear it in your character sheet." },
  companion: { title: "COMPANION EVOLVED", sub: "It learned from your notes." },
};

export function Fx({ kind, detail, onDone }: { kind: FxKind; detail?: string; onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const hold = reduce ? 900 : 2100;
    const timer = window.setTimeout(() => setLeaving(true), hold);
    const finish = window.setTimeout(onDone, hold + 450);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(finish);
    };
  }, [kind, onDone]);

  return (
    <div className={`fx-layer ${leaving ? "fx-out" : ""}`} role="status" aria-live="polite">
      <div className="fx-rays" aria-hidden="true" />
      <div className="fx-card">
        <p className="fx-title">{COPY[kind].title}</p>
        <p className="fx-sub">{detail ?? COPY[kind].sub}</p>
      </div>
    </div>
  );
}

export function useFx() {
  const [fx, setFx] = useState<{ kind: FxKind; detail?: string } | null>(null);
  return {
    fx,
    play: (kind: FxKind, detail?: string) => setFx({ kind, detail }),
    clear: () => setFx(null),
  };
}
