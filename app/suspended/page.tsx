"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/frontend/components/AppShell";
import { Badge, Button, Panel, Textarea } from "@/frontend/components/ui";
import { warningLabel } from "@/backend/moderation/rules";

type WarningView = {
  id: string;
  strikeNumber: number;
  severity: string;
  reason: string;
  evidenceSummary: string[];
  status: string;
  createdAt: string;
  revokedAt: string | null;
};

type AppealView = {
  id: string;
  status: string;
  explanation: string;
  createdAt: string;
  reviewedAt: string | null;
  decisionNote: string | null;
};

type Standing = {
  signedIn: boolean;
  status: "active" | "warned" | "suspended";
  warningCount: number;
  maxWarnings: number;
  warnings: WarningView[];
  suspension: { id: string; reason: string; category: string; startsAt: string; status: string } | null;
  appeal: AppealView | null;
  appealHistory: AppealView[];
};

const APPEAL_STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  under_review: "Under review",
  approved: "Approved",
  rejected: "Rejected",
};

export default function SuspendedPage() {
  const [standing, setStanding] = useState<Standing | null>(null);
  const [loading, setLoading] = useState(true);
  const [explanation, setExplanation] = useState("");
  const [evidence, setEvidence] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/moderation/status", { cache: "no-store" });
      const data = (await response.json().catch(() => null)) as Standing | null;
      setStanding(data);
    } catch {
      setStanding(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submitAppeal = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const response = await fetch("/api/moderation/appeals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ explanation, evidence }),
      });
      const data = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) {
        setError(data.message ?? "The appeal could not be sent.");
        return;
      }
      setNotice(data.message ?? "Your appeal was received.");
      setExplanation("");
      setEvidence("");
      await load();
    } catch {
      setError("The appeal could not be sent. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const warnings = standing?.warnings ?? [];
  const openAppeal = standing?.appeal && (standing.appeal.status === "pending" || standing.appeal.status === "under_review");

  return (
    <AppShell>
      <div className="space-y-4">
        <div>
          <p className="caption-4 tracking-[0.14em] text-crimson uppercase">Account standing</p>
          <h1 className="heading-4 mt-1">Warnings, suspension and appeals</h1>
          <p className="body-6 mt-1 max-w-[680px] text-muted">
            Your progress, achievements and history stay saved while your account standing is reviewed.
          </p>
        </div>

        {loading ? (
          <Panel className="p-4"><p className="caption-2 text-dim">Loading account standing…</p></Panel>
        ) : !standing?.signedIn ? (
          <Panel className="p-4">
            <h2 className="title-4">Sign in to see your standing</h2>
            <p className="caption-2 mt-1 text-muted">Sign in with the affected account to read warnings or submit an appeal.</p>
            <Link href="/login?next=%2Fsuspended" className="mt-2 inline-block"><Button size="sm">Sign in</Button></Link>
          </Panel>
        ) : (
          <>
            <Panel className="p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={standing.status === "suspended" ? "crimson" : standing.status === "warned" ? "gold" : "mint"}>
                  {standing.status}
                </Badge>
                <span className="caption-2 text-muted">
                  Active warnings: {Math.min(standing.warningCount, standing.maxWarnings)} of {standing.maxWarnings}
                </span>
              </div>
              {standing.suspension ? (
                <div className="mt-3 rounded-xl border border-[#FF647C]/40 bg-[#2a0d12] p-3">
                  <p className="title-4 text-[#FFB3BF]">Account suspended</p>
                  <p className="caption-2 mt-1 text-[#FFD8DC]">{standing.suspension.reason}</p>
                  <p className="caption-5 mt-1 text-[#D9A0AB]">
                    Suspended on {new Date(standing.suspension.startsAt).toLocaleString()} · category: {standing.suspension.category.replace(/_/g, " ")}
                  </p>
                  <p className="caption-5 mt-2 text-[#D9A0AB]">
                    Task submissions, XP rewards, multiplayer and other protected actions are blocked while the suspension is active.
                  </p>
                </div>
              ) : (
                <p className="caption-2 mt-2 text-muted">
                  {standing.status === "warned"
                    ? "One more confirmed violation can lead to more warnings or suspension. Review the warning history below."
                    : "No active warning. A fourth confirmed violation suspends an account automatically."}
                </p>
              )}
            </Panel>

            <Panel className="p-4">
              <h2 className="caption-4 tracking-[0.14em] text-dim uppercase">Warning history</h2>
              {warnings.length === 0 ? (
                <p className="caption-2 mt-2 text-dim">No warnings are on this account.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {warnings.map((warning) => (
                    <li key={warning.id} className="rounded-xl border border-line-soft bg-abyss p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={warning.status === "revoked" ? "neutral" : warning.strikeNumber >= 3 ? "crimson" : "gold"}>
                          {warningLabel(warning.strikeNumber)}
                        </Badge>
                        <span className="caption-5 text-dim">{new Date(warning.createdAt).toLocaleString()}</span>
                        {warning.status === "revoked" ? <Badge tone="neutral">revoked</Badge> : null}
                      </div>
                      <p className="caption-2 mt-1 text-ink">{warning.reason}</p>
                      {warning.evidenceSummary.length > 0 ? (
                        <p className="caption-5 mt-1 text-muted">Evidence summary: {warning.evidenceSummary.join(" · ")}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            {standing.suspension ? (
              <Panel className="p-4">
                <h2 className="caption-4 tracking-[0.14em] text-dim uppercase">Appeal</h2>
                {standing.appeal ? (
                  <div className="mt-2 rounded-xl border border-line-soft bg-abyss p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={standing.appeal.status === "approved" ? "mint" : standing.appeal.status === "rejected" ? "crimson" : "gold"}>
                        {APPEAL_STATUS_LABEL[standing.appeal.status] ?? standing.appeal.status}
                      </Badge>
                      <span className="caption-5 text-dim">Submitted {new Date(standing.appeal.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="caption-3 mt-1 text-muted whitespace-pre-wrap">{standing.appeal.explanation}</p>
                    {standing.appeal.decisionNote ? (
                      <p className="caption-3 mt-2 text-ink">Decision note: {standing.appeal.decisionNote}</p>
                    ) : null}
                  </div>
                ) : (
                  <p className="caption-2 mt-2 text-muted">You can appeal this suspension once. Give clear facts and optional evidence.</p>
                )}
                {!openAppeal ? (
                  <div className="mt-3 space-y-2">
                    <label htmlFor="appeal-explanation" className="block caption-3 text-muted">
                      Your explanation
                    </label>
                    <Textarea
                      id="appeal-explanation"
                      value={explanation}
                      onChange={(event) => setExplanation(event.target.value)}
                      maxLength={4000}
                      rows={5}
                      placeholder="Explain what happened and why the suspension should be reviewed."
                    />
                    <label htmlFor="appeal-evidence" className="block caption-3 text-muted">
                      Optional evidence
                    </label>
                    <Textarea
                      id="appeal-evidence"
                      value={evidence}
                      onChange={(event) => setEvidence(event.target.value)}
                      maxLength={4000}
                      rows={3}
                      placeholder="Links or other details that support your appeal."
                    />
                    {notice ? <p className="caption-3 text-mint" role="status">{notice}</p> : null}
                    {error ? <p className="caption-3 text-crimson" role="alert">{error}</p> : null}
                    <Button size="sm" onClick={() => void submitAppeal()} disabled={busy || explanation.trim().length < 20}>
                      {busy ? "Sending…" : "Submit appeal"}
                    </Button>
                  </div>
                ) : null}
                {(standing.appealHistory ?? []).length > 1 ? (
                  <ul className="mt-3 space-y-1">
                    {standing.appealHistory.slice(1).map((item) => (
                      <li key={item.id} className="caption-5 text-dim">
                        Earlier appeal · {APPEAL_STATUS_LABEL[item.status] ?? item.status} · {new Date(item.createdAt).toLocaleString()}
                        {item.decisionNote ? ` · ${item.decisionNote}` : ""}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Panel>
            ) : null}
          </>
        )}
      </div>
    </AppShell>
  );
}
