"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CheckCircle, GitBranch, GitPullRequest, Rocket, Users, Warning } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Button, Input, Meter, Panel, SectionTitle, Textarea } from "@/frontend/components/ui";
import { buildProfile } from "@/packages/analytics/profile";
import { pathXp } from "@/frontend/components/ProgressProvider";
import { CAREER_LADDER, INCIDENTS, SIMULATION_NOTICE, careerFor, reviewCode, sprintFor, type ReviewResult } from "@/backend/company/index";

type Pull = {
  id: string;
  title: string;
  branch: string;
  ticket: string;
  code: string;
  review: ReviewResult | null;
  state: "open" | "changes" | "merged";
  deployed: boolean;
};

type State = { pulls: Pull[]; deployed: string[]; incidents: Record<string, number>; meetings: string[]; reviews: { at: string; result: ReviewResult }[] };
const KEY = "zora.company.v1";
const EMPTY: State = { pulls: [], deployed: [], incidents: {}, meetings: [], reviews: [] };

const COLUMNS = ["backlog", "doing", "review", "done"] as const;

export default function CompanyPage() {
  const { progress, ready } = useProgress();
  const [state, setState] = useState<State>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<"sprint" | "pulls" | "incidents" | "meetings" | "review">("sprint");
  const [ticket, setTicket] = useState("");
  const [prTitle, setPrTitle] = useState("");
  const [code, setCode] = useState("");
  const [incidentNote, setIncidentNote] = useState<Record<string, string>>({});

  const profile = useMemo(() => buildProfile(progress), [progress]);
  const xp = pathXp(progress, "dsa") + pathXp(progress, "fullstack");
  const career = careerFor(xp);
  const tickets = useMemo(() => sprintFor(progress), [progress]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) setState({ ...EMPTY, ...(JSON.parse(raw) as State) });
    } catch {
      // Ignore broken data.
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) window.localStorage.setItem(KEY, JSON.stringify(state));
  }, [state, loaded]);

  const submitPull = () => {
    if (!code.trim()) return;
    const pull: Pull = {
      id: `PR-${state.pulls.length + 1}`,
      title: prTitle || "Practice change",
      branch: `feature/${(prTitle || "practice").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24)}`,
      ticket: ticket || "no ticket",
      code,
      review: null,
      state: "open",
      deployed: false,
    };
    setState((value) => ({ ...value, pulls: [pull, ...value.pulls] }));
    setPrTitle(""); setCode(""); setTicket("");
  };

  const requestReview = (id: string) => {
    setState((value) => ({
      ...value,
      pulls: value.pulls.map((pull) => {
        if (pull.id !== id) return pull;
        const review = reviewCode({ code: pull.code, language: "javascript", title: pull.title });
        return { ...pull, review, state: review.comments.some((item) => item.severity === "blocker") ? "changes" : "open" };
      }),
    }));
  };

  const resolve = (id: string) => {
    setState((value) => ({
      ...value,
      pulls: value.pulls.map((pull) => (pull.id === id ? { ...pull, state: "merged" } : pull)),
    }));
  };

  const deploy = (id: string) => {
    setState((value) => ({
      ...value,
      pulls: value.pulls.map((pull) => (pull.id === id ? { ...pull, deployed: true } : pull)),
      deployed: [...new Set([...value.deployed, id])],
    }));
  };

  const resolveIncident = (id: string, index: number) => {
    const incident = INCIDENTS.find((item) => item.id === id);
    if (!incident) return;
    setIncidentNote((value) => ({ ...value, [id]: index === incident.correct ? incident.why : `Not quite. ${incident.why}` }));
    if (index === incident.correct) setState((value) => ({ ...value, incidents: { ...value.incidents, [id]: index } }));
  };

  const board = useMemo(() => {
    const rows = tickets.map((item) => ({ ...item }));
    if (progress.wins && rows.length > 0) rows[0].column = "done";
    return rows;
  }, [tickets, progress.wins]);

  if (!ready) return <AppShell wide><div className="min-h-[90vh]" aria-busy="true" /></AppShell>;

  return (
    <AppShell wide>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="caption-4 tracking-[0.14em] text-gold uppercase">Virtual company</p>
          <h1 className="heading-4 mt-1">Rune &amp; Signal Studio</h1>
          <p className="body-6 mt-1 max-w-[700px] text-muted">{SIMULATION_NOTICE}</p>
        </div>
        <div className="text-right">
          <Badge tone="gold">{career.current.title}</Badge>
          <p className="caption-5 mt-1 text-dim">{xp} XP · {career.next ? `${career.remaining} to ${career.next.title}` : "top of the ladder"}</p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1">
        {([
          { id: "sprint", label: "Sprint board" },
          { id: "pulls", label: "Pull requests" },
          { id: "incidents", label: "Incidents" },
          { id: "meetings", label: "Meetings" },
          { id: "review", label: "Performance" },
        ] as const).map((item) => (
          <button key={item.id} type="button" onClick={() => setTab(item.id)} aria-pressed={tab === item.id} className={`rounded-lg border px-2.5 py-1.5 text-sm ${tab === item.id ? "border-cyan bg-panel-2 text-ink" : "border-line-soft text-muted"}`}>
            {item.label}
          </button>
        ))}
      </div>

      {tab === "sprint" ? (
        <div className="mt-3 grid gap-2 lg:grid-cols-4">
          {COLUMNS.map((column) => (
            <Panel key={column} className="p-2">
              <p className="caption-4 flex items-center justify-between tracking-[0.14em] text-dim uppercase">{column} <span>{board.filter((item) => item.column === column).length}</span></p>
              <ul className="mt-1.5 space-y-1.5">
                {board.filter((item) => item.column === column).map((item) => (
                  <li key={item.id} className="rounded-lg border border-line-soft bg-abyss p-2">
                    <div className="flex items-center justify-between gap-1">
                      <Badge tone={item.kind === "bug" ? "crimson" : item.kind === "review" ? "violet" : "neutral"}>{item.kind}</Badge>
                      <span className="caption-5 text-dim">{item.points} pt</span>
                    </div>
                    <p className="caption-3 mt-1 text-ink">{item.title}</p>
                    <p className="caption-5 mt-0.5 text-dim">{item.detail.slice(0, 90)}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {item.questCode ? <Link href={`/quest/${[item.questCode]}`} className="caption-5 text-cyan hover:underline">Open quest</Link> : null}
                      <button type="button" className="caption-5 text-dim hover:text-ink" onClick={() => { setTicket(item.id); setTab("pulls"); }}>
                        New branch
                      </button>
                    </div>
                  </li>
                ))}
                {board.filter((item) => item.column === column).length === 0 ? <li className="caption-5 text-dim">Empty.</li> : null}
              </ul>
            </Panel>
          ))}
        </div>
      ) : null}

      {tab === "pulls" ? (
        <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_1.3fr]">
          <Panel className="p-4">
            <p className="caption-4 flex items-center gap-1 tracking-[0.14em] text-dim uppercase"><GitBranch size={12} aria-hidden="true" /> New pull request</p>
            <div className="mt-2 space-y-2">
              <Input value={ticket} onChange={(event) => setTicket(event.target.value)} placeholder="Ticket id (for example T-D01)" aria-label="Ticket" />
              <Input value={prTitle} onChange={(event) => setPrTitle(event.target.value)} placeholder="What does this change do?" aria-label="Pull request title" />
              <Textarea rows={7} value={code} onChange={(event) => setCode(event.target.value)} placeholder="Paste the code you changed. The review reads this text only." aria-label="Changed code" />
              <Button size="sm" onClick={submitPull} disabled={!code.trim()}><GitPullRequest size={13} aria-hidden="true" /> Open pull request</Button>
            </div>
            <p className="caption-5 mt-2 text-dim">This is a simulated repository. No real Git branch is created and nothing is pushed.</p>
          </Panel>
          <div className="space-y-2">
            {state.pulls.length === 0 ? <Panel className="p-4"><p className="caption-2 text-dim">No pull request yet. Paste a change to get a review.</p></Panel> : null}
            {state.pulls.map((pull) => (
              <Panel key={pull.id} className="p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="title-4">{pull.id} · {pull.title}</p>
                    <p className="caption-5 text-dim">{pull.branch} → main · {pull.ticket}</p>
                  </div>
                  <Badge tone={pull.state === "merged" ? "mint" : pull.state === "changes" ? "gold" : "neutral"}>{pull.state}</Badge>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <Button size="sm" variant="secondary" onClick={() => requestReview(pull.id)}>Request review</Button>
                  <Button size="sm" onClick={() => resolve(pull.id)} disabled={pull.state !== "open"}>Merge</Button>
                  <Button size="sm" variant="ghost" onClick={() => deploy(pull.id)} disabled={pull.state !== "merged" || pull.deployed}><Rocket size={12} aria-hidden="true" /> Deploy to sandbox</Button>
                </div>
                {pull.review ? (
                  <div className="mt-2 rounded-lg border border-line-soft bg-abyss p-2">
                    <p className="caption-4 text-muted">Review score {pull.review.score}/100 · {pull.review.summary}</p>
                    <ul className="mt-1 space-y-0.5">
                      {pull.review.comments.map((comment, index) => (
                        <li key={index} className={`caption-5 ${comment.severity === "blocker" ? "text-crimson" : "text-dim"}`}>
                          • [{comment.severity}{comment.line ? ` line ${comment.line}` : ""}] {comment.text}
                        </li>
                      ))}
                      {pull.review.comments.length === 0 ? <li className="caption-5 text-mint">No rule broken.</li> : null}
                    </ul>
                  </div>
                ) : null}
                {pull.deployed ? <p className="caption-5 mt-1 flex items-center gap-1 text-mint"><CheckCircle size={11} aria-hidden="true" /> Deployed to a simulated sandbox. No real host is used.</p> : null}
              </Panel>
            ))}
          </div>
        </div>
      ) : null}

      {tab === "incidents" ? (
        <div className="mt-3 grid gap-2 lg:grid-cols-2">
          {INCIDENTS.map((incident) => (
            <Panel key={incident.id} className="p-3">
              <p className="title-4">{incident.title}</p>
              <p className="caption-3 mt-1 text-muted">{incident.symptom}</p>
              <div className="mt-1.5 space-y-1">
                {incident.options.map((option, index) => (
                  <button key={option} type="button" onClick={() => resolveIncident(incident.id, index)} className={`block w-full rounded border px-2 py-1 text-left text-xs ${state.incidents[incident.id] === index ? "border-mint text-mint" : "border-line-soft text-muted hover:border-line"}`}>
                    {option}
                  </button>
                ))}
              </div>
              {incidentNote[incident.id] ? <p className="caption-5 mt-1 text-gold">{incidentNote[incident.id]}</p> : null}
              {state.incidents[incident.id] !== undefined && !incidentNote[incident.id] ? <p className="caption-5 mt-1 text-mint">Resolved with the safe action.</p> : null}
            </Panel>
          ))}
          <Panel className="p-3">
            <p className="caption-4 flex items-center gap-1 tracking-[0.14em] text-dim uppercase"><Warning size={12} aria-hidden="true" /> Incident note</p>
            <Textarea rows={4} value={incidentNote.notes ?? ""} onChange={(event) => setIncidentNote((value) => ({ ...value, notes: event.target.value }))} placeholder="Write one paragraph: what you saw, what you changed, how you checked the fix." aria-label="Incident note" />
            <p className="caption-5 mt-1 text-dim">Stored on this device only.</p>
          </Panel>
        </div>
      ) : null}

      {tab === "meetings" ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {[
            { title: "Sprint planning", agenda: ["Read the top ticket aloud.", "Name the smallest shippable part.", "Write the acceptance cases.", "Choose one risk."] },
            { title: "Code review clinic", agenda: ["One blocker per review.", "Ask one question, not five.", "Name what is good, specifically."] },
            { title: "Incident retro", agenda: ["What did we see first?", "What took the longest?", "What check would catch it earlier?"] },
            { title: "One to one", agenda: ["What is blocking you?", "What did you learn this week?", "What will you own next?"] },
          ].map((meeting) => {
            const done = state.meetings.includes(meeting.title);
            return (
              <Panel key={meeting.title} className="p-3">
                <p className="title-4">{meeting.title}</p>
                <ul className="mt-1 space-y-0.5">{meeting.agenda.map((line) => <li key={line} className="caption-3 text-muted">• {line}</li>)}</ul>
                <Button size="sm" variant={done ? "secondary" : "ghost"} className="mt-1.5" onClick={() => setState((value) => ({ ...value, meetings: done ? value.meetings.filter((item) => item !== meeting.title) : [...value.meetings, meeting.title] }))}>
                  {done ? "Discussed" : "Mark discussed"}
                </Button>
              </Panel>
            );
          })}
          <Panel className="p-3 sm:col-span-2">
            <p className="caption-4 flex items-center gap-1 tracking-[0.14em] text-dim uppercase"><Users size={12} aria-hidden="true" /> Team</p>
            <p className="caption-3 mt-1 text-muted">The team is a simulated group. There are no other real people in this company, so no messages are sent.</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {["Mira (design lead)", "Tomas (backend)", "Ada (QA)", "Ravi (platform)"].map((name) => <Badge key={name} tone="neutral">{name} · simulated</Badge>)}
            </div>
          </Panel>
        </div>
      ) : null}

      {tab === "review" ? (
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <Panel className="p-4">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Performance review</p>
            <p className="title-3 mt-1">{career.current.title}</p>
            <p className="caption-2 text-muted">{career.current.focus}</p>
            <div className="mt-2 space-y-1.5">
              {[
                { label: "Accuracy", value: profile.accuracy * 100 },
                { label: "Independence", value: profile.independence * 100 },
                { label: "Retention", value: profile.retention * 100 },
                { label: "Coding efficiency", value: profile.codingEfficiency * 100 },
                { label: "Consistency", value: Math.min(100, profile.activeDays * 10) },
              ].map((row) => (
                <div key={row.label}>
                  <div className="flex justify-between text-xs text-muted"><span>{row.label}</span><span>{Math.round(row.value)}</span></div>
                  <Meter value={Math.round(row.value)} max={100} tone={row.value >= 60 ? "mint" : "gold"} />
                </div>
              ))}
            </div>
            <p className="caption-5 mt-2 text-dim">A rating is not a promotion. Promotion needs server XP that meets the next rung.</p>
          </Panel>
          <Panel className="p-4">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Career ladder</p>
            <ol className="mt-1 space-y-1">
              {CAREER_LADDER.map((rung) => {
                const reached = xp >= rung.xp;
                return (
                  <li key={rung.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className={reached ? "text-ink" : "text-dim"}>{rung.title}</span>
                    <span className="caption-5 text-dim">{reached ? "reached" : `${rung.xp - xp} XP`}</span>
                  </li>
                );
              })}
            </ol>
            <p className="caption-5 mt-2 text-dim">Ladder XP is your local XP. Server XP for certificates is on the career page.</p>
          </Panel>
          <Panel className="p-4 lg:col-span-2">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Deployments and monitoring</p>
            {state.deployed.length === 0 ? <p className="caption-3 mt-1 text-muted">No sandbox deploy yet.</p> : (
              <ul className="mt-1 space-y-0.5">{state.deployed.map((id) => <li key={id} className="caption-3 text-muted">• {id} deployed · simulated sandbox only</li>)}</ul>
            )}
            <p className="caption-5 mt-1 text-dim">Monitoring shows no live host because this build has no production deployment. Nothing is invented.</p>
          </Panel>
        </div>
      ) : null}

      <SectionTitle eyebrow="Next" title="Carry the work into the career centre" description="Certificates need server evidence. The public profile needs your explicit permission." />
      <div className="flex flex-wrap gap-1.5">
        <Link href="/career"><Button size="sm">Career centre <ArrowRight size={12} aria-hidden="true" /></Button></Link>
        <Link href="/interview"><Button size="sm" variant="secondary">Practice interview</Button></Link>
        <Link href="/project-generator"><Button size="sm" variant="secondary">Generate a project</Button></Link>
        <Link href="/internet-lab"><Button size="sm" variant="ghost">System design lab</Button></Link>
      </div>
    </AppShell>
  );
}
