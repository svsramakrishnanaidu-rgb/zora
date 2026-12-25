"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Copy, Sparkle, Trash } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { Badge, Button, Panel, SectionTitle, Textarea } from "@/frontend/components/ui";
import { generateProject, type ProjectPlan } from "@/backend/company/index";

const KEY = "zora.projects.v1";

export default function ProjectGeneratorPage() {
  const [description, setDescription] = useState("");
  const [plan, setPlan] = useState<ProjectPlan | null>(null);
  const [plans, setPlans] = useState<ProjectPlan[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) setPlans(JSON.parse(raw) as ProjectPlan[]);
    } catch {
      // Ignore broken storage.
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) window.localStorage.setItem(KEY, JSON.stringify(plans.slice(0, 20)));
  }, [plans, loaded]);

  const generate = () => {
    const next = generateProject(description);
    setPlan(next);
    setPlans((value) => [next, ...value.filter((item) => item.title !== next.title)]);
  };

  const copy = async () => {
    if (!plan) return;
    const text = [
      plan.title,
      plan.summary,
      "",
      `Requirements\n${plan.requirements.map((x) => `- ${x}`).join("\n")}`,
      `Architecture\n${plan.architecture.map((x) => `- ${x}`).join("\n")}`,
      `Stack: ${plan.stack.join(", ")}`,
      `Pages: ${plan.pages.join(", ")}`,
    ].join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <AppShell wide>
      <div>
        <p className="caption-4 tracking-[0.14em] text-cyan uppercase">Project generator</p>
        <h1 className="heading-4 mt-1">Describe the app, get a build plan</h1>
        <p className="body-6 mt-1 max-w-[700px] text-muted">
          This generator uses fixed planning templates. It does not call an AI model, and it does not invent facts about your skill. Read every line before you build.
        </p>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_1.5fr]">
        <Panel className="p-4">
          <Textarea rows={6} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="For example: a small study planner for one class, with tasks, deadlines and a weekly review page." aria-label="Describe your app" />
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button size="sm" onClick={generate} disabled={description.trim().length < 10}><Sparkle size={13} aria-hidden="true" /> Generate plan</Button>
            {plan ? <Button size="sm" variant="secondary" onClick={copy}><Copy size={12} aria-hidden="true" /> {copied ? "Copied" : "Copy plan"}</Button> : null}
          </div>
          <p className="caption-5 mt-2 text-dim">Plans stay on this device. Nothing is published.</p>

          <div className="mt-3">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Saved plans</p>
            <ul className="mt-1 space-y-1">
              {plans.length === 0 ? <li className="caption-5 text-dim">No plan yet.</li> : null}
              {plans.map((item) => (
                <li key={`${item.title}-${item.stack.join()}`} className="flex items-center justify-between gap-1 rounded border border-line-soft bg-abyss px-2 py-1">
                  <button type="button" onClick={() => setPlan(item)} className="caption-3 truncate text-left text-muted hover:text-ink">{item.title}</button>
                  <button type="button" aria-label={`Delete ${item.title}`} onClick={() => setPlans((value) => value.filter((row) => row !== item))} className="text-dim hover:text-ink"><Trash size={12} aria-hidden="true" /></button>
                </li>
              ))}
            </ul>
          </div>
        </Panel>

        <div className="space-y-2">
          {!plan ? (
            <Panel className="p-5 text-center">
              <p className="title-3">Your plan appears here</p>
              <p className="caption-2 mt-1 text-muted">Requirements, architecture, schema, API, pages, learning goals, missions and a deploy checklist.</p>
            </Panel>
          ) : (
            <>
              <Panel className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="title-3">{plan.title}</p>
                  <Badge tone="neutral">template plan</Badge>
                </div>
                <p className="caption-2 mt-1 text-muted">{plan.summary}</p>
                <p className="caption-5 mt-1 text-dim">Stack: {plan.stack.join(" · ")}</p>
              </Panel>
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { title: "Requirements", rows: plan.requirements },
                  { title: "Architecture", rows: plan.architecture },
                  { title: "Frontend pages", rows: plan.pages },
                  { title: "Learning objectives", rows: plan.learning },
                  { title: "Testing roadmap", rows: plan.testing },
                  { title: "Deployment checklist", rows: plan.deploy },
                ].map((block) => (
                  <Panel key={block.title} className="p-3">
                    <p className="caption-4 tracking-[0.14em] text-dim uppercase">{block.title}</p>
                    <ul className="mt-1 space-y-0.5">{block.rows.map((row) => <li key={row} className="caption-3 text-muted">• {row}</li>)}</ul>
                  </Panel>
                ))}
                <Panel className="p-3">
                  <p className="caption-4 tracking-[0.14em] text-dim uppercase">API</p>
                  <ul className="mt-1 space-y-1">
                    {plan.api.map((row) => (
                      <li key={`${row.method}-${row.path}`} className="caption-3 text-muted"><span className="text-cyan">{row.method}</span> <span className="font-mono">{row.path}</span> — {row.purpose}</li>
                    ))}
                  </ul>
                </Panel>
                <Panel className="p-3">
                  <p className="caption-4 tracking-[0.14em] text-dim uppercase">Database schema</p>
                  <ul className="mt-1 space-y-1">
                    {plan.schema.map((row) => (
                      <li key={row.table} className="caption-3 text-muted"><span className="text-ink">{row.table}</span>: {row.columns.join(", ")}</li>
                    ))}
                  </ul>
                </Panel>
              </div>
              <Panel className="p-3">
                <p className="caption-4 tracking-[0.14em] text-dim uppercase">Missions</p>
                <p className="caption-3 mt-1 text-muted">Daily: {plan.dailyMission}</p>
                <p className="caption-3 text-muted">Weekly: {plan.weeklyMilestone}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Link href="/company"><Button size="sm" variant="secondary">Open sprint board <ArrowRight size={11} aria-hidden="true" /></Button></Link>
                  <Link href="/studio"><Button size="sm" variant="ghost">Build in studio</Button></Link>
                </div>
              </Panel>
            </>
          )}
        </div>
      </div>

      <SectionTitle eyebrow="Limit" title="A plan is not a project" description="The generator cannot verify your build. Evidence comes from tests, reviews and deployed practice." />
    </AppShell>
  );
}
