"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, CheckCircle, Microphone, PaperPlaneTilt, Timer } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Button, Panel, SectionTitle, Textarea } from "@/frontend/components/ui";
import { INTERVIEW_TRACKS, SCENARIOS, type TrackId } from "@/backend/company/index";
import { quizBank } from "@/backend/rpg/index";

export default function InterviewPage() {
  const { progress, ready } = useProgress();
  const bank = useMemo(() => quizBank(progress, 60), [progress]);
  const [track, setTrack] = useState<TrackId>("dsa");
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [started, setStarted] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [scenario, setScenario] = useState("");
  const [checks, setChecks] = useState<boolean[]>([]);
  const [listening, setListening] = useState(false);
  const [finished, setFinished] = useState(false);

  const questions = useMemo(() => bank.slice(0, 8), [bank]);
  const info = INTERVIEW_TRACKS.find((item) => item.id === track)!;
  const scenarioData = track === "system" ? SCENARIOS.system : track === "behavioral" ? SCENARIOS.behavioral : null;
  const score = questions.filter((q) => answers[q.id] === q.answer).length;

  const save = async (payload: { score: number; total: number; detail: unknown }) => {
    setSaved(null);
    try {
      const response = await fetch("/api/career", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "interview", track, score: payload.score, total: payload.total, detail: payload.detail }),
      });
      setSaved(response.ok ? "Interview result saved on the server. It counts toward interview certificates." : "The result could not be saved. Sign in first.");
    } catch {
      setSaved("Offline: the result was not saved.");
    }
  };

  const startVoice = () => {
    const Speech = (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;
    if (!Speech) {
      setSaved("This browser has no speech recognition. Type your answer instead.");
      return;
    }
    const recognition = new Speech();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.onresult = (event: { results: { 0: { 0: { transcript: string } } } }) => {
      setScenario((value) => `${value} ${event.results[0][0].transcript}`.trim());
      setListening(false);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
    setListening(true);
  };

  type SpeechRecognitionLike = {
    lang: string;
    interimResults: boolean;
    start: () => void;
    onresult: (event: { results: { 0: { 0: { transcript: string } } } }) => void;
    onerror: () => void;
    onend: () => void;
  };

  if (!ready) return <AppShell wide><div className="min-h-[90vh]" aria-busy="true" /></AppShell>;

  return (
    <AppShell wide>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="caption-4 tracking-[0.14em] text-violet uppercase">AI interviewer</p>
          <h1 className="heading-4 mt-1">Practice the interview, keep the evidence</h1>
          <p className="body-6 mt-1 max-w-[700px] text-muted">
            Quiz tracks use real published quest tests. Scenario tracks use a checklist, so they are marked as self-assessed, not graded. No interviewer here is a real person, and Professor Zora is not used to fake a human.
          </p>
        </div>
        <Badge tone="neutral">{questions.length} published question(s)</Badge>
      </div>

      <div className="mt-3 flex flex-wrap gap-1">
        {INTERVIEW_TRACKS.map((item) => (
          <button key={item.id} type="button" onClick={() => { setTrack(item.id); setStarted(false); setFinished(false); setIndex(0); setAnswers({}); setScenario(""); setChecks(item.id === "system" ? SCENARIOS.system.checklist.map(() => false) : item.id === "behavioral" ? SCENARIOS.behavioral.checklist.map(() => false) : []); }} aria-pressed={track === item.id} className={`rounded-lg border px-2.5 py-1.5 text-sm ${track === item.id ? "border-cyan bg-panel-2 text-ink" : "border-line-soft text-muted"}`}>
            {item.label}
          </button>
        ))}
      </div>
      <p className="caption-5 mt-1 text-dim">{info.detail}</p>

      {info.kind === "quiz" ? (
        <div className="mt-3 grid gap-3 lg:grid-cols-[1.4fr_1fr]">
          <Panel className="p-4">
            {!started ? (
              <div className="text-center">
                <Timer size={26} className="mx-auto text-cyan" aria-hidden="true" />
                <p className="title-3 mt-2">{questions.length} question{questions.length === 1 ? "" : "s"} available from published tests</p>
                <p className="caption-2 mt-1 text-muted">No timer pressure here. Answer each one, then finish. 80% or more is a pass.</p>
                <p className="caption-5 mt-1 text-dim">Guests get a full local score and feedback. Sign in before starting if you want the result saved on the server for certificates.</p>
                <Button className="mt-3" onClick={() => { setStarted(true); setFinished(false); setIndex(0); setAnswers({}); }} disabled={questions.length === 0}>Start mock interview</Button>
              </div>
            ) : finished ? (
              <div className="mt-2">
                <p className="title-3">Score {score}/{questions.length}</p>
                <p className="caption-2 mt-1 text-muted">
                  {score / Math.max(1, questions.length) >= 0.8 ? "Pass. You answered at least 80% correctly." : "Below 80%. Review the missed topics below and try again. Retries are unlimited."}
                </p>
                {questions.some((q) => answers[q.id] !== q.answer) ? (
                  <div className="mt-3">
                    <p className="caption-4 text-dim uppercase">Topics to improve</p>
                    <ul className="mt-1 space-y-1.5 text-sm text-muted">
                      {questions
                        .filter((q) => answers[q.id] !== q.answer)
                        .map((q) => (
                          <li key={q.id} className="rounded-lg border border-line-soft bg-abyss p-2">
                            <p className="text-ink">{q.prompt}</p>
                            <p className="caption-5 mt-1 text-dim">Correct answer: {q.answer}</p>
                          </li>
                        ))}
                    </ul>
                    <p className="caption-2 mt-2 text-muted">Recommended practice: reopen the quest for each missed question, read its goal and concept, then retry the mock interview.</p>
                  </div>
                ) : (
                  <p className="caption-2 mt-2 text-muted">No weak topics in this run. Try another track for wider practice.</p>
                )}
                {saved ? <p className="caption-2 mt-2 rounded border border-line-soft bg-abyss p-2 text-gold">{saved}</p> : null}
                <Button size="sm" className="mt-3" onClick={() => { setFinished(false); setIndex(0); setAnswers({}); }}>Try again</Button>
              </div>
            ) : (
              <div>
                <p className="caption-5 text-dim">Question {Math.min(index + 1, questions.length)} of {questions.length}</p>
                {questions[index] ? (
                  <div className="mt-1">
                    <p className="title-3 font-mono">{questions[index].prompt}</p>
                    <p className="caption-5 text-dim">From {questions[index].quest}</p>
                    <div className="mt-2 grid gap-1 sm:grid-cols-2">
                      {questions[index].options.map((option) => (
                        <button key={option} type="button" onClick={() => setAnswers((value) => ({ ...value, [questions[index].id]: option }))} className={`rounded border px-2 py-1.5 text-left font-mono text-sm ${answers[questions[index].id] === option ? "border-cyan text-ink" : "border-line-soft text-muted"}`}>
                          {option}
                        </button>
                      ))}
                    </div>
                    <div className="mt-2 flex gap-1.5">
                      <Button size="sm" variant="secondary" onClick={() => setIndex((value) => Math.max(0, value - 1))} disabled={index === 0}>Back</Button>
                      {index < questions.length - 1 ? <Button size="sm" onClick={() => setIndex((value) => value + 1)}>Next <ArrowRight size={12} aria-hidden="true" /></Button> : <Button size="sm" onClick={() => { setFinished(true); void save({ score, total: questions.length, detail: answers }); }}><PaperPlaneTilt size={12} aria-hidden="true" /> Finish</Button>}
                    </div>
                  </div>
                ) : (
                  <div className="mt-2">
                    <p className="title-3">Score {score}/{questions.length}</p>
                    <p className="caption-2 text-muted">{score / Math.max(1, questions.length) >= 0.8 ? "Pass. The result can support a certificate." : "Below 80%. Practice again; unlimited retries."}</p>
                  </div>
                )}
              </div>
            )}
          </Panel>
          <Panel className="p-4">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Rules</p>
            <ul className="caption-3 mt-1 space-y-1 text-muted">
              <li>• Questions come from tests you have unlocked.</li>
              <li>• The score is saved on the server for certificate eligibility.</li>
              <li>• A pass is not a job offer and not a verified third-party credential.</li>
              <li>• Retries are unlimited and do not erase older results.</li>
            </ul>
            {saved ? <p className="caption-3 mt-2 rounded border border-line-soft bg-abyss p-2 text-gold">{saved}</p> : null}
          </Panel>
        </div>
      ) : info.kind === "scenario" && scenarioData ? (
        <div className="mt-3 grid gap-3 lg:grid-cols-[1.4fr_1fr]">
          <Panel className="p-4">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Scenario</p>
            <p className="body-6 mt-1 text-muted">{scenarioData.prompt}</p>
            <div className="mt-1 flex gap-1.5">
              <Button size="sm" variant="secondary" onClick={startVoice} disabled={listening}><Microphone size={12} aria-hidden="true" /> {listening ? "Listening" : "Speak answer"}</Button>
              <span className="caption-5 self-center text-dim">Speech is transcribed by the browser. No audio is uploaded by this app.</span>
            </div>
            <Textarea className="mt-2" rows={9} value={scenario} onChange={(event) => setScenario(event.target.value)} placeholder="Write your answer in the STAR shape, or in plain steps." aria-label="Scenario answer" />
            <Button size="sm" className="mt-1" disabled={scenario.trim().length < 40} onClick={() => void save({ score: checks.filter(Boolean).length, total: scenarioData.checklist.length, detail: { answer: scenario, selfAssessed: true, checks } })}>
              Save as self-assessed
            </Button>
            {saved ? <p className="caption-3 mt-1 text-gold">{saved}</p> : null}
          </Panel>
          <Panel className="p-4">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Checklist</p>
            <p className="caption-5 mt-0.5 text-dim">Tick only what your answer actually contains. This is self-assessment, so it never unlocks a certificate on its own.</p>
            <ul className="mt-2 space-y-1">
              {scenarioData.checklist.map((line, i) => (
                <li key={line}>
                  <label className="flex items-start gap-2 text-sm text-muted">
                    <input type="checkbox" checked={checks[i] ?? false} onChange={(event) => setChecks((value) => value.map((flag, j) => (j === i ? event.target.checked : flag)))} className="mt-1" />
                    {line}
                  </label>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      ) : (
        <Panel className="mt-3 p-4">
          <p className="caption-4 tracking-[0.14em] text-dim uppercase">Machine coding</p>
          <p className="body-6 mt-1 text-muted">Build a small feature against real tests. This build does not auto-grade the machine coding round.</p>
          <p className="caption-2 mt-1 text-dim">Use a quest, the studio, or the project generator. When you finish, note it on the career page.</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Link href="/studio"><Button size="sm">Open studio</Button></Link>
            <Link href="/project-generator"><Button size="sm" variant="secondary">Generate a project</Button></Link>
          </div>
        </Panel>
      )}

      <SectionTitle eyebrow="Voice" title="Speak if it helps" description="Browser speech recognition is optional. It stops when it is not available, and it never records to a server." />
      <p className="caption-2 text-muted">
        Interview scores feed certificate eligibility only after they are saved on the server. <Link href="/career" className="text-cyan hover:underline">Open career centre to see certificates</Link>.
      </p>
    </AppShell>
  );
}
