"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Warning } from "@phosphor-icons/react";

type Standing = {
  signedIn: boolean;
  status: "active" | "warned" | "suspended";
  warningCount: number;
  maxWarnings: number;
  warnings: { id: string; strikeNumber: number; severity: string; reason: string; status: string; createdAt: string }[];
  suspension: { reason: string; startsAt: string } | null;
};

/**
 * In-app warning and suspension banner. Shows the current warning count for
 * the signed-in user and links to the account standing page for details.
 */
export function ModerationNotice() {
  const [standing, setStanding] = useState<Standing | null>(null);

  useEffect(() => {
    let live = true;
    const load = () => {
      fetch("/api/moderation/status", { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : null))
        .then((data: Standing | null) => {
          if (live) setStanding(data);
        })
        .catch(() => {
          /* the banner is optional */
        });
    };
    load();
    const reload = () => load();
    window.addEventListener("zora:account-changed", reload);
    window.addEventListener("zora:moderation-changed", reload);
    return () => {
      live = false;
      window.removeEventListener("zora:account-changed", reload);
      window.removeEventListener("zora:moderation-changed", reload);
    };
  }, []);

  if (!standing?.signedIn) return null;
  const activeWarnings = (standing.warnings ?? []).filter((item) => item.status === "active");

  if (standing.status === "suspended" && standing.suspension) {
    return (
      <div
        role="alert"
        className="relative z-20 mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FF647C]/50 bg-[#2a0d12] px-3 py-2 text-sm sm:mx-6 lg:mx-7"
      >
        <p className="flex min-w-0 items-center gap-2 text-[#FFB3BF]">
          <Warning size={16} aria-hidden="true" className="shrink-0" />
          <span className="min-w-0">
            <span className="font-bold">Account suspended.</span>{" "}
            <span className="break-words">{standing.suspension.reason}</span>
          </span>
        </p>
        <Link href="/suspended" className="shrink-0 text-xs font-bold text-[#FFD24D] underline underline-offset-2">
          View reason and appeal
        </Link>
      </div>
    );
  }

  if (activeWarnings.length === 0) return null;
  const latest = activeWarnings[0];
  return (
    <div
      role="alert"
      className="relative z-20 mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FF914D]/45 bg-[#2a1a0d] px-3 py-2 text-sm sm:mx-6 lg:mx-7"
    >
      <p className="flex min-w-0 items-center gap-2 text-[#FFD8A8]">
        <Warning size={16} aria-hidden="true" className="shrink-0" />
        <span className="min-w-0">
          <span className="font-bold">
            Account warning {Math.min(standing.warningCount, standing.maxWarnings)} of {standing.maxWarnings}.
          </span>{" "}
          <span className="break-words">{latest.reason}</span>
        </span>
      </p>
      <Link href="/suspended" className="shrink-0 text-xs font-bold text-[#FFD24D] underline underline-offset-2">
        View warning history
      </Link>
    </div>
  );
}
