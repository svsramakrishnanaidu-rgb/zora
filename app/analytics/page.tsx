"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, ChartBar, ChartLine, Gear, Graph, Trophy } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Button, Meter, Panel, SectionTitle } from "@/frontend/components/ui";
import { BarChart, Heatmap, LineChart, RadarChart, Ring } from "@/frontend/components/charts";
import { buildProfile, weeklyActiveDays } from "@/packages/analytics/profile";
import { activityByDay, heatmap, personalRecords, radarData, report } from "@/packages/analytics/reports";
import { dueReviews, revisionCalendar } from "@/packages/analytics/revision";
import { QUESTS } from "@/packages/curriculum/quests/index";
import { ALL_TRACKS, TOTAL_LEARN_TASKS, TRACK_LABELS, levelInfo, requiredWins, trackWins, xpEarned, xpAvailable } from "@/packages/curriculum/v2/engine";

export default function AnalyticsPage() {
  const { progress, ready, prefs, setPrefs, clearLearningHistory } = useProgress();
  const [range, setRange] = useState<7 | 30>(7);
  const [confirmClear, setConfirmClear] = useState(false);

  const profile = useMemo(() => buildProfile(progress), [progress]);
  const v2 = progress.v2;
  const learnDone = requiredWins(v2).core;
  const learnFailed = Object.values(v2.failedChecks).reduce((sum, n) => sum + Number(n || 0), 0);
  const learnHints = Object.values(v2.hints).reduce((sum, n) => sum + Number(n || 0), 0);
  const learnAccuracy = learnDone + learnFailed > 0 ? Math.round((learnDone / (learnDone + learnFailed)) * 100) : 0;
  const learnInfo = levelInfo(v2);
  const learnMastery = ALL_TRACKS.filter((track) => trackWins(v2, track) === 100).length;
  const weekly = useMemo(() => report(progress, profile, 7, "Weekly report"), [progress, profile]);
  const monthly = useMemo(() => report(progress, profile, 30, "Monthly report"), [progress, profile]);
  const current = range === 7 ? weekly : monthly;
  const daily = activityByDay(progress, 30);
  const cells = heatmap(progress, 13);
  const records = personalRecords(progress);
  const radar = radarData(profile);
  const reviews = dueReviews(progress);
  const calendar = revisionCalendar(progress);

  if (!ready) return <AppShell wide><div className="min-h-[90vh]" aria-busy="true" /></AppShell>;

  return (
    <AppShell wide>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="caption-4 tracking-[0.14em] text-cyan uppercase">Learning analytics</p>
          <h1 className="heading-4 mt-1">Your evidence, in charts</h1>
          <p className="body-6 mt-1 max-w-[620px] text-muted">
            Every number below comes from stored checks, hints, mistakes, reviews and focus sessions. XP is not a mastery signal and does not feed these charts.
          </p>
        </div>
        <div className="flex gap-1 rounded-lg border border-line bg-panel p-1">
          <button
            type="button"
            onClick={() => setRange(7)}
            aria-pressed={range === 7}
            className={`rounded-md px-3 py-1.5 text-sm ${range === 7 ? "bg-panel-2 text-ink" : "text-muted"}`}
          >
            Weekly
          </button>
          <button
            type="button"
            onClick={() => setRange(30)}
            aria-pressed={range === 30}
            className={`rounded-md px-3 py-1.5 text-sm ${range === 30 ? "bg-panel-2 text-ink" : "text-muted"}`}
          >
            Monthly
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Badge tone="electric">{current.from} → {current.to}</Badge>
        <Badge tone="mint">{current.wins} wins</Badge>
        <Badge tone="neutral">{current.activeDays} active days</Badge>
        <Badge tone={reviews.length > 0 ? "gold" : "neutral"}>{reviews.length} reviews due</Badge>
        <Badge tone="violet">{profile.evidenceCount} evidence points</Badge>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1.5fr_1fr]">
        <Panel className="p-4">
          <div className="flex items-center justify-between">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Quest wins · 30 days</p>
            <ChartLine size={14} className="text-cyan" aria-hidden="true" />
          </div>
          <LineChart data={daily.map((row) => ({ label: row.day.slice(5), value: row.wins }))} label="Quest wins over 30 days" />
          <div className="mt-2 grid grid-cols-3 gap-2">
            <div>
              <p className="title-2">{current.wins}</p>
              <p className="caption-5 text-dim">Wins</p>
            </div>
            <div>
              <p className="title-2">{Math.round(current.accuracy * 100)}%</p>
              <p className="caption-5 text-dim">Win rate (wins ÷ wins + mistakes)</p>
            </div>
            <div>
              <p className="title-2">{current.mistakes}</p>
              <p className="caption-5 text-dim">Mistakes</p>
            </div>
          </div>
          <p className="caption-2 mt-2 text-muted">{current.summary}</p>
        </Panel>

        <Panel className="p-4">
          <p className="caption-4 tracking-[0.14em] text-dim uppercase">Mastery rings</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Ring value={Math.round(profile.accuracy * 100)} label="Accuracy" />
            <Ring value={Math.round(profile.independence * 100)} label="Independence" />
            <Ring value={Math.round(profile.retention * 100)} label="Retention" />
            <Ring value={Math.round(profile.codingEfficiency * 100)} label="Efficiency" />
            <Ring value={Math.round(profile.mistakeKinds.length > 0 ? Math.max(0, 100 - profile.mistakeKinds.reduce((sum, item) => sum + item.count, 0) * 5) : 100)} label="Clean checks" />
            <Ring value={Math.round(profile.learningSpeed * 20)} label="Speed" />
          </div>
          <p className="caption-5 mt-2 text-dim">Accuracy = wins ÷ (wins + mistakes). Independence = checks passed on the first try.</p>
        </Panel>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <Panel className="p-4">
          <p className="caption-4 tracking-[0.14em] text-dim uppercase">Skill radar</p>
          <RadarChart data={radar} />
        </Panel>
        <Panel className="p-4">
          <p className="caption-4 tracking-[0.14em] text-dim uppercase">Wins by day</p>
          <div className="mt-3">
            <BarChart data={daily.slice(-14).map((row) => ({ label: row.day.slice(5), value: row.wins }))} label="Wins per day" tone="violet" />
          </div>
          <p className="caption-5 mt-2 text-dim">Active days in the last week: {weeklyActiveDays(progress).filter((day) => day.active).length}/7</p>
        </Panel>
        <Panel className="p-4">
          <p className="caption-4 tracking-[0.14em] text-dim uppercase">Contribution heatmap</p>
          <div className="mt-3">
            <Heatmap cells={cells} />
          </div>
        </Panel>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Panel className="p-4">
          <p className="caption-4 tracking-[0.14em] text-dim uppercase">Knowledge graph</p>
          <p className="caption-5 mt-1 text-dim">Worlds connect in order. A low node gates the next one.</p>
          <ul className="mt-2 space-y-2">
            {profile.topics.length === 0 ? <li className="caption-2 text-dim">No studied worlds yet.</li> : null}
            {profile.topics
              .slice()
              .sort((a, b) => a.path.localeCompare(b.path) || a.world - b.world)
              .map((topic) => (
                <li key={topic.key}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="flex items-center gap-1.5 text-muted">
                      <Graph size={12} aria-hidden="true" /> {topic.label}
                    </span>
                    <span className="caption-5 text-dim">{topic.mastery}%</span>
                  </div>
                  <Meter value={topic.mastery} max={100} tone={topic.mastery >= 60 ? "mint" : topic.mastery >= 30 ? "gold" : "violet"} />
                </li>
              ))}
          </ul>
        </Panel>

        <Panel className="p-4">
          <div className="flex items-center justify-between">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Skill mastery by topic</p>
            <ChartBar size={14} className="text-cyan" aria-hidden="true" />
          </div>
          <div className="mt-3">
            <BarChart
              data={profile.topics.map((topic) => ({ label: topic.label.split(" ")[0], value: topic.mastery }))}
              label="Mastery per topic"
              tone="mint"
              height={140}
            />
          </div>
          <div className="mt-3 space-y-1">
            {profile.topics.map((topic) => (
              <div key={topic.key} className="flex items-center justify-between text-xs text-muted">
                <span>{topic.label}</span>
                <span>
                  {topic.wins}/{topic.checks} checks · {topic.hints} hints · {topic.mistakes} mistakes
                </span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <Panel className="mt-3 p-4">
        <div className="flex items-center justify-between">
          <p className="caption-4 tracking-[0.14em] text-dim uppercase">Personal records</p>
          <Trophy size={14} className="text-gold" aria-hidden="true" />
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Best streak", value: `${records.bestStreak} days` },
            { label: "Best day", value: `${records.bestDayWins} wins` },
            { label: "Longest focus", value: `${records.longestFocus} min` },
            { label: "Fewest checks for a win", value: records.fewestAttemptsWin ? `${records.fewestAttemptsWin.attempts} on ${records.fewestAttemptsWin.code}` : "—" },
          ].map((item) => (
            <div key={item.label} className="rounded-lg border border-line-soft bg-abyss p-2">
              <p className="caption-5 text-dim">{item.label}</p>
              <p className="title-4 mt-0.5">{item.value}</p>
            </div>
          ))}
        </div>
      </Panel>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Panel className="p-4">
          <p className="caption-4 tracking-[0.14em] text-dim uppercase">Revision calendar · 7 days</p>
          <ul className="mt-2 space-y-1">
            {calendar.map((row) => (
              <li key={row.day} className="flex items-start justify-between gap-2 border-b border-line-soft pb-1 text-sm last:border-0">
                <span className="text-muted">{row.day}</span>
                <span className="caption-5 text-right text-dim">
                  {row.items.length === 0
                    ? "free"
                    : row.items
                        .map((item) => QUESTS.find((quest) => quest.id === item.questId)?.code ?? item.questId)
                        .join(", ")}
                </span>
              </li>
            ))}
          </ul>
          <Link href="/planner" className="caption-3 mt-2 inline-flex items-center gap-1 text-cyan hover:underline">
            Open revision list <ArrowRight size={11} aria-hidden="true" />
          </Link>
        </Panel>

        <Panel className="p-4">
          <p className="caption-4 tracking-[0.14em] text-dim uppercase">Reports</p>
          <div className="mt-2 space-y-2">
            {[weekly, monthly].map((item) => (
              <div key={item.label} className="rounded-lg border border-line-soft bg-abyss p-2">
                <div className="flex items-center justify-between">
                  <span className="body-6 text-ink">{item.label}</span>
                  <Badge tone="neutral">{item.wins} wins</Badge>
                </div>
                <p className="caption-5 mt-1 text-dim">
                  {item.activeDays} active days · {item.minutes} min · retention {Math.round(item.retention * 100)}%
                </p>
                <p className="caption-5 text-dim">Strongest: {item.topTopic ?? "—"} · weakest: {item.weakestTopic ?? "—"}</p>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <Panel className="p-4">
        <p className="caption-4 tracking-[0.14em] text-dim uppercase">Learn progress (separate from quest XP)</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="title-2">{learnDone}<span className="text-sm text-dim"> / {TOTAL_LEARN_TASKS.toLocaleString()}</span></p>
            <p className="caption-5 text-dim">Learn tasks complete</p>
          </div>
          <div>
            <p className="title-2">{learnAccuracy}%</p>
            <p className="caption-5 text-dim">Learn accuracy (passes ÷ passes + failed checks)</p>
          </div>
          <div>
            <p className="title-2">{learnHints}</p>
            <p className="caption-5 text-dim">Hints used</p>
          </div>
          <div>
            <p className="title-2">{learnMastery}<span className="text-sm text-dim"> / {ALL_TRACKS.length}</span></p>
            <p className="caption-5 text-dim">Languages mastered</p>
          </div>
        </div>
        <p className="caption-5 mt-3 text-dim">
          Hunter Level {learnInfo.level} of 100 · {xpEarned(v2)} XP earned · {xpAvailable(v2)} XP available. Learn failures are not added to Mistake Dungeon quest mistakes.
        </p>
      </Panel>

      <SectionTitle
        eyebrow="Control"
        title="Your data, your choice"
        description="Turn recommendations off, or delete the learning history Professor Zora analyses. Quest wins and purchases are not touched."
        right={<Gear size={16} className="text-dim" aria-hidden="true" />}
      />
      <Panel className="p-4">
        <div className="grid gap-2 sm:grid-cols-3">
          {[
            { id: "recommendations" as const, label: "Personalized recommendations", detail: "Weak spots and daily quests" },
            { id: "persistHistory" as const, label: "Keep learning history", detail: "Mistakes, reviews, focus sessions" },
            { id: "analytics" as const, label: "Analytics collection", detail: "Charts and reports" },
          ].map((item) => (
            <label key={item.id} className="flex items-start gap-2 rounded-lg border border-line-soft bg-abyss p-2">
              <input
                type="checkbox"
                checked={prefs[item.id]}
                onChange={(event) => setPrefs({ [item.id]: event.target.checked })}
                className="mt-1"
              />
              <span>
                <span className="body-6 block text-ink">{item.label}</span>
                <span className="caption-5 block text-dim">{item.detail}</span>
              </span>
            </label>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setConfirmClear((value) => !value)}>
            Delete learning history
          </Button>
          {confirmClear ? (
            <span className="flex items-center gap-2">
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  clearLearningHistory();
                  setConfirmClear(false);
                }}
              >
                Yes, delete mistakes and reviews
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmClear(false)}>
                Cancel
              </Button>
            </span>
          ) : null}
        </div>
        <p className="caption-5 mt-2 text-dim">This clears mistakes, reviews, focus sessions and plans. Won quests stay.</p>
      </Panel>
    </AppShell>
  );
}
