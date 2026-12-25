"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Brain, Copy, DownloadSimple, Trash } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Button, Meter, Panel, SectionTitle } from "@/frontend/components/ui";
import { Ring } from "@/frontend/components/charts";
import { buildProfile, predictWeaknesses } from "@/packages/analytics/profile";
import { kindLabel } from "@/packages/analytics/mistakes";
import { dueReviews } from "@/packages/analytics/revision";
import { QUESTS } from "@/packages/curriculum/quests/index";

function percent(value: number): number {
  return Math.round(value * 100);
}

export default function TwinPage() {
  const { progress, ready, prefs, setPrefs, clearLearningHistory } = useProgress();
  const [copied, setCopied] = useState(false);
  const profile = useMemo(() => buildProfile(progress), [progress]);
  const weaknesses = useMemo(() => predictWeaknesses(profile, progress), [profile, progress]);
  const reviews = dueReviews(progress);
  const next = QUESTS.find((quest) => !progress.wins[quest.id]);

  const exportProfile = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      name: progress.name,
      xp: profile.xp,
      evidence: {
        wins: profile.wins,
        checks: profile.checks,
        hints: Object.values(progress.hints).reduce((sum, value) => sum + value, 0),
        mistakes: progress.mistakes.length,
        reviews: Object.values(progress.reviews).flatMap((review) => review.history).length,
      },
      metrics: {
        accuracy: profile.accuracy,
        independence: profile.independence,
        codingEfficiency: profile.codingEfficiency,
        retention: profile.retention,
        learningSpeed: profile.learningSpeed,
      },
      topics: profile.topics,
      weaknesses,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `zeo-learning-twin-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const copySummary = async () => {
    const text = [
      `Learning twin for ${progress.name}`,
      `Evidence: ${profile.wins} wins, ${profile.checks} checks, ${profile.evidenceCount} points`,
      `Accuracy ${percent(profile.accuracy)}%, independence ${percent(profile.independence)}%, retention ${percent(profile.retention)}%`,
      `Strengths: ${profile.strengths.map((item) => item.label).join(", ") || "not enough evidence"}`,
      `Weaknesses: ${profile.weaknesses.map((item) => `${item.label} (${item.mastery}%)`).join(", ") || "not enough evidence"}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  if (!ready) return <AppShell><div className="min-h-[90vh]" aria-busy="true" /></AppShell>;

  return (
    <AppShell wide>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="caption-4 tracking-[0.14em] text-violet uppercase">AI learning twin</p>
          <h1 className="heading-4 mt-1">How Professor Zora sees your learning</h1>
          <p className="body-6 mt-1 max-w-[640px] text-muted">
            This profile uses stored evidence only. It changes when you take checks, use hints, make mistakes, finish reviews or log focus time.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={exportProfile}>
            <DownloadSimple size={14} aria-hidden="true" /> Export JSON
          </Button>
          <Button size="sm" variant="secondary" onClick={copySummary}>
            <Copy size={14} aria-hidden="true" /> {copied ? "Copied" : "Copy summary"}
          </Button>
        </div>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1.3fr_1fr]">
        <Panel className="p-4">
          <div className="flex items-center justify-between">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Knowledge profile</p>
            <Badge tone="violet">
              <Brain size={12} aria-hidden="true" /> {profile.evidenceCount} points
            </Badge>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Ring value={percent(profile.accuracy)} label="Assessment accuracy" />
            <Ring value={percent(profile.independence)} label="Independent solving" />
            <Ring value={percent(profile.retention)} label="Retention" />
            <Ring value={percent(profile.codingEfficiency)} label="Coding efficiency" />
            <Ring value={Math.min(100, profile.learningSpeed * 20)} label="Learning speed" />
            <Ring value={Math.min(100, profile.hintDependency * 20)} label="Hint dependency" />
          </div>
          <div className="mt-3 grid gap-1 text-sm text-muted sm:grid-cols-2">
            <p>Checks taken: {profile.checks}</p>
            <p>Quests won: {profile.wins}</p>
            <p>Hints used per win: {profile.hintDependency}</p>
            <p>Active days: {profile.activeDays}</p>
            <p>Study minutes: {profile.minutes}</p>
            <p>Reviews due: {reviews.length}</p>
          </div>
          <p className="caption-5 mt-2 text-dim">
            Learning speed is wins per active day. Coding efficiency is wins per check. Neither uses time of day or typing speed.
          </p>
        </Panel>

        <Panel className="p-4">
          <p className="caption-4 tracking-[0.14em] text-dim uppercase">Preferences</p>
          <div className="mt-2 space-y-1 text-sm">
            <p className="flex justify-between gap-2">
              <span className="text-dim">Reply language</span>
              <span className="text-muted">{profile.preferences.language}</span>
            </p>
            <p className="flex justify-between gap-2">
              <span className="text-dim">Learning mode</span>
              <span className="text-muted">{profile.preferences.mode}</span>
            </p>
            <p className="flex justify-between gap-2">
              <span className="text-dim">Class</span>
              <span className="text-muted">{profile.preferences.class}</span>
            </p>
            <p className="flex justify-between gap-2">
              <span className="text-dim">Next quest</span>
              <span className="text-muted">{next ? next.code : "all released quests won"}</span>
            </p>
          </div>
          <div className="mt-3 space-y-2">
            <label className="flex items-center justify-between gap-2 rounded-lg border border-line-soft bg-abyss p-2 text-sm">
              <span>
                <span className="block text-ink">Personalized recommendations</span>
                <span className="caption-5 block text-dim">Daily quests and weak topics</span>
              </span>
              <input type="checkbox" checked={prefs.recommendations} onChange={(event) => setPrefs({ recommendations: event.target.checked })} />
            </label>
            <label className="flex items-center justify-between gap-2 rounded-lg border border-line-soft bg-abyss p-2 text-sm">
              <span>
                <span className="block text-ink">Persist learning history</span>
                <span className="caption-5 block text-dim">Mistakes, reviews, focus</span>
              </span>
              <input type="checkbox" checked={prefs.persistHistory} onChange={(event) => setPrefs({ persistHistory: event.target.checked })} />
            </label>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setPrefs({ persistHistory: false })}>
              <Trash size={13} aria-hidden="true" /> Stop storing history
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setPrefs({ persistHistory: true })}>
              Resume
            </Button>
          </div>
        </Panel>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Panel className="p-4">
          <p className="caption-4 tracking-[0.14em] text-dim uppercase">Strong subjects</p>
          {profile.strengths.length === 0 ? (
            <p className="caption-2 mt-2 text-dim">No topic has 60% mastery yet. Finish a quest and a review in the same world.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {profile.strengths.map((topic) => (
                <li key={topic.key}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-ink">{topic.label}</span>
                    <span className="caption-4 text-mint">{topic.mastery}%</span>
                  </div>
                  <Meter value={topic.mastery} max={100} tone="mint" />
                  <p className="caption-5 text-dim">
                    Accuracy {percent(topic.accuracy)}% · {topic.hints} hints · {topic.mistakes} mistakes
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel className="p-4">
          <p className="caption-4 tracking-[0.14em] text-dim uppercase">Weak subjects and prediction</p>
          {weaknesses.length === 0 ? (
            <p className="caption-2 mt-2 text-dim">Not enough evidence. Take one check.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {weaknesses.map((item) => (
                <li key={item.topic} className="rounded-lg border border-line-soft bg-abyss p-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="body-6 text-ink">{item.topic}</span>
                    <Badge tone="neutral">{item.score}%</Badge>
                  </div>
                  <p className="caption-5 mt-1 text-gold">{item.prerequisite}</p>
                  <ul className="caption-5 mt-1 space-y-0.5 text-dim">
                    {item.evidence.map((line) => (
                      <li key={line}>• {line}</li>
                    ))}
                  </ul>
                  {item.quests.length > 0 ? (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {item.quests.map((quest) => (
                        <Link key={quest.id} href={`/quest/${quest.id}`} className="rounded border border-line px-1.5 py-0.5 text-[11px] text-muted hover:text-ink">
                          {quest.code}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel className="mt-3 p-4">
        <div className="flex items-center justify-between">
          <p className="caption-4 tracking-[0.14em] text-dim uppercase">Mistake memory</p>
          <Badge tone={progress.mistakes.some((item) => !item.resolved) ? "gold" : "mint"}>
            {progress.mistakes.filter((item) => !item.resolved).length} open
          </Badge>
        </div>
        {profile.mistakeKinds.length === 0 ? (
          <p className="caption-2 mt-2 text-dim">No mistakes recorded. A failed check writes one entry with the failing case.</p>
        ) : (
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {profile.mistakeKinds.map((item) => (
              <div key={item.kind} className="rounded-lg border border-line-soft bg-abyss p-2">
                <p className="body-6 text-ink">{kindLabel(item.kind)}</p>
                <p className="caption-5 text-dim">{item.count} recorded</p>
              </div>
            ))}
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/mistake-dungeon">
            <Button size="sm">
              Enter mistake dungeon <ArrowRight size={14} aria-hidden="true" />
            </Button>
          </Link>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              clearLearningHistory();
            }}
          >
            Delete analysed history
          </Button>
        </div>
      </Panel>

      <SectionTitle
        eyebrow="Teach"
        title="The twin learns fastest when you explain"
        description="Teach a concept to Professor Zora. It asks follow-ups and checks whether your explanation is accurate."
      />
      <Link href="/teach-zeo">
        <Panel className="flex items-center justify-between p-4 hover:border-line">
          <span>
            <span className="title-4 block">Teach Professor Zora mode</span>
            <span className="caption-2 block text-muted">Pick a concept, explain it, get accuracy feedback and missing points.</span>
          </span>
          <ArrowRight size={16} className="text-cyan" aria-hidden="true" />
        </Panel>
      </Link>
    </AppShell>
  );
}
