"use client";

import { useMemo, useState } from "react";
import { CheckCircle, ChatCircleText, PaperPlaneTilt, Question, Sparkle } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Button, Panel, SectionTitle, Select, Textarea } from "@/frontend/components/ui";
import { QUESTS } from "@/packages/curriculum/quests/index";

type Turn = { role: "learner" | "zeo"; text: string };

const CHECKLIST = [
  "I named the idea in one sentence.",
  "I gave a small example.",
  "I said what happens on the edge case.",
  "I said why this is better or worse than the other way.",
];

export default function TeachZeoPage() {
  const { progress, ready } = useProgress();
  const studied = useMemo(() => {
    const won = Object.keys(progress.wins);
    const fromWon = QUESTS.filter((quest) => won.includes(quest.id));
    return (fromWon.length > 0 ? fromWon : QUESTS.slice(0, 12)).slice(0, 40);
  }, [progress.wins]);

  const [questId, setQuestId] = useState(studied[0]?.id ?? QUESTS[0].id);
  const [explanation, setExplanation] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checks, setChecks] = useState<boolean[]>(CHECKLIST.map(() => false));

  const quest = QUESTS.find((item) => item.id === questId) ?? QUESTS[0];

  const ask = async (prompt: string) => {
    setBusy(true);
    setError(null);
    const history = turns.slice(-4).map((turn) => ({ role: turn.role === "zeo" ? "assistant" : "user", content: turn.text }));
    try {
      const response = await fetch("/api/mentor", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          question: prompt,
          task: "teach",
          history,
          context: {
            questCode: quest.code,
            questTitle: quest.title.en,
            concept: quest.concept.en,
            goal: "Learner is teaching Professor Zora. Ask one follow-up question after the evaluation.",
          },
        }),
      });
      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => ({}));
        setError(data.message ?? "Professor Zora is not available right now. Your explanation is still saved in the box below.");
        setBusy(false);
        return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let text = "";
      setTurns((value) => [...value, { role: "zeo", text: "" }]);
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const event of events) {
          const line = event.split("\n").find((row) => row.startsWith("data: "));
          if (!line) continue;
          const payload = line.slice(6);
          if (payload === "[DONE]") continue;
          try {
            const parsed = JSON.parse(payload) as { choices?: { delta?: { content?: string } }[] };
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              text += delta;
              setTurns((value) => {
                const copy = [...value];
                copy[copy.length - 1] = { role: "zeo", text };
                return copy;
              });
            }
          } catch {
            // Ignore a partial frame.
          }
        }
      }
    } catch {
      setError("The request ended early. Try again, or keep your explanation as a note.");
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    const text = explanation.trim();
    if (text.length < 20) {
      setError("Write at least a few sentences. Short answers cannot be checked.");
      return;
    }
    setTurns((value) => [...value, { role: "learner", text }]);
    setExplanation("");
    void ask(`Here is my explanation of ${quest.title.en}:\n\n${text}\n\nEvaluate it. Say what is accurate, what is missing, and ask me one follow-up question. Do not write code for me.`);
  };

  if (!ready) return <AppShell wide><div className="min-h-[90vh]" aria-busy="true" /></AppShell>;

  return (
    <AppShell>
      <div>
        <p className="caption-4 tracking-[0.14em] text-violet uppercase">Teach Professor Zora</p>
        <h1 className="heading-4 mt-1">Explain it to prove you know it</h1>
        <p className="body-6 mt-1 max-w-[640px] text-muted">
          Teaching forces recall. Professor Zora checks your explanation for accuracy, points out missing parts and asks one follow-up question. It will not write the answer for you.
        </p>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1.5fr_1fr]">
        <Panel className="flex min-h-[420px] flex-col p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={questId} onChange={(event) => setQuestId(event.target.value)} aria-label="Concept to teach">
              {studied.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} · {item.title.en}
                </option>
              ))}
            </Select>
            <Badge tone="violet">
              <Sparkle size={12} aria-hidden="true" /> {quest.world} · {quest.lang}
            </Badge>
          </div>

          <div className="mt-3 flex-1 space-y-2 overflow-y-auto rounded-lg border border-line-soft bg-abyss p-2">
            {turns.length === 0 ? (
              <div className="caption-2 p-2 text-dim">
                <p className="mb-1 text-muted">How it works:</p>
                <ol className="list-decimal space-y-0.5 pl-4">
                  <li>Pick a concept you studied.</li>
                  <li>Explain it as if Professor Zora knows nothing.</li>
                  <li>Read the feedback. Answer the follow-up question.</li>
                  <li>Rate your own explanation on the checklist.</li>
                </ol>
              </div>
            ) : null}
            {turns.map((turn, index) => (
              <div key={index} className={turn.role === "learner" ? "ml-6 rounded-lg bg-panel-2 p-2" : "mr-6 rounded-lg border border-line-soft bg-panel p-2"}>
                <p className="caption-5 mb-0.5 flex items-center gap-1 text-dim">
                  {turn.role === "zeo" ? <Sparkle size={11} aria-hidden="true" /> : <ChatCircleText size={11} aria-hidden="true" />}
                  {turn.role === "zeo" ? "Professor Zora" : "You"}
                </p>
                <p className="whitespace-pre-wrap text-sm text-muted">{turn.text || (busy ? "…" : "")}</p>
              </div>
            ))}
            {error ? <p className="caption-3 rounded-lg border border-crimson/40 bg-crimson/10 p-2 text-crimson">{error}</p> : null}
          </div>

          <div className="mt-2">
            <Textarea
              value={explanation}
              onChange={(event) => setExplanation(event.target.value)}
              rows={3}
              placeholder="Explain the idea in your own words. Give one example. Say what happens at the edge."
              aria-label="Your explanation"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button onClick={submit} disabled={busy || explanation.trim().length < 20}>
                <PaperPlaneTilt size={14} aria-hidden="true" /> {busy ? "Professor Zora is reading" : "Teach Professor Zora"}
              </Button>
              <span className="caption-5 text-dim">{explanation.trim().split(/\s+/).filter(Boolean).length} words</span>
            </div>
          </div>
        </Panel>

        <div className="space-y-3">
          <Panel className="p-4">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Self-check</p>
            <p className="caption-5 mt-1 text-dim">Tick only what you actually wrote. Professor Zora checks accuracy; this list checks completeness.</p>
            <ul className="mt-2 space-y-1">
              {CHECKLIST.map((item, index) => (
                <li key={item}>
                  <label className="flex items-start gap-2 text-sm text-muted">
                    <input
                      type="checkbox"
                      checked={checks[index]}
                      onChange={(event) => setChecks((value) => value.map((flag, i) => (i === index ? event.target.checked : flag)))}
                      className="mt-1"
                    />
                    {item}
                  </label>
                </li>
              ))}
            </ul>
            <p className="caption-5 mt-2 text-dim">{checks.filter(Boolean).length}/{CHECKLIST.length} points covered.</p>
          </Panel>

          <Panel className="p-4">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Concept reminder</p>
            <p className="caption-3 mt-1 text-muted">{quest.concept.en}</p>
            <p className="caption-5 mt-2 flex items-start gap-1 text-dim">
              <Question size={12} className="mt-0.5 shrink-0" aria-hidden="true" /> Try to explain it before you read this. If you read first, you test recognition, not recall.
            </p>
          </Panel>

          <Panel className="p-4">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Your track record</p>
            <ul className="mt-1 space-y-0.5 text-sm text-muted">
              <li>{Object.keys(progress.wins).length} quests won</li>
              <li>{progress.mistakes.length} mistakes recorded</li>
              <li>{Object.keys(progress.reviews).length} quests in revision</li>
            </ul>
            <p className="caption-5 mt-2 flex items-start gap-1 text-dim">
              <CheckCircle size={12} className="mt-0.5 shrink-0 text-mint" aria-hidden="true" /> Professor Zora uses your stored profile to aim the follow-up question at your weak areas.
            </p>
          </Panel>
        </div>
      </div>

      <SectionTitle eyebrow="Why" title="Explaining beats re-reading" description="A correct explanation with an example is stronger evidence than a passed check with three hints." />
      <p className="caption-2 text-muted">
        Teaching is feedback, not XP. No points are awarded here, and the profile only changes through checks, mistakes and reviews.
      </p>
    </AppShell>
  );
}
