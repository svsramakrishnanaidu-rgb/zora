"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Warning } from "@phosphor-icons/react";

export type ModerationStanding = {
  signedIn: boolean;
  status: "active" | "warned" | "suspended";
  warningCount: number;
  maxWarnings: number;
  warnings: { id: string; strikeNumber: number; severity: string; reason: string; status: string; createdAt: string }[];
  suspension: { reason: string; startsAt: string } | null;
};

/**
 * Loads the signed-in account's standing. Pass enabled=false to wait until a
 * surface (such as the Learn fullscreen toolbar) actually needs the banner.
 */
export function useModerationStanding(enabled = true) {
  const [standing, setStanding] = useState<ModerationStanding | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const load = () => {
      fetch("/api/moderation/status", { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : null))
        .then((data: ModerationStanding | null) => {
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
  }, [enabled]);

  return standing;
}

/**
 * Renders the account warning or suspension banner. The fullscreen variant is a
 * dedicated row inside the editor overlay, below its toolbar.
 */
export function ModerationNoticeBanner({
  standing,
  variant = "page",
}: {
  standing: ModerationStanding | null;
  variant?: "page" | "fullscreen";
}) {
  if (!standing?.signedIn) return null;
  const activeWarnings = (standing.warnings ?? []).filter((item) => item.status === "active");
  const fullscreen = variant === "fullscreen";
  const rowClass = fullscreen
    ? "relative z-0 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs sm:text-sm"
    : "moderation-notice relative z-20 mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm sm:mx-6 lg:mx-7";

  if (standing.status === "suspended" && standing.suspension) {
    return (
      <div
        role="alert"
        className={`${rowClass} border-[#FF647C]/50 bg-[#2a0d12]`}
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
      className={`${rowClass} border-[#FF914D]/45 bg-[#2a1a0d]`}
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

/**
 * In-app warning and suspension banner. Shows the current warning count for
 * the signed-in user and links to the account standing page for details.
 */
export function ModerationNotice() {
  const standing = useModerationStanding();
  return <ModerationNoticeBanner standing={standing} />;
}
