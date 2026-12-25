"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, CheckCircle, Copy, DownloadSimple, Eye, EyeSlash, SealCheck, Warning } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { pathXp, useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Button, Panel, SectionTitle, Textarea } from "@/frontend/components/ui";
import { buildProfile } from "@/packages/analytics/profile";
import { CERTIFICATE_RULES, resumeFrom, skillGaps, skillPassport, rpgLevelFor, type Evidence } from "@/backend/company/career-helpers";

type Certificate = { id: string; ruleId: string; title: string; subject: string; code: string; issuedAt: string };
type Summary = {
  evidence: Evidence;
  interviews: { id: string; track: string; score: number; total: number; createdAt: string }[];
  certificates: Certificate[];
  eligible: string[];
  published: boolean;
  slug: string | null;
};

export default function CareerPage() {
  const { progress, ready } = useProgress();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [copied, setCopied] = useState(false);

  const profile = useMemo(() => buildProfile(progress), [progress]);
  const localXp = pathXp(progress, "dsa") + pathXp(progress, "fullstack");
  const gaps = skillGaps({
    accuracy: profile.accuracy,
    independence: profile.independence,
    retention: profile.retention,
    efficiency: profile.codingEfficiency,
    consistency: profile.activeDays * 10,
  });
  const reviewsPassed = Object.values(progress.reviews).flatMap((review) => review.history).filter((item) => item.ok).length;

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/career");
      const data = (await response.json().catch(() => ({}))) as { signedIn?: boolean; summary?: Summary };
      setSignedIn(Boolean(data.signedIn));
      setSummary(data.summary ?? null);
    } catch {
      setSignedIn(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const evidence = summary?.evidence ?? { xp: 0, wins: 0, interviews: 0, reviewsPassed: 0, lessons: 0 };
  const certificates = summary?.certificates ?? [];
  const resume = resumeFrom({
    name: progress.name,
    wins: Object.keys(progress.wins).length,
    xp: localXp,
    level: rpgLevelFor(localXp),
    certificates: certificates.map((item) => item.title),
    projects: 0,
    reviewsPassed,
  });
  const passport = skillPassport({ wins: evidence.wins, xp: evidence.xp, reviewsPassed, interviews: evidence.interviews, certificates: certificates.map((item) => item.title) });

  const issue = async (ruleId: string) => {
    setStatus(null);
    const response = await fetch("/api/career", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "certificate", ruleId }) });
    const data = (await response.json().catch(() => ({}))) as { message?: string };
    setStatus(data.message ?? (response.ok ? "Certificate issued." : "The certificate could not be issued."));
    await load();
  };

  const publish = async (published: boolean) => {
    setStatus(null);
    if (published && !consent) {
      setStatus("Tick the permission box first. Nothing is published without it.");
      return;
    }
    const response = await fetch("/api/career", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "profile", published, confirmPublish: consent, content: { passport, resume } }),
    });
    const data = (await response.json().catch(() => ({}))) as { message?: string; profile?: { slug: string } };
    setStatus(response.ok ? (published ? `Published at /developer/${data.profile?.slug ?? ""}` : "Profile unpublished.") : data.message ?? "The action failed.");
    await load();
  };

  const copyResume = async () => {
    try {
      await navigator.clipboard.writeText(resume);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const downloadResume = () => {
    const blob = new Blob([resume], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `resume-${progress.name.toLowerCase().replace(/\s+/g, "-")}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!ready) return <AppShell wide><div className="min-h-[90vh]" aria-busy="true" /></AppShell>;

  return (
    <AppShell wide>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="caption-4 tracking-[0.14em] text-gold uppercase">Career centre</p>
          <h1 className="heading-4 mt-1">Show the evidence, not a promise</h1>
          <p className="body-6 mt-1 max-w-[700px] text-muted">
            Certificates need server-recorded quests, XP and interviews. Reviews and notes stay local. No certificate replaces a real job interview, and no portfolio goes public without your permission.
          </p>
        </div>
        <Badge tone={signedIn ? "mint" : "gold"}>{signedIn ? "server connected" : "local only"}</Badge>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1.3fr_1fr]">
        <Panel className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Verified skill passport</p>
            <Badge tone="neutral">server evidence</Badge>
          </div>
          <ul className="mt-2 space-y-1">
            {passport.map((row) => (
              <li key={row.label} className="flex items-center justify-between border-b border-line-soft pb-1 text-sm last:border-0">
                <span className="text-muted">{row.label}</span>
                <span className="text-ink">{row.value}</span>
              </li>
            ))}
          </ul>
          <p className="caption-5 mt-2 text-dim">
            Interviews finished: {evidence.interviews}. Server XP: {evidence.xp}. Local XP is {localXp} and is not counted here until claimed on the character page.
          </p>

          <div className="mt-3 space-y-1.5">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Certificates</p>
            {certificates.length === 0 ? <p className="caption-3 text-muted">No certificate issued yet.</p> : null}
            {certificates.map((cert) => (
              <div key={cert.id} className="rounded-lg border border-gold/40 bg-abyss p-2">
                <p className="caption-3 flex items-center gap-1 text-gold"><SealCheck size={12} aria-hidden="true" /> {cert.title}</p>
                <p className="caption-5 text-dim">{cert.subject} · code {cert.code}</p>
                <Link href={`/verify/${cert.code}`} className="caption-5 text-cyan hover:underline">Public verification page</Link>
              </div>
            ))}
          </div>

          <div className="mt-3 space-y-1.5">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Available rules</p>
            {CERTIFICATE_RULES.map((rule) => {
              const eligible = summary?.eligible.includes(rule.id) ?? false;
              const owned = certificates.some((item) => item.ruleId === rule.id);
              return (
                <div key={rule.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-line-soft bg-abyss px-2 py-1.5">
                  <div>
                    <p className="caption-3 text-ink">{rule.title}</p>
                    <p className="caption-5 text-dim">{rule.requirementText}</p>
                  </div>
                  {owned ? <Badge tone="mint"><CheckCircle size={11} aria-hidden="true" /> issued</Badge> : (
                    <Button size="sm" variant={eligible ? "primary" : "ghost"} disabled={!eligible} onClick={() => issue(rule.id)}>
                      {eligible ? "Issue" : "Not yet"}
                    </Button>
                  )}
                </div>
              );
            })}
            {status ? <p className="caption-3 rounded border border-line-soft bg-abyss p-2 text-gold">{status}</p> : null}
            {!signedIn ? <p className="caption-5 text-dim">Sign in and claim quest rewards before a certificate can be issued.</p> : null}
          </div>
        </Panel>

        <div className="space-y-3">
          <Panel className="p-4">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Resume builder</p>
            <Textarea className="mt-1 font-mono text-[11px]" rows={14} readOnly value={resume} aria-label="Generated resume" />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <Button size="sm" variant="secondary" onClick={copyResume}><Copy size={12} aria-hidden="true" /> {copied ? "Copied" : "Copy"}</Button>
              <Button size="sm" variant="secondary" onClick={downloadResume}><DownloadSimple size={12} aria-hidden="true" /> Download .txt</Button>
            </div>
            <p className="caption-5 mt-1 text-dim">Plain text only. No fake employer, dates or metrics.</p>
          </Panel>

          <Panel className="p-4">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Public profile</p>
            <p className="caption-3 mt-1 text-muted">Publishing shares your passport and resume at a public link. It needs one certificate and your permission.</p>
            <label className="mt-2 flex items-start gap-2 text-sm text-muted">
              <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1" />
              I give permission to publish this profile and its evidence.
            </label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Button size="sm" onClick={() => publish(true)} disabled={certificates.length === 0}><Eye size={12} aria-hidden="true" /> Publish</Button>
              <Button size="sm" variant="secondary" onClick={() => publish(false)} disabled={!summary?.published}><EyeSlash size={12} aria-hidden="true" /> Unpublish</Button>
            </div>
            {summary?.slug ? <p className="caption-5 mt-1 text-dim">Slug: {summary.slug} {summary.published ? "(live)" : "(hidden)"}</p> : null}
          </Panel>
        </div>
      </div>

      <SectionTitle eyebrow="Gaps" title="Where the next hour goes" description="Each gap uses stored evidence and gives one action. It is advice, not a judgement of you." />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {gaps.map((gap) => (
          <Panel key={gap.area} className="p-3">
            <div className="flex items-center justify-between">
              <p className="caption-3 text-ink">{gap.area}</p>
              <Badge tone={gap.value >= gap.target ? "mint" : "gold"}>{gap.value}/{gap.target}</Badge>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#0a1222]">
              <div className="h-full rounded-full bg-cyan" style={{ width: `${Math.min(100, (gap.value / Math.max(1, gap.target)) * 100)}%` }} />
            </div>
            <p className="caption-5 mt-1 text-dim">{gap.advice}</p>
          </Panel>
        ))}
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Panel className="p-3">
          <p className="caption-4 flex items-center gap-1 tracking-[0.14em] text-dim uppercase"><Warning size={12} aria-hidden="true" /> Honest limits</p>
          <ul className="caption-5 mt-1 space-y-0.5 text-dim">
            <li>• GitHub export is not connected. No repository is created.</li>
            <li>• Certificates are practice records from this app, not accredited qualifications.</li>
            <li>• The virtual company is training, not employment history.</li>
          </ul>
        </Panel>
        <Panel className="flex items-center justify-between p-3">
          <div>
            <p className="title-4">Practice an interview</p>
            <p className="caption-5 text-dim">Interview results are one input for certificates.</p>
          </div>
          <Link href="/interview"><Button size="sm" variant="secondary">Open <ArrowRight size={12} aria-hidden="true" /></Button></Link>
        </Panel>
      </div>
    </AppShell>
  );
}
