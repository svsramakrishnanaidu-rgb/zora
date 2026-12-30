"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Warning } from "@phosphor-icons/react";

export type ModerationStanding = {
  signedIn: boolean;
  status: "active" | "warned" | "suspended";
  warningCount: number;
  maxWarnings: number;
  warnings: { id: string; strikeNumber: number; severity: string; reason: string; status: string; createdAt: string; acknowledgedAt?: string | null }[];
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
  const activeWarnings = (standing?.warnings ?? []).filter((item) => item.status === "active");
  const latest = activeWarnings[0] ?? null;
  const [hiddenWarningId, setHiddenWarningId] = useState<string | null>(null);
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);
  const [ackError, setAckError] = useState<{ warningId: string; message: string } | null>(null);

  if (!standing?.signedIn) return null;
  const fullscreen = variant === "fullscreen";
  const rowClass = fullscreen
    ? "relative z-0 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs sm:text-sm"
    : "moderation-notice relative z-20 mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm sm:mx-6 lg:mx-7";

  // An active suspension notice always stays visible, independent of warning acknowledgments.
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

  if (!latest || latest.acknowledgedAt || hiddenWarningId === latest.id) return null;

  const acknowledge = async () => {
    if (!latest || acknowledgingId) return;
    setAcknowledgingId(latest.id);
    setAckError(null);
    try {
      const response = await fetch("/api/moderation/warnings/acknowledge", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ warningId: latest.id }),
      });
      const data = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) {
        setAckError({ warningId: latest.id, message: data.message ?? "The warning could not be saved. Try again." });
        return;
      }
      setHiddenWarningId(latest.id);
      window.dispatchEvent(new Event("zora:moderation-changed"));
    } catch {
      setAckError({ warningId: latest.id, message: "The warning could not be saved. Check your connection and try again." });
    } finally {
      setAcknowledgingId(null);
    }
  };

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
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
        {ackError && ackError.warningId === latest.id ? (
          <span role="status" className="text-xs text-[#FFB3BF]">
            {ackError.message}
          </span>
        ) : null}
        <Link href="/suspended" className="shrink-0 text-xs font-bold text-[#FFD24D] underline underline-offset-2">
          View warning history
        </Link>
        <button
          type="button"
          onClick={() => void acknowledge()}
          disabled={acknowledgingId === latest.id}
          className="shrink-0 rounded-md border border-[#FF914D]/60 bg-[#3a2410] px-2.5 py-1 text-xs font-bold text-[#FFE2B8] transition-colors hover:bg-[#4a2d12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFD24D] disabled:opacity-60"
        >
          {acknowledgingId === latest.id ? "Saving…" : "Got it"}
        </button>
      </div>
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
