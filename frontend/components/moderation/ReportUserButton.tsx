"use client";

import { useState } from "react";
import { Flag } from "@phosphor-icons/react";
import { Badge, Button, Modal, Select, Textarea } from "@/frontend/components/ui";
import { REPORT_CATEGORIES } from "@/backend/moderation/rules";

/**
 * Report User control for other users' profiles. Reports are confidential:
 * the reported user never sees who reported them. A report never suspends or
 * warns anyone by itself.
 */
export function ReportUserButton({
  targetPublicId,
  targetSlug,
  targetName,
}: {
  targetPublicId?: string;
  targetSlug?: string;
  targetName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<string>("cheating");
  const [description, setDescription] = useState("");
  const [evidence, setEvidence] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const response = await fetch("/api/moderation/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...(targetPublicId ? { targetPublicId } : {}),
          ...(targetSlug ? { targetSlug } : {}),
          category,
          description,
          evidence,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) {
        setError(data.message ?? "The report could not be sent.");
        return;
      }
      setMessage(data.message ?? "Your report was sent to the moderation team.");
      setDescription("");
      setEvidence("");
    } catch {
      setError("The report could not be sent. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setMessage(null);
          setError(null);
        }}
        className="inline-flex items-center gap-1 rounded-lg border border-[#3a3f58] px-2 py-1 text-[10px] font-bold text-[#A3B5CA] transition-colors hover:border-[#FF647C]/60 hover:text-[#FFB3BF]"
      >
        <Flag size={11} aria-hidden="true" /> Report user
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Report ${targetName ?? "user"}`}>
        <div className="space-y-3">
          <p className="text-xs text-muted">
            Reports are confidential. The reported user does not see your name. Reports alone do not suspend anyone, and false reports can pause your reporting access.
          </p>
          {message ? (
            <div className="rounded-lg border border-[#50E5A8]/40 bg-[#0f2a20] p-2 text-sm text-[#9BF0C9]" role="status">
              <Badge tone="mint">sent</Badge>
              <p className="mt-1">{message}</p>
            </div>
          ) : null}
          {error ? (
            <p className="rounded-lg border border-[#FF647C]/45 bg-[#2a0d12] p-2 text-sm text-[#FFB3BF]" role="alert">
              {error}
            </p>
          ) : null}
          <label className="block text-sm text-muted">
            Category
            <Select aria-label="Report category" value={category} onChange={(event) => setCategory(event.target.value)} className="mt-1 w-full">
              {REPORT_CATEGORIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </Select>
          </label>
          <label className="block text-sm text-muted">
            What happened?
            <Textarea
              aria-label="Report description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={2000}
              rows={4}
              placeholder="Describe the problem with dates, task names or messages."
              className="mt-1"
            />
          </label>
          <label className="block text-sm text-muted">
            Optional evidence
            <Textarea
              aria-label="Optional evidence"
              value={evidence}
              onChange={(event) => setEvidence(event.target.value)}
              maxLength={4000}
              rows={3}
              placeholder="Links, screenshot references or other details."
              className="mt-1"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={submit} disabled={busy || description.trim().length < 10}>
              {busy ? "Sending…" : "Send report"}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
